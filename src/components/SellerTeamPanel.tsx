import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { LoaderCircle, Mail, Phone, Search, X } from 'lucide-react';
import { changeMyTeamEmail, changeMyTeamPhone, getDashboardTeamCapacity, getTeamMembers, type ApiError, type DashboardSession } from '../auth/api';
import { loadAllTeamMembers, teamErrorMessage, teamMemberCapabilities, teamPhoneDisplay, type TeamMember } from '../dashboard/team';
import { formatBrazilianWhatsApp, toBrazilianWhatsAppE164 } from '../dashboard/phone-input';
import { DashboardModal } from './DashboardModal';
import { showDashboardToast } from '../dashboard/toasts';
import { invalidateAfterTeamMemberMutation } from '../dashboard/events';
import { TeamCapacityCard, TeamContactValue, TeamMembersTable } from './team/TeamSharedLayout';
import { TeamMemberActionsMenu } from './TeamMemberActionsMenu';
import { dashboardDataCache } from '../dashboard/cache';
import { dashboardKeys } from '../dashboard/keys';

function mutationKey() {
  return crypto.randomUUID();
}

function contactChangeError(error: unknown) {
  const apiError = error as Partial<ApiError> | null;
  return teamErrorMessage(apiError?.code ?? '', apiError?.message);
}

export function sellerTeamCapacityErrorMessage(error: unknown) {
  const apiError = error as Partial<ApiError> | null;
  const status = typeof apiError?.status === 'number' ? apiError.status : null;
  const code = typeof apiError?.code === 'string' ? apiError.code : '';
  if (status === 401) return 'A sessão expirou e a capacidade não pôde ser carregada (HTTP 401). Entre novamente.';
  if (status === 403) return `A API não autorizou a leitura da capacidade (HTTP 403${code ? ` · ${code}` : ''}).`;
  if (status !== null) return `A API não conseguiu carregar a capacidade (HTTP ${status}${code ? ` · ${code}` : ''}).`;
  return 'Não foi possível consultar a capacidade da organização. Tente novamente mais tarde.';
}

export function SellerTeamMemberList({
  members,
  ownMembershipId,
  query = '',
  onQueryChange,
  onContactAction,
}: {
  members: TeamMember[];
  ownMembershipId: string;
  query?: string;
  onQueryChange?: (value: string) => void;
  onContactAction?: (field: 'email' | 'phone') => void;
}) {
  const filteredMembers = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('pt-BR');
    if (!normalizedQuery) return members;
    const digits = normalizedQuery.replace(/\D/g, '');
    return members.filter((member) => {
      const values = [member.name, member.email ?? '', teamPhoneDisplay(member) ?? ''];
      return values.some((value) => value.toLocaleLowerCase('pt-BR').includes(normalizedQuery))
        || (digits.length > 0 && values.some((value) => value.replace(/\D/g, '').includes(digits)));
    });
  }, [members, query]);
  const actionsMenu = (member: TeamMember) => {
    if (member.membershipId !== ownMembershipId || member.membershipStatus !== 'ACTIVE' || !onContactAction) return null;
    const capabilities = teamMemberCapabilities(member, ownMembershipId);
    return <TeamMemberActionsMenu
      member={member}
      actorMembershipId={ownMembershipId}
      disabled={false}
      permissions={{ editEmail: true, editPhone: member.phone === null || capabilities.editPhone, remove: false }}
      hideWhenEmpty
      onEditEmail={() => onContactAction('email')}
      onEditPhone={() => onContactAction('phone')}
      onRemove={() => undefined}
    />;
  };
  const textValue = (member: TeamMember, field: 'email' | 'phone') => <TeamContactValue
    kind={field}
    value={field === 'email'
      ? member.emailLabel || 'Não retornado pela API'
      : member.phoneStatusLabel ? teamPhoneDisplay(member) : 'Não retornado pela API'}
  />;

  return <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" aria-label="Integrantes da organização">
    <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-2">
        <h2 className="text-sm font-bold text-slate-900">Colaboradores cadastrados</h2>
        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">{filteredMembers.length}</span>
      </div>
      {onQueryChange && <label className="relative w-full sm:w-80">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
        placeholder="Buscar nome, e-mail ou WhatsApp"
          aria-label="Buscar nome, e-mail ou WhatsApp"
          className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
        />
      </label>}
    </div>

    <div className="max-h-[62vh] overflow-y-auto">
      <TeamMembersTable
        members={filteredMembers}
        ownMembershipId={ownMembershipId}
        renderEmail={(member) => textValue(member, 'email')}
        renderPhone={(member) => textValue(member, 'phone')}
        renderLastUsage={(member) => member.lastUsedLabel || 'Não retornado pela API'}
        renderActions={actionsMenu}
        emptyMessage={query ? 'Nenhum colaborador encontrado.' : 'Nenhum integrante encontrado nesta organização.'}
      />
    </div>
  </section>;
}

