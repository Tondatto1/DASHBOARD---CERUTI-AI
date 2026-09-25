import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Clock3, LoaderCircle, Mail, Pencil, Phone, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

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
  teamMemberCapabilities,
  teamPhoneDisplay,
  type TeamMember,
  type TeamMembersPage,
} from '../dashboard/team';
import { createDebouncedSearch, focusAnnouncementTarget, focusFirstDialogControl, handleDialogKeydown, restoreOpenerFocus, shouldOpenTeamAddRequest, teamResponsiveLayout } from '../dashboard/team-interactions';
import { capacityAlertPresentation, teamAddCapacityDecision, teamLoadingPresentation } from '../dashboard/loading-presentation';
import { deletePreviousWhatsAppDigit, formatBrazilianWhatsApp, toBrazilianWhatsAppE164 } from '../dashboard/phone-input';
import { TeamMemberActionsMenu } from './TeamMemberActionsMenu';
import { LoadingSkeleton } from './LoadingSkeleton';

type Props = {
  accessToken: string;
  organizationId: string;
  actorMembershipId: string;
  activeCollaborators: number | null;
  openAddRequest: number;
  consumedAddRequest: number;
  onConsumeAddRequest(requestId: number): void;
  onIncreaseSeats(): void;
};

function errorCode(error: unknown) {
  return (error as Partial<ApiError> | null)?.code ?? '';
}

function newKey() {
  return crypto.randomUUID();
}

function TeamDialog({ titleId, onClose, children }: { titleId: string; onClose(): void; children: ReactNode; key?: string }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const duration = reduceMotion ? 0 : 0.2;

  useEffect(() => {
    if (dialogRef.current) focusFirstDialogControl(dialogRef.current);
  }, []);

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      transition={{ duration }}
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={(event) => {
          const focusable = [...(dialogRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])') ?? [])];
          handleDialogKeydown(event, focusable, document.activeElement as HTMLElement | null, onClose);
        }}
        initial={{ opacity: 0, y: reduceMotion ? 0 : 14, scale: reduceMotion ? 1 : 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: reduceMotion ? 0 : 8, scale: reduceMotion ? 1 : 0.99 }}
        transition={{ duration, ease: 'easeOut' }}
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
      >
        {children}
      </motion.div>
    </motion.div>
  );
}

