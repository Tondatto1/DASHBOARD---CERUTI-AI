import type { ReactNode } from 'react';
import { Clock3, Mail, Phone } from 'lucide-react';
import { sortTeamMembersForCurrentUser, type TeamMember } from '../../dashboard/team';
import { formatFullName, getInitials } from '../../dashboard/user-name';

export function TeamCapacityCard({
  occupiedLabel,
  contractedSeats = null,
  availableSeats,
  loading = false,
  error = false,
}: {
  occupiedLabel: string;
  contractedSeats?: number | null;
  availableSeats: number | null;
  loading?: boolean;
  error?: boolean;
}) {
  return <div className="relative overflow-hidden rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm sm:p-5">
    <div className="pointer-events-none absolute inset-y-0 right-0 w-1/3 bg-gradient-to-l from-emerald-50/70 to-transparent" />
    <div className="relative flex items-center justify-between gap-4" aria-busy={loading}>
      {loading ? <>
        <span className="sr-only" role="status">Carregando capacidade de acessos</span>
        <div className="min-w-0 flex-1 space-y-3" aria-hidden="true"><div className="h-5 w-44 animate-pulse rounded-full bg-slate-100" /><div className="h-8 w-64 max-w-full animate-pulse rounded-lg bg-slate-100" /></div>
        <div className="shrink-0 rounded-xl border border-emerald-100 bg-emerald-50/40 p-3"><div className="h-3 w-20 animate-pulse rounded bg-slate-100" /><div className="mx-auto mt-2 h-6 w-8 animate-pulse rounded bg-slate-100" /></div>
      </> : <>
        <div className="min-w-0">
          <p className="mt-2 flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1 text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
            <span className="shrink-0">{occupiedLabel}</span>
            <span className="text-base font-semibold tracking-normal text-slate-600 sm:text-lg">Vagas ocupadas</span>
          </p>
          {error && <p className="mt-1 text-xs text-slate-500">Disponibilidade de vagas indisponível</p>}
        </div>
        <div role="group" aria-label="Vagas disponíveis" className="shrink-0 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-center">
          <span className="sr-only">{`Vagas contratadas: ${contractedSeats ?? 'não disponível'}. Vagas ocupadas: ${occupiedLabel}. `}</span>
          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Vagas disponíveis</p>
          <p className="mt-0.5 text-lg font-black leading-none text-[#00a83e]">{typeof availableSeats === 'number' ? availableSeats : '—'}</p>
        </div>
      </>}
    </div>
  </div>;
}