export function SellerTeamCapacity({ contracted, occupied, available, loading = false, error = false }: { contracted: number | null; occupied: number | null; available: number | null; loading?: boolean; error?: boolean }) {
  if (contracted === null && occupied === null && available === null && !loading && !error) return null;
  const label = (value: number | null) => value === null ? '—' : String(value);
  return <TeamCapacityCard occupiedLabel={`${label(occupied)}/${label(contracted)}`} contractedSeats={contracted} availableSeats={available} loading={loading} error={error} />;
}

export function SellerTeamPanel({ session, accessToken }: { session: DashboardSession; accessToken: string }) {
  const scopeKey = `${session.organization.id}:${session.organization.membershipId}`;
  const [memberData, setMemberData] = useState<{ scope: string; members: TeamMember[] }>({ scope: '', members: [] });
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [editingContact, setEditingContact] = useState<'email' | 'phone' | null>(null);
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [savingContact, setSavingContact] = useState(false);
  const [contactError, setContactError] = useState('');
  const contactIdempotencyRef = useRef<{ field: 'email' | 'phone'; value: string; key: string } | null>(null);
  const members = memberData.scope === scopeKey ? memberData.members : [];
  const capacityKey = useMemo(() => dashboardKeys.teamCapacity(session.organization.id), [session.organization.id]);
  const capacitySnapshot = useSyncExternalStore(
    dashboardDataCache.subscribe,
    () => dashboardDataCache.getSnapshot<Awaited<ReturnType<typeof getDashboardTeamCapacity>>>(capacityKey),
    () => dashboardDataCache.getSnapshot<Awaited<ReturnType<typeof getDashboardTeamCapacity>>>(capacityKey),
  );
  const capacity = capacitySnapshot.data ?? null;
  const capacityLoading = capacitySnapshot.isFetching && capacity === null;
  const capacityError = capacitySnapshot.error ? sellerTeamCapacityErrorMessage(capacitySnapshot.error) : null;
  const isLoading = loading || memberData.scope !== scopeKey;

  const openContactEditor = (field: 'email' | 'phone') => {
    setContactError('');
    if (field === 'email') setEmail('');
    else setPhone('');
    setEditingContact(field);
  };

  const submitContactChange = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingContact || savingContact) return;
    setSavingContact(true);
    setContactError('');
    try {
      const value = editingContact === 'email' ? email.trim() : toBrazilianWhatsAppE164(phone);
      const previousRequest = contactIdempotencyRef.current;
      const key = previousRequest?.field === editingContact && previousRequest.value === value
        ? previousRequest.key
        : mutationKey();
      contactIdempotencyRef.current = { field: editingContact, value, key };
      if (editingContact === 'email') {
        await changeMyTeamEmail(accessToken, session.organization.id, value, key);
        showDashboardToast({ kind: 'info', title: 'Confirme o novo e-mail', message: 'Enviamos um link de confirmação para o endereço informado. O e-mail de login só muda depois da confirmação.' });
      } else {
        await changeMyTeamPhone(accessToken, session.organization.id, value, key);
        invalidateAfterTeamMemberMutation(session.organization.id);
        showDashboardToast({ kind: 'info', title: 'Solicitação enviada', message: 'A troca do WhatsApp depende do provisionamento do Agent Campo. O histórico de conversas não será transferido.' });
      }
      contactIdempotencyRef.current = null;
      setEditingContact(null);
    } catch (error) {
      setContactError(contactChangeError(error));
    } finally {
      setSavingContact(false);
    }
  };

  useEffect(() => {
    let current = true;
    setLoading(true);
    setFailed(false);
    setQuery('');
    const stopWatchingCapacity = dashboardDataCache.watch(dashboardKeys.team(session.organization.id));
    void loadAllTeamMembers((cursor) => getTeamMembers(accessToken, session.organization.id, { limit: 100, cursor }))
      .then((result) => { if (current) setMemberData({ scope: scopeKey, members: result }); })
      .catch(() => { if (current) setFailed(true); })
      .finally(() => { if (current) setLoading(false); });
    void dashboardDataCache.fetch(
      capacityKey,
      () => getDashboardTeamCapacity(accessToken, session.organization.id),
    ).catch(() => undefined);
    return () => { current = false; stopWatchingCapacity(); };
  }, [accessToken, session.organization.id, session.organization.membershipId, scopeKey, capacityKey]);

  return <section className="min-w-0 w-full space-y-4 sm:space-y-5" aria-label="Gestão de acessos da equipe">
    <SellerTeamCapacity contracted={capacity?.contractedSeats ?? null} occupied={capacity?.occupiedSeats ?? null} available={capacity?.availableSeats ?? null} loading={capacityLoading} error={capacityError !== null} />
    {capacityError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{capacityError}</p>}
    {isLoading && <p role="status" className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-500">Carregando integrantes...</p>}
    {!isLoading && failed && <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">Não foi possível carregar a equipe. Atualize a página para tentar novamente.</p>}
    {!isLoading && !failed && <SellerTeamMemberList members={members} ownMembershipId={session.organization.membershipId} query={query} onQueryChange={setQuery} onContactAction={openContactEditor} />}
    {editingContact && <DashboardModal titleId="seller-contact-edit-title" onClose={() => { if (!savingContact) setEditingContact(null); }}>
      <form onSubmit={submitContactChange} className="space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">{editingContact === 'email' ? <Mail className="h-5 w-5" aria-hidden="true" /> : <Phone className="h-5 w-5" aria-hidden="true" />}</span>
            <h2 id="seller-contact-edit-title" className="text-xl font-bold text-slate-900">Alterar meu {editingContact === 'email' ? 'e-mail' : 'WhatsApp'}</h2>
            <p className="mt-1 text-sm text-slate-500">Informe o novo dado de contato.</p>
          </div>
          <button type="button" aria-label="Fechar" disabled={savingContact} onClick={() => setEditingContact(null)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 disabled:opacity-50"><X aria-hidden="true" /></button>
        </div>
        {editingContact === 'email' ? <label className="block space-y-1 text-sm font-semibold">Novo e-mail<input autoComplete="email" required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="novo@exemplo.com" className="w-full rounded-xl border border-slate-200 p-3 text-sm font-normal outline-none transition focus-visible:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-100" /></label> : <label className="block space-y-1 text-sm font-semibold">Novo WhatsApp<input required type="tel" inputMode="tel" autoComplete="tel" value={formatBrazilianWhatsApp(phone)} onChange={(event) => setPhone(formatBrazilianWhatsApp(event.target.value))} placeholder="+55 (11) 98765-4321" className="w-full rounded-xl border border-slate-200 p-3 font-mono text-sm font-normal outline-none transition focus-visible:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-100" /></label>}
        {contactError && <p role="alert" className="text-sm text-rose-700">{contactError}</p>}
        <div className="flex justify-end gap-2 pt-2"><button type="button" disabled={savingContact} onClick={() => setEditingContact(null)} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50">Cancelar</button><button type="submit" disabled={savingContact} className="rounded-xl bg-[#00a83e] px-5 py-2.5 text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-50">{savingContact ? <><LoaderCircle className="mr-2 inline h-4 w-4 animate-spin" aria-hidden="true" />Enviando...</> : 'Solicitar alteração'}</button></div>
      </form>
    </DashboardModal>}
  </section>;
}