export function TeamAccessPanel({ accessToken, organizationId, actorMembershipId, activeCollaborators, openAddRequest, consumedAddRequest, onConsumeAddRequest, onIncreaseSeats }: Props) {
  const [page, setPage] = useState<TeamMembersPage>({ items: [], nextCursor: null });
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searching, setSearching] = useState(false);
  const [capacity, setCapacity] = useState<DashboardBillingSummary | null>(null);
  const [capacityStatus, setCapacityStatus] = useState<'loading' | 'ready' | 'error'>('loading');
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
  const searchController = useRef<ReturnType<typeof createDebouncedSearch<TeamMembersPage>> | null>(null);
  const modalOpener = useRef<HTMLElement | null>(null);
  const lastHandledAddRequest = useRef(consumedAddRequest);
  const noSeatsNoticeRef = useRef<HTMLDivElement>(null);
  const capacityNoticeRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const alertPresentation = capacityAlertPresentation(!!reduceMotion);
  const dialogWasOpen = useRef(false);
  const dialogIsOpen = addOpen || editingEmail !== null || editingPhone !== null || removing !== null;

  useEffect(() => {
    const controller = createDebouncedSearch(
      (searchTerm) => getTeamMembers(accessToken, organizationId, { q: searchTerm.trim() || undefined, limit: 25 }),
      {
        onLoading: setSearching,
        onResult: (next) => {
          setPage(next);
          setStatus('ready');
          setError('');
          setErrorCode('');
        },
        onError: (cause) => {
          setStatus('error');
          setError(teamErrorMessage(errorCode(cause)));
          setErrorCode(errorCode(cause));
        },
      },
    );
    searchController.current = controller;
    setStatus('loading');
    controller.search('');
    void loadCapacity();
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

  useEffect(() => {
    if (dialogIsOpen) {
      dialogWasOpen.current = true;
      return;
    }
    if (dialogWasOpen.current) {
      dialogWasOpen.current = false;
      restoreOpenerFocus(modalOpener.current);
      modalOpener.current = null;
    }
  }, [dialogIsOpen]);

  async function load(nextQuery = query, cursor?: string, append = false) {
    searchController.current?.cancel();
    const sequence = ++requestSequence.current;
    if (append) setLoadingMore(true);
    else setStatus('loading');
    setError('');
    setErrorCode('');
    try {
      const next = await getTeamMembers(accessToken, organizationId, {
        q: nextQuery.trim() || undefined,
        limit: 25,
        cursor,
      });
      if (sequence !== requestSequence.current) return;
      setPage((current) => append ? { items: [...current.items, ...next.items], nextCursor: next.nextCursor } : next);
      setStatus('ready');
    } catch (cause) {
      if (sequence !== requestSequence.current) return;
      setStatus('error');
      setError(teamErrorMessage(errorCode(cause)));
      setErrorCode(errorCode(cause));
    } finally {
      if (sequence === requestSequence.current) setLoadingMore(false);
    }
  }

  async function loadCapacity() {
    setCapacityStatus('loading');
    setCapacityNotice('');
    try {
      setCapacity(await getDashboardBillingSummary(accessToken, organizationId));
      setCapacityNotice('');
      setCapacityStatus('ready');
    } catch {
      setCapacity(null);
      setCapacityNotice((current) => current.startsWith('Aguarde')
        ? 'Não foi possível confirmar as vagas. Tente novamente antes de adicionar.'
        : current);
      setCapacityStatus('error');
    }
  }

  async function submit(action: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    setErrorCode('');
    try {
      await action();
      await load(query);
      setAddOpen(false);
      setEditingEmail(null);
      setEditingPhone(null);
      setRemoving(null);
      await loadCapacity();
    } catch (cause) {
      setError(teamErrorMessage(errorCode(cause)));
      setErrorCode(errorCode(cause));
    } finally {
      setLoadingMore(false);
      setBusy(false);
    }
  }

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
    modalOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setName('');
    setPhone('');
    setEmail('');
    setAddOpen(true);
  }

  function openEmail(member: TeamMember) {
    modalOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setEmail(member.email ?? '');
    setEditingEmail(member);
  }

  function openPhone(member: TeamMember) {
    modalOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setPhone(member.phone.requestedPhoneE164 ?? member.phone.display ?? '');
    setEditingPhone(member);
  }

  function openRemove(member: TeamMember) {
    modalOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setRemoving(member);
  }

  function inlineEditor(member: TeamMember, kind: 'email' | 'phone', editable: boolean) {
    const isEmail = kind === 'email';
    const label = isEmail ? (member.email ?? 'Sem e-mail cadastrado') : teamPhoneDisplay(member);
    const accessibleLabel = `${isEmail ? 'Alterar e-mail' : 'Alterar WhatsApp'} de ${member.name}`;
    if (!editable) return <span className="break-all text-sm text-slate-600">{label}</span>;
    return (
      <button
        type="button"
        disabled={busy}
        onClick={() => isEmail ? openEmail(member) : openPhone(member)}
        aria-label={accessibleLabel}
        title={accessibleLabel}
        className="team-edit-field group/edit inline-flex min-h-9 max-w-full items-center gap-2 rounded-lg px-2 text-left text-sm text-slate-700 transition-colors hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 disabled:opacity-50"
      >
        {isEmail ? <Mail className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" /> : <Phone className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />}
        <span className="break-all">{label}</span>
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

  return (
    <section className="min-w-0 w-full space-y-4 sm:space-y-5" aria-label="Gestão de acessos da equipe">
      <div className="relative overflow-hidden rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm sm:p-5">
        <div className="pointer-events-none absolute inset-y-0 right-0 w-1/3 bg-gradient-to-l from-emerald-50/70 to-transparent" />
        <div className="relative flex items-center justify-between gap-4" aria-busy={capacityLoading}>
          {capacityLoading ? (
            <>
              <span className="sr-only" role="status">Carregando capacidade de acessos</span>
              <div className="min-w-0 flex-1 space-y-3" aria-hidden="true">
                <LoadingSkeleton className="h-5 w-44 rounded-full" />
                <LoadingSkeleton className="h-8 w-64 max-w-full rounded-lg" />
              </div>
              <div className="shrink-0 rounded-xl border border-emerald-100 bg-emerald-50/40 p-3">
                <LoadingSkeleton className="h-3 w-20 rounded" />
                <LoadingSkeleton className="mx-auto mt-2 h-6 w-8 rounded" />
              </div>
            </>
          ) : (
            <>
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/70 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#00a83e]" /> Cota de uso dos acessos
                </span>
                <p className="mt-2 text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
                  {activeCollaborators ?? '—'} <span className="text-slate-400">/ {capacityStatus === 'ready' && capacity ? capacity.contractedSeats : '—'}</span>
                  <span className="ml-2 text-sm font-semibold tracking-normal text-slate-600">colaboradores ativos</span>
                </p>
                {capacityStatus === 'error' && <p className="mt-1 text-xs text-slate-500">Disponibilidade de vagas indisponível</p>}
                {capacityStatus === 'ready' && activeCollaborators === null && <p className="mt-1 text-xs text-slate-500">Total de colaboradores ativos indisponível</p>}
              </div>
              <div className="shrink-0 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-center">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Disponíveis</p>
                <p className="mt-0.5 text-lg font-black leading-none text-[#00a83e]">{capacityStatus === 'ready' && capacity ? capacity.availableSeats : '—'}</p>
              </div>
            </>
          )}
        </div>
      </div>

      {capacityStatus === 'ready' && capacity !== null && capacity.availableSeats <= 0 && (
        <div ref={noSeatsNoticeRef} tabIndex={-1} role="status" aria-live="polite" className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-amber-900">Não há vagas disponíveis para adicionar outro colaborador.</p>
          <button type="button" onClick={onIncreaseSeats} className="shrink-0 rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm font-bold text-amber-800 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">Aumentar vagas</button>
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
            {errorCode === 'NO_AVAILABLE_AGENT_SEAT' && capacity?.availableSeats !== 0 && <button type="button" onClick={onIncreaseSeats} className="mt-2 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-bold text-red-700">Aumentar vagas</button>}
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
        {status === 'ready' && !page.items.length && <div className="p-10 text-center text-sm text-slate-500">{query ? 'Nenhum colaborador encontrado.' : 'Nenhum colaborador cadastrado.'}</div>}
        {status !== 'loading' && page.items.length > 0 && (
          <>
            <div className={teamResponsiveLayout.cards}>
              <div className={`${teamResponsiveLayout.listViewport} divide-y divide-slate-100`}>
                {page.items.map((member) => {
                  const capabilities = teamMemberCapabilities(member, actorMembershipId);
                  return (
                    <article key={member.membershipId} className="space-y-3 p-4">
                      <div className="flex min-w-0 items-center gap-3">
                        <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-sm font-bold text-emerald-800">{member.name.trim().charAt(0).toLocaleUpperCase('pt-BR') || '•'}</span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-bold text-slate-900">{member.name}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700">{member.membershipStatusLabel}</span>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">{member.roleLabel}</span>
                            {member.roles.includes('OWNER') && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">OWNER</span>}
                          </div>
                        </div>
                        {actionsMenu(member)}
                      </div>
                      <dl className="grid gap-2 border-t border-slate-100 pt-3 text-sm">
                        <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-2"><dt className="text-xs font-semibold text-slate-500">E-mail</dt><dd className="min-w-0">{inlineEditor(member, 'email', capabilities.editEmail)}</dd></div>
                        <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-start gap-2"><dt className="pt-2 text-xs font-semibold text-slate-500">WhatsApp</dt><dd className="min-w-0">{inlineEditor(member, 'phone', capabilities.editPhone)}<span className="mt-1 block px-2 text-xs text-slate-500">{member.phoneStatusLabel}</span>{teamActions(member).map((action) => <button key={action} type="button" disabled={busy} onClick={() => openPhone(member)} className="mt-1 inline-flex items-center gap-1 rounded-lg border border-amber-200 px-2 py-1 text-xs font-bold text-amber-700 disabled:opacity-50"><RefreshCw className="h-3 w-3" aria-hidden="true" />{action}</button>)}</dd></div>
                        <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-2"><dt className="text-xs font-semibold text-slate-500">Último uso</dt><dd className="text-sm text-slate-600">{member.lastUsedLabel}</dd></div>
                      </dl>
                    </article>
                  );
                })}
              </div>
            </div>

            <div className={teamResponsiveLayout.table}>
              <div className={`${teamResponsiveLayout.tableViewport} ${teamResponsiveLayout.listViewport}`}>
                <table className={`w-full ${teamResponsiveLayout.tableContent} table-fixed border-separate border-spacing-0 text-left`}>
                  <thead className="sticky top-0 z-10 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <tr>{['Colaborador', 'E-mail', 'WhatsApp', 'Último uso', 'Ações'].map((heading) => <th key={heading} scope="col" className="border-b border-slate-100 px-4 py-3 first:pl-6 last:pr-6">{heading}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {page.items.map((member) => {
                      const capabilities = teamMemberCapabilities(member, actorMembershipId);
                      return (
                        <tr key={member.membershipId} className="group/row transition-colors hover:bg-emerald-50/40">
                          <td className="px-4 py-3.5 pl-6">
                            <div className="flex min-w-0 items-center gap-3">
                              <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">{member.name.trim().charAt(0).toLocaleUpperCase('pt-BR') || '•'}</span>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-bold text-slate-900">{member.name}</p>
                                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700">{member.membershipStatusLabel}</span>
                                  <span className="text-xs text-slate-500">{member.roleLabel}</span>
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3">{inlineEditor(member, 'email', capabilities.editEmail)}</td>
                          <td className="px-3 py-3">
                            <div className="min-w-0">{inlineEditor(member, 'phone', capabilities.editPhone)}<span className="mt-0.5 block px-2 text-xs text-slate-500">{member.phoneStatusLabel}</span>
                              {teamActions(member).map((action) => <button key={action} type="button" disabled={busy} onClick={() => openPhone(member)} className="mt-1 inline-flex items-center gap-1 rounded-lg border border-amber-200 px-2 py-1 text-xs font-bold text-amber-700 disabled:opacity-50"><RefreshCw className="h-3 w-3" aria-hidden="true" />{action}</button>)}
                            </div>
                          </td>
                          <td className="px-3 py-3"><span className="inline-flex items-center gap-1.5 text-sm text-slate-600"><Clock3 className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />{member.lastUsedLabel}</span></td>
                          <td className="px-4 py-3 pr-6 text-right">{actionsMenu(member)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
        {page.nextCursor && status === 'ready' && (
          <div className="border-t border-slate-100 p-4 text-center">
            <button type="button" disabled={loadingMore || searching} onClick={() => void load(query, page.nextCursor ?? undefined, true)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 disabled:opacity-50">{loadingMore ? 'Carregando...' : 'Carregar próxima página'}</button>
          </div>
        )}
      </div>

      <AnimatePresence initial={false}>
        {addOpen && <TeamDialog key="add-member" titleId="add-member-title" onClose={() => setAddOpen(false)}>
          <form onSubmit={(event) => { event.preventDefault(); void submit(() => addTeamMember(accessToken, organizationId, { name, phone, email }, newKey())); }} className="space-y-4">
            <div className="flex items-center justify-between"><h3 id="add-member-title" className="text-lg font-black">Adicionar colaborador</h3><button type="button" aria-label="Fechar" onClick={() => setAddOpen(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"><X /></button></div>
            <label className="block space-y-1 text-sm font-semibold">Nome<input required value={name} onChange={(event) => setName(event.target.value)} placeholder="Nome do colaborador" className="w-full rounded-xl border border-slate-200 p-3 text-sm font-normal outline-none transition focus-visible:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-100" /></label>
            <label className="block space-y-1 text-sm font-semibold">WhatsApp<input required value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="WhatsApp E.164" className="w-full rounded-xl border border-slate-200 p-3 text-sm font-normal outline-none transition focus-visible:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-100" /></label>
            <label className="block space-y-1 text-sm font-semibold">E-mail <span className="font-normal text-slate-500">(opcional)</span><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nome@exemplo.com" className="w-full rounded-xl border border-slate-200 p-3 text-sm font-normal outline-none transition focus-visible:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-100" /></label>
            <button disabled={busy} className="w-full rounded-xl bg-[#00a83e] p-3 text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-50"><Plus className="mr-1 inline h-4 w-4" />Salvar acesso</button>
          </form>
        </TeamDialog>}
        {editingEmail && <TeamDialog key="edit-email" titleId="edit-email-title" onClose={() => setEditingEmail(null)}>
          <form onSubmit={(event) => { event.preventDefault(); void submit(() => changeTeamEmail(accessToken, organizationId, editingEmail.membershipId, email, newKey())); }} className="space-y-4">
            <div className="flex items-center justify-between"><h3 id="edit-email-title" className="text-lg font-black">Alterar e-mail</h3><button type="button" aria-label="Fechar" onClick={() => setEditingEmail(null)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"><X /></button></div>
            <p className="text-sm text-slate-500">{editingEmail.name}</p>
            <label className="block space-y-1 text-sm font-semibold">E-mail<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="w-full rounded-xl border border-slate-200 p-3 text-sm font-normal outline-none transition focus-visible:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-100" /></label>
            <button disabled={busy} className="w-full rounded-xl bg-[#00a83e] p-3 text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-50">Salvar alteração</button>
          </form>
        </TeamDialog>}
        {editingPhone && <TeamDialog key="edit-phone" titleId="edit-phone-title" onClose={() => setEditingPhone(null)}>
          <form onSubmit={(event) => { event.preventDefault(); void submit(() => changeTeamPhone(accessToken, organizationId, editingPhone.membershipId, toBrazilianWhatsAppE164(phone), newKey())); }} className="space-y-4">
            <div className="flex items-center justify-between"><h3 id="edit-phone-title" className="text-lg font-black">Alterar WhatsApp</h3><button type="button" aria-label="Fechar" onClick={() => setEditingPhone(null)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"><X /></button></div>
            <p className="text-sm text-slate-500">{editingPhone.name}</p>
            <label className="block space-y-1 text-sm font-semibold">WhatsApp<input required value={formatBrazilianWhatsApp(phone)} onKeyDown={(event) => {
              if (event.key !== 'Backspace' || event.currentTarget.selectionStart !== event.currentTarget.selectionEnd) return;
              event.preventDefault();
              const input = event.currentTarget;
              const next = deletePreviousWhatsAppDigit(input.value, input.selectionStart ?? input.value.length);
              if (next.value !== input.value) {
                setPhone(next.value);
                requestAnimationFrame(() => input.setSelectionRange(next.caret, next.caret));
              }
            }} onChange={(event) => setPhone(formatBrazilianWhatsApp(event.target.value))} placeholder="Número do whatsapp" className="w-full rounded-xl border border-slate-200 p-3 text-sm font-normal outline-none transition focus-visible:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-100" /></label>
            <button disabled={busy} className="w-full rounded-xl bg-[#00a83e] p-3 text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-50">Salvar alteração</button>
          </form>
        </TeamDialog>}
        {removing && <TeamDialog key="remove-member" titleId="remove-member-title" onClose={() => setRemoving(null)}>
          <div className="space-y-4 text-center"><Trash2 className="mx-auto h-8 w-8 text-red-600" /><h3 id="remove-member-title" className="text-lg font-black">Excluir acesso?</h3><p className="text-sm text-slate-500">O Dashboard será suspenso imediatamente e a revogação ficará em andamento no Agent Campo.</p><div className="flex gap-2"><button type="button" onClick={() => setRemoving(null)} className="flex-1 rounded-xl border p-3 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500">Cancelar</button><button type="button" disabled={busy} onClick={() => void submit(() => removeTeamMember(accessToken, organizationId, removing.membershipId, newKey()))} className="flex-1 rounded-xl bg-red-600 p-3 text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:opacity-50">Confirmar</button></div></div>
        </TeamDialog>}
      </AnimatePresence>
    </section>
  );
}
