import { useEffect, useRef, useState } from 'react';
import { LoaderCircle, Mail, Pencil, Phone, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { formatFullName } from '../dashboard/user-name';

import {
  addTeamMember,
  changeTeamEmail,
  changeTeamPhone,
  getDashboardBillingSummary,
  getTeamMembers,
  removeTeamMember,
  type ApiError,
  type DashboardBillingSummary,
} from '../auth/api';
import {
  teamActions,
  teamErrorMessage,
  loadAllTeamMembers,
  teamMemberCapabilities,
  teamPhoneDisplay,
  type TeamMember,
  type TeamMembersPage,
} from '../dashboard/team';
import { createDebouncedSearch, focusAnnouncementTarget, shouldOpenTeamAddRequest } from '../dashboard/team-interactions';
import { capacityAlertPresentation, teamAddCapacityDecision, teamLoadingPresentation } from '../dashboard/loading-presentation';
import { countPendingTeamRevocations, teamCapacityPresentation } from '../dashboard/team-capacity-presentation';
import { deletePreviousWhatsAppDigit, formatBrazilianWhatsApp, toBrazilianWhatsAppE164 } from '../dashboard/phone-input';
import { TeamMemberActionsMenu } from './TeamMemberActionsMenu';
import { TeamCapacityCard, TeamMembersTable } from './team/TeamSharedLayout';
import { LoadingSkeleton } from './LoadingSkeleton';
import { invalidateAfterTeamMemberMutation, subscribeDashboardInvalidation } from '../dashboard/events';
import { dashboardKeys, dashboardKeysInclude } from '../dashboard/keys';
import { DashboardModal } from './DashboardModal';
import { dashboardDataCache } from '../dashboard/cache';
import { createTeamStatusPoller, hasPendingTeamPhoneOperations } from '../dashboard/team-status-polling';

type Props = {
  key?: string;
  accessToken: string;
  organizationId: string;
  actorMembershipId: string;
  activeCollaborators: number | null;
  openAddRequest: number;
  consumedAddRequest: number;
  onConsumeAddRequest(requestId: number): void;
  onIncreaseSeats?(): void;
};

function apiErrorCode(error: unknown) {
  return (error as Partial<ApiError> | null)?.code ?? '';
}

function apiErrorMessage(error: unknown) {
  return (error as Partial<ApiError> | null)?.message ?? '';
}

function newKey() {
  return crypto.randomUUID();
}

export function TeamAccessPanel({ accessToken, organizationId, actorMembershipId, activeCollaborators, openAddRequest, consumedAddRequest, onConsumeAddRequest, onIncreaseSeats }: Props) {
  const [page, setPage] = useState<TeamMembersPage>(() => dashboardDataCache.getSnapshot<TeamMembersPage>(dashboardKeys.teamMembers(organizationId, { limit: 25 })).data ?? { items: [], nextCursor: null });
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(() => dashboardDataCache.getSnapshot<TeamMembersPage>(dashboardKeys.teamMembers(organizationId, { limit: 25 })).data ? 'ready' : 'loading');
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [statusPollTimedOut, setStatusPollTimedOut] = useState(false);
  const [searching, setSearching] = useState(false);
  const [capacity, setCapacity] = useState<DashboardBillingSummary | null>(() => dashboardDataCache.getSnapshot<DashboardBillingSummary>(dashboardKeys.capacity(organizationId)).data ?? null);
  const [capacityStatus, setCapacityStatus] = useState<'loading' | 'ready' | 'error'>(() => dashboardDataCache.getSnapshot<DashboardBillingSummary>(dashboardKeys.capacity(organizationId)).data ? 'ready' : 'loading');
  const [pendingRevocations, setPendingRevocations] = useState<number | null>(null);
  const [pendingRevocationsStatus, setPendingRevocationsStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [addOpen, setAddOpen] = useState(false);
  const [editingEmail, setEditingEmail] = useState<TeamMember | null>(null);
  const [editingPhone, setEditingPhone] = useState<TeamMember | null>(null);
  const [removing, setRemoving] = useState<TeamMember | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [capacityNotice, setCapacityNotice] = useState('');
  const [capacityAlertAttempt, setCapacityAlertAttempt] = useState(0);
  const requestSequence = useRef(0);
  const loadedPagesCount = useRef(1);
  const capacityRequestSequence = useRef(0);
  const revocationRequestSequence = useRef(0);
  const searchController = useRef<ReturnType<typeof createDebouncedSearch<TeamMembersPage>> | null>(null);
  const lastHandledAddRequest = useRef(consumedAddRequest);
  const noSeatsNoticeRef = useRef<HTMLDivElement>(null);
  const capacityNoticeRef = useRef<HTMLDivElement>(null);
  const addPhoneInputRef = useRef<HTMLInputElement>(null);
  const statusPollerRef = useRef<ReturnType<typeof createTeamStatusPoller> | null>(null);
  const queryRef = useRef(query);
  queryRef.current = query;
  const reduceMotion = useReducedMotion();
  const alertPresentation = capacityAlertPresentation(!!reduceMotion);

  useEffect(() => {
    if (addOpen && errorCode === 'INVALID_BRAZILIAN_PHONE') addPhoneInputRef.current?.focus();
  }, [addOpen, errorCode]);

  useEffect(() => {
    const controller = createDebouncedSearch(
      (searchTerm) => {
        const input = { q: searchTerm.trim() || undefined, limit: 25 };
        return dashboardDataCache.fetch(dashboardKeys.teamMembers(organizationId, input), () => getTeamMembers(accessToken, organizationId, input));
      },
      {
        onLoading: setSearching,
        onResult: (next) => {
          loadedPagesCount.current = 1;
          setPage(next);
          setStatus('ready');
          setError('');
          setErrorCode('');
        },
        onError: (cause) => {
          setStatus('error');
          setError(teamErrorMessage(apiErrorCode(cause), apiErrorMessage(cause)));
          setErrorCode(apiErrorCode(cause));
        },
      },
    );
    searchController.current = controller;
    if (page.items.length === 0) setStatus('loading');
    controller.search('');
    void loadCapacity();
    void loadPendingRevocations();
    return () => {
      controller.dispose();
      if (searchController.current === controller) searchController.current = null;
    };
    // The selected organization and bearer define both server-side reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken, organizationId]);

  useEffect(() => {
    if (!shouldOpenTeamAddRequest(openAddRequest, Math.max(consumedAddRequest, lastHandledAddRequest.current))) return;
    lastHandledAddRequest.current = openAddRequest;
    onConsumeAddRequest(openAddRequest);
    openAdd();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openAddRequest, consumedAddRequest]);

  useEffect(() => {
    if (capacityAlertAttempt === 0) return;
    const notice = noSeatsNoticeRef.current;
    if (!notice) return;
    focusAnnouncementTarget(notice);
    if (alertPresentation === 'pulse') {
      notice.classList.remove('team-capacity-alert-pulse');
      void notice.offsetWidth;
      notice.classList.add('team-capacity-alert-pulse');
    } else {
      notice.classList.add('team-capacity-alert-static');
    }
    const timeout = window.setTimeout(() => {
      notice.classList.remove('team-capacity-alert-pulse', 'team-capacity-alert-static');
    }, 950);
    return () => window.clearTimeout(timeout);
  }, [capacityAlertAttempt, alertPresentation]);

  async function load(nextQuery = query, cursor?: string, append = false, force = false): Promise<TeamMembersPage | null> {
    searchController.current?.cancel();
    const sequence = ++requestSequence.current;
    if (append) setLoadingMore(true);
    else if (page.items.length === 0) setStatus('loading');
    else setSearching(true);
    setError('');
    setErrorCode('');
    try {
      const input = {
        q: nextQuery.trim() || undefined,
        limit: 25,
        cursor,
      };
      const next = await dashboardDataCache.fetch(dashboardKeys.teamMembers(organizationId, input), () => getTeamMembers(accessToken, organizationId, input), force);
      if (sequence !== requestSequence.current) return null;
      loadedPagesCount.current = append ? loadedPagesCount.current + 1 : 1;
      setPage((current) => append ? { items: [...current.items, ...next.items], nextCursor: next.nextCursor } : next);
      setStatus('ready');
      return next;
    } catch (cause) {
      if (sequence !== requestSequence.current) return null;
      setStatus('error');
      setError(teamErrorMessage(apiErrorCode(cause), apiErrorMessage(cause)));
      setErrorCode(apiErrorCode(cause));
      return null;
    } finally {
      if (sequence === requestSequence.current) {
        setLoadingMore(false);
        if (!append) setSearching(false);
      }
    }
  }

  function startStatusPolling() {
    statusPollerRef.current?.stop();
    setStatusPollTimedOut(false);
    const poller = createTeamStatusPoller({
      refresh: async () => {
        const q = queryRef.current.trim() || undefined;
        const pagesToRefresh = loadedPagesCount.current;
        const items: TeamMember[] = [];
        let cursor: string | undefined;
        let nextCursor: string | null = null;
        for (let index = 0; index < pagesToRefresh; index += 1) {
          const input = { q, limit: 25, cursor };
          const current = await dashboardDataCache.fetch(
            dashboardKeys.teamMembers(organizationId, input),
            () => getTeamMembers(accessToken, organizationId, input),
            true,
          );
          items.push(...current.items);
          nextCursor = current.nextCursor;
          if (!nextCursor) {
            loadedPagesCount.current = index + 1;
            break;
          }
          cursor = nextCursor;
        }
        return { items, nextCursor };
      },
      onPage: (next) => {
        setPage(next);
        setStatus('ready');
        setError('');
        setErrorCode('');
      },
      onTimeout: () => setStatusPollTimedOut(true),
    });
    statusPollerRef.current = poller;
    poller.start();
  }

  async function refreshStatus() {
    setStatusPollTimedOut(false);
    const latest = await load(query, undefined, false, true);
    if (latest && hasPendingTeamPhoneOperations(latest.items)) startStatusPolling();
  }

  async function loadCapacity() {
    const requestId = ++capacityRequestSequence.current;
    if (!capacity) setCapacityStatus('loading');
    try {
      const nextCapacity = await dashboardDataCache.fetch(dashboardKeys.capacity(organizationId), () => getDashboardBillingSummary(accessToken, organizationId));
      if (requestId !== capacityRequestSequence.current) return;
      setCapacity(nextCapacity);
      setCapacityNotice('');
      setCapacityStatus('ready');
    } catch {
      if (requestId !== capacityRequestSequence.current) return;
      if (capacity) {
        setCapacityNotice('Não foi possível atualizar as vagas. Os últimos dados continuam visíveis.');
        setCapacityStatus('ready');
        return;
      }
      setCapacityNotice((current) => current.startsWith('Aguarde')
        ? 'Não foi possível confirmar as vagas. Tente novamente antes de adicionar.'
        : current);
      setCapacityStatus('error');
    }
  }

  async function loadPendingRevocations() {
    const requestId = ++revocationRequestSequence.current;
    if (pendingRevocations === null) setPendingRevocationsStatus('loading');
    try {
      const members = await loadAllTeamMembers((cursor) => {
        const input = { limit: 25, cursor };
        return dashboardDataCache.fetch(
          dashboardKeys.teamMembers(organizationId, input),
          () => getTeamMembers(accessToken, organizationId, input),
        );
      });
      if (requestId !== revocationRequestSequence.current) return;
      setPendingRevocations(countPendingTeamRevocations(members));
      setPendingRevocationsStatus('ready');
    } catch {
      if (requestId !== revocationRequestSequence.current) return;
      setPendingRevocations(null);
      setPendingRevocationsStatus('error');
    }
  }

  async function submit(action: () => Promise<unknown>, refreshPhoneStatus = false) {
    setBusy(true);
    setError('');
    setErrorCode('');
    try {
      await action();
      invalidateAfterTeamMemberMutation(organizationId);
      if (refreshPhoneStatus) startStatusPolling();
      setAddOpen(false);
      setEditingEmail(null);
      setEditingPhone(null);
      setRemoving(null);
    } catch (cause) {
      setError(teamErrorMessage(apiErrorCode(cause), apiErrorMessage(cause)));
      setErrorCode(apiErrorCode(cause));
    } finally {
      setLoadingMore(false);
      setBusy(false);
    }
  }

  useEffect(() => {
    const unsubscribe = subscribeDashboardInvalidation((event, keys) => {
    if (event.organizationId !== organizationId) return;
    const hasTeamKey = dashboardKeysInclude(keys, dashboardKeys.team(organizationId));
    if (hasTeamKey && event.scopes.includes('team')) void load(query);
    if (event.scopes.includes('team') || event.scopes.includes('overview')) void loadCapacity();
    if (event.scopes.includes('team')) void loadPendingRevocations();
    });
    return () => { unsubscribe(); };
  }, [organizationId, accessToken, query]);

  useEffect(() => dashboardDataCache.watch(dashboardKeys.team(organizationId)), [organizationId]);

  useEffect(() => () => statusPollerRef.current?.stop(), [organizationId]);

  function openAdd() {
    const decision = teamAddCapacityDecision(capacityStatus, capacity?.availableSeats ?? null);
    if (decision === 'no-seats') {
      setCapacityNotice('');
      setCapacityAlertAttempt((value) => value + 1);
      return;
    }
    if (decision === 'unavailable') {
      setCapacityNotice(capacityStatus === 'loading'
        ? 'Aguarde a confirmação das vagas antes de adicionar um colaborador.'
        : 'Não foi possível confirmar as vagas. Tente novamente antes de adicionar.');
      requestAnimationFrame(() => { if (capacityNoticeRef.current) focusAnnouncementTarget(capacityNoticeRef.current); });
      return;
    }
    setCapacityNotice('');
    setName('');
    setPhone('');
    setEmail('');
    setAddOpen(true);
  }

  function openEmail(member: TeamMember) {
    setEmail(member.email ?? '');
    setEditingEmail(member);
  }

  function openPhone(member: TeamMember) {
    setPhone(member.phone?.requestedPhoneE164 ?? member.phone?.display ?? '');
    setEditingPhone(member);
  }

  function openRemove(member: TeamMember) {
    setRemoving(member);
  }

  function inlineEditor(member: TeamMember, kind: 'email' | 'phone', editable: boolean) {
    const isEmail = kind === 'email';
    const label = isEmail ? (member.email ?? 'Sem e-mail cadastrado') : teamPhoneDisplay(member);
    const accessibleLabel = `${isEmail ? 'Alterar e-mail' : 'Alterar WhatsApp'} de ${formatFullName(member.name)}`;
    if (!editable) return <span className="min-w-0 break-words text-sm text-slate-600 [overflow-wrap:anywhere]">{label}</span>;
    return (
      <button
        type="button"
        disabled={busy}
        onClick={() => isEmail ? openEmail(member) : openPhone(member)}
        aria-label={accessibleLabel}
        title={accessibleLabel}
        className="team-edit-field group/edit inline-flex min-h-11 max-w-full min-w-0 items-center gap-2 rounded-lg px-2 text-left text-sm text-slate-700 transition-colors hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 disabled:opacity-50 lg:min-h-9"
      >
        {isEmail ? <Mail className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" /> : <Phone className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />}
        <span className="min-w-0 break-words font-mono text-sm [overflow-wrap:anywhere]">{label}</span>
        <Pencil className="team-edit-icon h-3.5 w-3.5 shrink-0 text-emerald-700 transition-opacity" aria-hidden="true" />
      </button>
    );
  }

  function actionsMenu(member: TeamMember) {
    return <TeamMemberActionsMenu
      member={member}
      actorMembershipId={actorMembershipId}
      disabled={busy}
      onEditEmail={() => openEmail(member)}
      onEditPhone={() => openPhone(member)}
      onRemove={() => openRemove(member)}
    />;
  }

  const listPresentation = teamLoadingPresentation(status, page.items.length, searching);
  const capacityLoading = capacityStatus === 'loading';
  const capacityPresentation = teamCapacityPresentation({
    occupiedSeats: capacityStatus === 'ready' ? capacity?.occupiedSeats ?? null : null,
    contractedSeats: capacityStatus === 'ready' ? capacity?.contractedSeats ?? null : null,
    activeCollaborators,
    pendingRevocations: pendingRevocationsStatus === 'ready' ? pendingRevocations : null,
    availableSeats: capacityStatus === 'ready' ? capacity?.availableSeats ?? null : null,
  });
  return (
    <section className="min-w-0 w-full space-y-4 sm:space-y-5" aria-label="Gestão de acessos da equipe">
      <TeamCapacityCard occupiedLabel={capacityPresentation.occupiedLabel} contractedSeats={capacityStatus === 'ready' ? capacity?.contractedSeats ?? null : null} availableSeats={capacityStatus === 'ready' ? capacity?.availableSeats ?? null : null} loading={capacityLoading} error={capacityStatus === 'error'} />

      {statusPollTimedOut && <p role="status" className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">O status do WhatsApp ainda não foi confirmado. <button type="button" onClick={() => void refreshStatus()} className="inline-flex items-center gap-1 font-bold text-emerald-800 underline"><RefreshCw className="h-3 w-3" aria-hidden="true" />Atualizar</button></p>}

      {capacityStatus === 'ready' && typeof capacity?.availableSeats === 'number' && capacity.availableSeats <= 0 && (
        <div ref={noSeatsNoticeRef} tabIndex={-1} role="status" aria-live="polite" className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm text-amber-900">
            <p>Não há vagas disponíveis para adicionar outro colaborador. Você pode solicitar licenças adicionais.</p>
            {pendingRevocationsStatus === 'ready' && pendingRevocations !== null && pendingRevocations > 0 && (
              <p className="mt-1">{capacityPresentation.unavailableMessage}</p>
            )}
          </div>
          {onIncreaseSeats && <button type="button" onClick={onIncreaseSeats} className="shrink-0 rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm font-bold text-amber-800 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">Adicionar licenças</button>}
        </div>
      )}
      {capacityNotice && <div ref={capacityNoticeRef} tabIndex={-1} role="status" aria-live="polite" className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500">{capacityNotice}{capacityStatus === 'error' && <button type="button" onClick={() => void loadCapacity()} className="ml-2 font-bold text-emerald-800 underline">Tentar novamente</button>}</div>}

      <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" aria-busy={listPresentation.busy}>
        {listPresentation.skeleton && <span className="sr-only" role="status">Carregando colaboradores</span>}
        <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900">Colaboradores cadastrados</h2>
            {listPresentation.skeleton ? <LoadingSkeleton className="h-5 w-8 rounded-full" /> : <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">{page.items.length}</span>}
          </div>
          <div className="relative w-full sm:w-80">
            {listPresentation.skeleton ? <LoadingSkeleton className="h-10 w-full rounded-xl" /> : <>
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
              value={query}
              onChange={(event) => {
                const value = event.target.value;
                setQuery(value);
                requestSequence.current += 1;
                setError('');
                setErrorCode('');
                searchController.current?.search(value);
              }}
              placeholder="Buscar nome, e-mail ou WhatsApp"
              aria-label="Buscar por nome, e-mail ou WhatsApp"
              aria-describedby="team-search-status"
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-10 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              />
              <span id="team-search-status" role="status" aria-live="polite" className="absolute right-3 top-1/2 -translate-y-1/2">
              {searching ? <><LoaderCircle className="h-4 w-4 animate-spin text-emerald-700" aria-hidden="true" /><span className="sr-only">Atualizando busca</span></> : null}
              </span>
            </>}
          </div>
        </div>

        {error && (
          <div role="alert" className="mx-4 mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <div>{error}</div>
            {errorCode === 'NO_AVAILABLE_AGENT_SEAT' && capacity?.availableSeats !== 0 && onIncreaseSeats && <button type="button" onClick={onIncreaseSeats} className="mt-2 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-bold text-red-700">Adicionar licenças</button>}
          </div>
        )}
        {listPresentation.skeleton && (
          <div className="team-loading-skeleton" aria-hidden="true">
            <div className="team-mobile-skeleton divide-y divide-slate-100 md:hidden">
              {Array.from({ length: 2 }, (_, index) => <div key={index} className="space-y-3 p-4"><div className="flex items-center gap-3"><LoadingSkeleton className="h-10 w-10 shrink-0 rounded-full" /><div className="flex-1 space-y-2"><LoadingSkeleton className="h-4 w-36 max-w-full rounded" /><LoadingSkeleton className="h-3 w-24 rounded-full" /></div><LoadingSkeleton className="h-8 w-8 rounded-lg" /></div><div className="space-y-2 border-t border-slate-100 pt-3"><LoadingSkeleton className="h-4 w-full rounded" /><LoadingSkeleton className="h-4 w-4/5 rounded" /><LoadingSkeleton className="h-4 w-2/3 rounded" /></div></div>)}
            </div>
            <div className="team-table-skeleton hidden md:block">
              <div className="grid grid-cols-[1.35fr_1.5fr_1.2fr_1fr_3rem] gap-3 border-b border-slate-100 bg-slate-50 px-6 py-3">{Array.from({ length: 5 }, (_, index) => <LoadingSkeleton key={index} className="h-3 w-20 max-w-full rounded" />)}</div>
              {Array.from({ length: 3 }, (_, index) => <div key={index} className="grid min-h-[72px] grid-cols-[1.35fr_1.5fr_1.2fr_1fr_3rem] items-center gap-3 border-b border-slate-100 px-6 py-3"><div className="flex items-center gap-3"><LoadingSkeleton className="h-9 w-9 shrink-0 rounded-full" /><div className="space-y-2"><LoadingSkeleton className="h-4 w-32 rounded" /><LoadingSkeleton className="h-3 w-20 rounded-full" /></div></div><LoadingSkeleton className="h-4 w-4/5 rounded" /><LoadingSkeleton className="h-4 w-3/4 rounded" /><LoadingSkeleton className="h-4 w-2/3 rounded" /><LoadingSkeleton className="ml-auto h-8 w-8 rounded-lg" /></div>)}
            </div>
          </div>
        )}
        {status === 'error' && !page.items.length && <div className="p-10 text-center text-sm text-slate-500">Não foi possível carregar a equipe.</div>}
        {status !== 'loading' && <div className="lg:max-h-[62vh] lg:overflow-y-auto">
          {page.items.length > 0 ? <TeamMembersTable
            members={page.items}
            ownMembershipId={actorMembershipId}
            renderEmail={(member) => inlineEditor(member, 'email', teamMemberCapabilities(member, actorMembershipId).editEmail)}
            renderPhone={(member) => inlineEditor(member, 'phone', teamMemberCapabilities(member, actorMembershipId).editPhone)}
            renderActions={actionsMenu}
          /> : status === 'ready' ? <TeamMembersTable members={[]} ownMembershipId={actorMembershipId} renderEmail={() => null} renderPhone={() => null} renderActions={() => null} emptyMessage={query ? 'Nenhum colaborador encontrado.' : 'Nenhum colaborador cadastrado.'} /> : null}
        </div>}
        {page.nextCursor && status === 'ready' && (
          <div className="border-t border-slate-100 p-4 text-center">
            <button type="button" disabled={loadingMore || searching} onClick={() => void load(query, page.nextCursor ?? undefined, true)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 disabled:opacity-50">{loadingMore ? 'Carregando...' : 'Carregar próxima página'}</button>
          </div>
        )}
      </div>

      {addOpen && <DashboardModal titleId="add-member-title" onClose={() => setAddOpen(false)}>
          <form onSubmit={(event) => { event.preventDefault(); void submit(() => addTeamMember(accessToken, organizationId, { name, phone: toBrazilianWhatsAppE164(phone), email }, newKey()), true); }} className="space-y-4">
            <div className="flex items-start justify-between gap-4"><div><span className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700"><Plus className="h-5 w-5" aria-hidden="true" /></span><h3 id="add-member-title" className="text-xl font-bold text-slate-900">Adicionar colaborador</h3><p className="mt-1 text-sm text-slate-500">Conceda acesso à equipe</p></div><button type="button" aria-label="Fechar" onClick={() => setAddOpen(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"><X /></button></div>
            <label className="block space-y-1 text-sm font-semibold">Nome<input required value={name} onChange={(event) => setName(event.target.value)} placeholder="Nome do colaborador" className="w-full rounded-xl border border-slate-200 p-3 text-sm font-normal outline-none transition focus-visible:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-100" /></label>
            <label className="block space-y-1 text-sm font-semibold">WhatsApp<input ref={addPhoneInputRef} required type="tel" inputMode="tel" value={formatBrazilianWhatsApp(phone)} onChange={(event) => { setPhone(formatBrazilianWhatsApp(event.target.value)); setError(''); setErrorCode(''); }} placeholder="+55 (11) 98765-4321" aria-invalid={errorCode === 'INVALID_BRAZILIAN_PHONE' || undefined} aria-describedby={errorCode === 'INVALID_BRAZILIAN_PHONE' ? 'add-phone-error' : undefined} className={`w-full rounded-xl border p-3 font-mono text-sm font-normal outline-none transition focus-visible:ring-2 ${errorCode === 'INVALID_BRAZILIAN_PHONE' ? 'border-rose-500 focus-visible:ring-rose-100' : 'border-slate-200 focus-visible:border-emerald-500 focus-visible:ring-emerald-100'}`} />{errorCode === 'INVALID_BRAZILIAN_PHONE' && <span id="add-phone-error" role="alert" className="block text-sm font-normal text-rose-700">{error}</span>}</label>
            <label className="block space-y-1 text-sm font-semibold">E-mail <span className="font-normal text-slate-500">(opcional)</span><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nome@exemplo.com" className="w-full rounded-xl border border-slate-200 p-3 text-sm font-normal outline-none transition focus-visible:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-100" /></label>
            {error && errorCode !== 'INVALID_BRAZILIAN_PHONE' && <p role="alert" className="text-sm text-rose-700">{error}</p>}
            <div className="flex justify-end gap-2 pt-3"><button type="button" onClick={() => setAddOpen(false)} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50">Cancelar</button><button disabled={busy} className="rounded-xl bg-[#00a83e] px-5 py-2.5 text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-50">{busy ? <><LoaderCircle className="mr-2 inline h-4 w-4 animate-spin" />Salvando...</> : 'Salvar alteração'}</button></div>
          </form>
        </DashboardModal>}
      {editingEmail && <DashboardModal titleId="edit-email-title" onClose={() => setEditingEmail(null)}>
          <form onSubmit={(event) => { event.preventDefault(); void submit(() => changeTeamEmail(accessToken, organizationId, editingEmail.membershipId, email, newKey())); }} className="space-y-4">
            <div className="flex items-start justify-between gap-4"><div><span className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700"><Mail className="h-5 w-5" aria-hidden="true" /></span><h3 id="edit-email-title" className="text-xl font-bold text-slate-900">Alterar e-mail</h3><p className="mt-1 text-sm text-slate-500">{editingEmail.name}</p></div><button type="button" aria-label="Fechar" onClick={() => setEditingEmail(null)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"><X /></button></div>
            <label className="block space-y-1.5 text-sm font-semibold text-slate-700">Novo e-mail<div className="relative"><Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" /><input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="w-full rounded-xl border border-slate-200 py-3 pl-10 pr-3 font-mono text-sm font-normal outline-none transition focus-visible:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-100" /></div></label>
            {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
            <div className="flex justify-end gap-2 pt-3"><button type="button" onClick={() => setEditingEmail(null)} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50">Cancelar</button><button disabled={busy} className="rounded-xl bg-[#00a83e] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Salvando...' : 'Salvar alteração'}</button></div>
          </form>
        </DashboardModal>}
      {editingPhone && <DashboardModal titleId="edit-phone-title" onClose={() => setEditingPhone(null)}>
          <form onSubmit={(event) => { event.preventDefault(); void submit(() => changeTeamPhone(accessToken, organizationId, editingPhone.membershipId, toBrazilianWhatsAppE164(phone), newKey()), true); }} className="space-y-4">
            <div className="flex items-start justify-between gap-4"><div><span className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700"><Phone className="h-5 w-5" aria-hidden="true" /></span><h3 id="edit-phone-title" className="text-xl font-bold text-slate-900">Alterar WhatsApp</h3><p className="mt-1 text-sm text-slate-500">{editingPhone.name}</p></div><button type="button" aria-label="Fechar" onClick={() => setEditingPhone(null)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"><X /></button></div>
            <label className="block space-y-1.5 text-sm font-semibold text-slate-700">Novo número de WhatsApp<div className="flex gap-2"><div className="flex shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-700" aria-label="Código do país Brasil"><span aria-hidden="true">🇧🇷</span><span>+55</span></div><input required value={formatBrazilianWhatsApp(phone)} onKeyDown={(event) => {
              if (event.key !== 'Backspace' || event.currentTarget.selectionStart !== event.currentTarget.selectionEnd) return;
              event.preventDefault();
              const input = event.currentTarget;
              const next = deletePreviousWhatsAppDigit(input.value, input.selectionStart ?? input.value.length);
              if (next.value !== input.value) {
                setPhone(next.value);
                requestAnimationFrame(() => input.setSelectionRange(next.caret, next.caret));
              }
            }} onChange={(event) => setPhone(formatBrazilianWhatsApp(event.target.value))} placeholder="(11) 98765-4321" className="min-w-0 flex-1 rounded-xl border border-slate-200 p-3 font-mono text-sm font-normal outline-none transition focus-visible:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-100" /></div></label>
            {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
            <div className="flex justify-end gap-2 pt-3"><button type="button" onClick={() => setEditingPhone(null)} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50">Cancelar</button><button disabled={busy} className="rounded-xl bg-[#00a83e] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Salvando...' : 'Salvar alteração'}</button></div>
          </form>
        </DashboardModal>}
      {removing && <DashboardModal titleId="remove-member-title" onClose={() => setRemoving(null)}>
          <div className="space-y-4 text-center"><Trash2 className="mx-auto h-8 w-8 text-red-600" /><h3 id="remove-member-title" className="text-lg font-black">Excluir acesso?</h3><p className="text-sm text-slate-500">O Dashboard será suspenso imediatamente e a revogação ficará em andamento no Agent Campo.</p><div className="flex gap-2"><button type="button" onClick={() => setRemoving(null)} className="flex-1 rounded-xl border p-3 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500">Cancelar</button><button type="button" disabled={busy} onClick={() => void submit(() => removeTeamMember(accessToken, organizationId, removing.membershipId, newKey()), true)} className="flex-1 rounded-xl bg-red-600 p-3 text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:opacity-50">Confirmar</button></div></div>
        </DashboardModal>}
    </section>
  );
}