export function TeamMembersTable({
  members,
  ownMembershipId,
  renderEmail,
  renderPhone,
  renderLastUsage,
  renderActions,
  emptyMessage = 'Nenhum colaborador cadastrado.',
}: {
  members: TeamMember[];
  ownMembershipId: string;
  renderEmail(member: TeamMember): ReactNode;
  renderPhone(member: TeamMember): ReactNode;
  renderLastUsage?(member: TeamMember): ReactNode;
  renderActions(member: TeamMember): ReactNode;
  emptyMessage?: string;
}) {
  if (!members.length) return <div className="p-10 text-center text-sm text-slate-500">{emptyMessage}</div>;
  const orderedMembers = sortTeamMembersForCurrentUser(members, ownMembershipId);

  return <>
    <div className="team-mobile-list divide-y divide-slate-100 lg:hidden">
      {orderedMembers.map((member) => <article key={member.membershipId} className="space-y-3 p-4">
        <div className="flex min-w-0 items-center gap-3">
          <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-[10px] font-bold text-slate-600">{getInitials(member.name)}</span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2"><p className="break-words font-bold text-slate-900">{formatFullName(member.name)}</p>{member.membershipId === ownMembershipId && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">Você</span>}</div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">{member.membershipStatusLabel !== 'Ativo' && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">{member.membershipStatusLabel}</span>}<span className="text-xs text-slate-500">{member.roleLabel}</span></div>
          </div>
          {renderActions(member)}
        </div>
        <dl className="grid gap-3 border-t border-slate-100 pt-3 text-sm">
          <div className="grid min-w-0 grid-cols-1 gap-1 sm:grid-cols-[5.5rem_minmax(0,1fr)] sm:items-center sm:gap-2"><dt className="text-xs font-semibold text-slate-500">E-mail</dt><dd className="min-w-0">{renderEmail(member)}</dd></div>
          <div className="grid min-w-0 grid-cols-1 gap-1 sm:grid-cols-[5.5rem_minmax(0,1fr)] sm:items-start sm:gap-2"><dt className="text-xs font-semibold text-slate-500 sm:pt-2">WhatsApp</dt><dd className="min-w-0">{renderPhone(member)}{member.phoneStatusLabel && member.phoneStatusLabel !== 'Ativo' && <span className="mt-1 block text-xs text-slate-500">{member.phoneStatusLabel}</span>}</dd></div>
          <div className="grid min-w-0 grid-cols-1 gap-1 sm:grid-cols-[5.5rem_minmax(0,1fr)] sm:items-center sm:gap-2"><dt className="text-xs font-semibold text-slate-500">Último uso</dt><dd className="text-sm text-slate-600">{renderLastUsage ? renderLastUsage(member) : member.lastUsedLabel || '—'}</dd></div>
        </dl>
      </article>)}
    </div>
    <div className="hidden overflow-x-auto lg:block">
      <table className="w-full min-w-[960px] table-fixed border-separate border-spacing-0 text-left">
        <thead className="sticky top-0 z-10 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-400"><tr>{['Colaborador', 'E-mail', 'WhatsApp', 'Último uso', 'Ações'].map((heading) => <th key={heading} scope="col" className="border-b border-slate-100 px-4 py-3 first:pl-6 last:pr-6 last:text-right">{heading}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">
          {orderedMembers.map((member) => <tr key={member.membershipId} className="group/row transition-colors hover:bg-slate-50/80">
            <td className="px-4 py-3.5 pl-6"><div className="flex min-w-0 items-center gap-3"><span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-[10px] font-bold text-slate-600">{getInitials(member.name)}</span><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="truncate text-sm font-semibold text-slate-900">{formatFullName(member.name)}</p>{member.membershipId === ownMembershipId && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">Você</span>}</div><div className="mt-1 flex flex-wrap items-center gap-1.5">{member.membershipStatusLabel !== 'Ativo' && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">{member.membershipStatusLabel}</span>}<span className="text-xs text-slate-500">{member.roleLabel}</span></div></div></div></td>
            <td className="px-3 py-3">{renderEmail(member)}</td>
            <td className="px-3 py-3"><div className="min-w-0">{renderPhone(member)}{member.phoneStatusLabel && member.phoneStatusLabel !== 'Ativo' && <span className="mt-0.5 block px-2 text-xs text-slate-500">{member.phoneStatusLabel}</span>}</div></td>
            <td className="px-3 py-3"><span className="inline-flex items-center gap-1.5 text-sm text-slate-600"><Clock3 className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />{renderLastUsage ? renderLastUsage(member) : member.lastUsedLabel || '—'}</span></td>
            <td className="px-4 py-3 pr-6 text-right">{renderActions(member)}</td>
          </tr>)}
        </tbody>
      </table>
    </div>
  </>;
}

export function TeamContactValue({ kind, value }: { kind: 'email' | 'phone'; value: string }) {
  const Icon = kind === 'email' ? Mail : Phone;
  if (!value) return <span className="px-2 text-sm text-slate-400">—</span>;
  return <span className="inline-flex min-w-0 items-center gap-1.5 px-2 text-sm text-slate-600"><Icon className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" /><span className="min-w-0 break-words font-mono text-sm [overflow-wrap:anywhere]">{value}</span></span>;
}
