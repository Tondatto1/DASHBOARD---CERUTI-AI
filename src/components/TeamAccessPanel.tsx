import { useEffect, useState } from 'react';
import { Mail, Pencil, Phone, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react';

import {
  addTeamMember,
  changeTeamEmail,
  changeTeamPhone,
  getTeamMembers,
  removeTeamMember,
  type ApiError,
} from '../auth/api';
import { teamActions, type TeamMember, type TeamMembersPage } from '../dashboard/team';

type Props = {
  accessToken: string;
  organizationId: string;
  actorMembershipId: string;
};

function errorMessage(error: unknown) {
  const code = (error as Partial<ApiError> | null)?.code;
  if (code === 'EMAIL_IN_USE') return 'Este e-mail já está em uso por outra identidade.';
  if (code === 'NO_AVAILABLE_AGENT_SEAT') return 'Não há vaga disponível. Aumentar vagas ficará disponível em uma entrega posterior.';
  if (code === 'SELF_REMOVAL_FORBIDDEN') return 'Você não pode excluir o próprio acesso.';
  if (code === 'OWNER_REMOVAL_FORBIDDEN') return 'O vínculo OWNER não pode ser excluído.';
  if (code === 'EMAIL_CHANGE_MULTI_ORGANIZATION_FORBIDDEN') return 'O e-mail só pode ser alterado para uma identidade com uma única membership.';
  return 'Não foi possível concluir a operação. Tente novamente.';
}

function newKey() {
  return crypto.randomUUID();
}

export function TeamAccessPanel({ accessToken, organizationId, actorMembershipId }: Props) {
  const [page, setPage] = useState<TeamMembersPage>({ items: [], nextCursor: null });
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [editingEmail, setEditingEmail] = useState<TeamMember | null>(null);
  const [editingPhone, setEditingPhone] = useState<TeamMember | null>(null);
  const [removing, setRemoving] = useState<TeamMember | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');

  async function load(nextQuery = query, cursor?: string, append = false) {
    if (append) setLoadingMore(true);
    else setStatus('loading');
    setError('');
    setErrorCode('');
    try {
      const next = await getTeamMembers(accessToken, organizationId, { q: nextQuery || undefined, limit: 25, cursor });
      setPage((current) => append ? { items: [...current.items, ...next.items], nextCursor: next.nextCursor } : next);
      setStatus('ready');
    } catch (cause) {
      setStatus('error');
      setError(errorMessage(cause));
      setErrorCode((cause as Partial<ApiError> | null)?.code ?? '');
    }
  }

  useEffect(() => {
    void load('');
    // The selected organization and bearer define the server-side list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken, organizationId]);

  async function submit(action: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    setErrorCode('');
    try {
      await action();
      await load();
      setAddOpen(false);
      setEditingEmail(null);
      setEditingPhone(null);
      setRemoving(null);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setLoadingMore(false);
      setBusy(false);
    }
  }

  const canRemove = (member: TeamMember) => member.membershipId !== actorMembershipId && !member.roles.includes('OWNER');

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Acessos Agent Campo</p>
          <h2 className="mt-1 text-2xl font-black text-slate-900">Equipe</h2>
          <p className="mt-1 text-sm text-slate-500">Gestão real de acessos, com histórico preservado e estados de provisionamento.</p>
        </div>
        <button type="button" onClick={() => { setName(''); setPhone(''); setEmail(''); setAddOpen(true); }} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#00a83e] px-4 py-2.5 text-sm font-bold text-white shadow-md">
          <Plus className="h-4 w-4" /> Adicionar colaborador
        </button>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-sm font-bold text-slate-900">{page.items.length} acessos nesta página</span>
          <div className="relative w-full sm:w-80">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void load(); }} placeholder="Buscar nome, e-mail ou WhatsApp" className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-emerald-500" />
          </div>
        </div>

        {error && <div className="mx-4 mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"><div>{error}</div>{errorCode === 'NO_AVAILABLE_AGENT_SEAT' && <button type="button" disabled className="mt-2 rounded-lg border border-red-300 px-3 py-1.5 text-xs font-bold text-red-700">Aumentar vagas</button>}</div>}
        {status === 'loading' && <div className="p-10 text-center text-sm text-slate-500">Carregando equipe...</div>}
        {status === 'error' && !page.items.length && <div className="p-10 text-center text-sm text-slate-500">Não foi possível carregar a equipe.</div>}
        {status === 'ready' && !page.items.length && <div className="p-10 text-center text-sm text-slate-500">{query ? 'Nenhum colaborador encontrado.' : 'Nenhum colaborador cadastrado.'}</div>}
        {status !== 'loading' && page.items.length > 0 && (
          <div className="divide-y divide-slate-100">
            {page.items.map((member) => (
              <div key={member.membershipId} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-bold text-slate-900">{member.name}</p>
                    {member.roles.includes('OWNER') && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">OWNER</span>}
                  </div>
                  <p className="mt-1 text-sm text-slate-500">{member.emailLabel}</p>
                  <p className="mt-1 text-sm text-slate-600">{member.phone.display ?? 'Sem WhatsApp'} · {member.phoneStatusLabel}</p>
                  <p className="mt-1 text-xs text-slate-400">Último uso: {member.lastUsedLabel}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {teamActions(member).map((action) => (
                    <button key={action} type="button" disabled={busy} onClick={() => { setPhone(member.phone.requestedPhoneE164 ?? member.phone.display ?? ''); setEditingPhone(member); }} className="inline-flex items-center gap-1 rounded-lg border border-amber-200 px-3 py-2 text-xs font-bold text-amber-700 disabled:opacity-40"><RefreshCw className="h-3.5 w-3.5" />{action}</button>
                  ))}
                  <button type="button" disabled={busy} onClick={() => { setEmail(member.email ?? ''); setEditingEmail(member); }} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-40"><Mail className="h-3.5 w-3.5" /> E-mail</button>
                  <button type="button" disabled={busy} onClick={() => { setPhone(member.phone.requestedPhoneE164 ?? member.phone.display ?? ''); setEditingPhone(member); }} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-40"><Phone className="h-3.5 w-3.5" /> WhatsApp</button>
                  <button type="button" disabled={busy || !canRemove(member)} onClick={() => setRemoving(member)} className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-600 disabled:opacity-40"><Trash2 className="h-3.5 w-3.5" /> Excluir</button>
                </div>
              </div>
            ))}
          </div>
        )}
        {page.nextCursor && status === 'ready' && (
          <div className="border-t border-slate-100 p-4 text-center">
            <button type="button" disabled={loadingMore} onClick={() => void load(query, page.nextCursor ?? undefined, true)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 disabled:opacity-50">
              {loadingMore ? 'Carregando...' : 'Carregar próxima página'}
            </button>
          </div>
        )}
      </div>

      {addOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"><form onSubmit={(event) => { event.preventDefault(); void submit(() => addTeamMember(accessToken, organizationId, { name, phone, email }, newKey())); }} className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl"><div className="flex items-center justify-between"><h3 className="text-lg font-black">Adicionar colaborador</h3><button type="button" onClick={() => setAddOpen(false)}><X /></button></div><input required value={name} onChange={(event) => setName(event.target.value)} placeholder="Nome" className="w-full rounded-xl border p-3 text-sm" /><input required value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="WhatsApp E.164" className="w-full rounded-xl border p-3 text-sm" /><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="E-mail (opcional)" className="w-full rounded-xl border p-3 text-sm" /><button disabled={busy} className="w-full rounded-xl bg-[#00a83e] p-3 text-sm font-bold text-white">Salvar acesso</button></form></div>}
      {editingEmail && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"><form onSubmit={(event) => { event.preventDefault(); void submit(() => changeTeamEmail(accessToken, organizationId, editingEmail.membershipId, email, newKey())); }} className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl"><div className="flex items-center justify-between"><h3 className="text-lg font-black">Alterar e-mail</h3><button type="button" onClick={() => setEditingEmail(null)}><X /></button></div><p className="text-sm text-slate-500">{editingEmail.name}</p><input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="w-full rounded-xl border p-3 text-sm" /><button disabled={busy} className="w-full rounded-xl bg-[#00a83e] p-3 text-sm font-bold text-white">Salvar alteração</button></form></div>}
      {editingPhone && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"><form onSubmit={(event) => { event.preventDefault(); void submit(() => changeTeamPhone(accessToken, organizationId, editingPhone.membershipId, phone, newKey())); }} className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl"><div className="flex items-center justify-between"><h3 className="text-lg font-black">Alterar WhatsApp</h3><button type="button" onClick={() => setEditingPhone(null)}><X /></button></div><p className="text-sm text-slate-500">{editingPhone.name}</p><input required value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="WhatsApp E.164" className="w-full rounded-xl border p-3 text-sm" /><button disabled={busy} className="w-full rounded-xl bg-[#00a83e] p-3 text-sm font-bold text-white">Solicitar troca</button></form></div>}
      {removing && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"><div className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 text-center shadow-2xl"><Trash2 className="mx-auto h-8 w-8 text-red-600" /><h3 className="text-lg font-black">Excluir acesso?</h3><p className="text-sm text-slate-500">O Dashboard será suspenso imediatamente e a revogação do Campo ficará pendente.</p><div className="flex gap-2"><button type="button" onClick={() => setRemoving(null)} className="flex-1 rounded-xl border p-3 text-sm font-bold">Cancelar</button><button type="button" disabled={busy} onClick={() => void submit(() => removeTeamMember(accessToken, organizationId, removing.membershipId, newKey()))} className="flex-1 rounded-xl bg-red-600 p-3 text-sm font-bold text-white">Confirmar</button></div></div></div>}
    </section>
  );
}
