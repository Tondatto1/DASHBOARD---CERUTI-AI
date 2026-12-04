import type { ReactNode } from "react";
import { CircleCheck, CircleDollarSign, CircleX, History, Percent, RotateCcw } from "lucide-react";
import type { TeamMember } from "../../dashboard/team";
import type { CrmDealRecord } from "../../dashboard/crm/api";
import { filterFinishedDeals, finishedDealOutcomePresentation, formatFinishedDealCloseDate, summarizeFinishedDeals } from "../../dashboard/crm/finished-deals";
import { formatCrmBrlCompact } from "../../dashboard/crm/money";
import { formatFullName, formatShortName } from "../../dashboard/user-name";

type OutcomeFilter = "ALL" | "WON" | "LOST";
type Props = {
  records: CrmDealRecord[];
  filters?: ReactNode;
  summaryRecords?: CrmDealRecord[];
  team: TeamMember[];
  outcomeFilter: OutcomeFilter;
  onOutcomeFilter: (value: OutcomeFilter) => void;
  onOpen: (record: CrmDealRecord) => void;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
  hasFinishedDeals?: boolean;
  hasActiveFilters?: boolean;
  onClearFilters?: () => void;
};

const outcomes: Array<[OutcomeFilter, string]> = [["ALL", "Todos"], ["WON", "Ganhos"], ["LOST", "Perdidos"]];

export function CRMFinishedDealsView({
  records, summaryRecords = records, filters, team, outcomeFilter, onOutcomeFilter, onOpen, loading = false, error = "",
  onRetry, hasFinishedDeals = records.length > 0, hasActiveFilters = false, onClearFilters,
}: Props) {
  const visible = filterFinishedDeals(records, { outcome: outcomeFilter });
  const summary = summarizeFinishedDeals(summaryRecords);

  return <section aria-labelledby="crm-finished-title" className="space-y-3 sm:space-y-4">
    <header className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-col gap-3">
        <div className="min-w-0">
          <h1 id="crm-finished-title" className="text-xl font-black tracking-tight text-slate-900">Negócios finalizados</h1>
          <p className="mt-1 max-w-2xl text-sm leading-5 text-slate-600">Acompanhe oportunidades ganhas e perdidas e analise seus resultados comerciais.</p>
        </div>
      </div>
    </header>

    {filters}

    <section aria-label="Indicadores dos negócios finalizados" aria-busy={loading} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <SummaryCard label="Negócios ganhos" value={loading ? "" : summary.wonCount} icon={<CircleCheck size={16} />} tone="won" loading={loading} />
      <SummaryCard label="Negócios perdidos" value={loading ? "" : summary.lostCount} icon={<CircleX size={16} />} tone="lost" loading={loading} />
      <SummaryCard
        label="Valor total ganho"
        value={loading ? "" : summary.wonRevenue === null ? "—" : formatCrmBrlCompact(summary.wonRevenue) || "—"}
        icon={<CircleDollarSign size={16} />}
        tone="neutral"
        detail={loading ? undefined : summary.wonRevenue === null ? "Há negócio ganho sem valor final informado." : "Valor contratado, não representa recebimento."}
        loading={loading}
      />
      <SummaryCard
        label="Taxa de ganho"
        value={loading ? "" : summary.winRate === null ? "—" : `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(summary.winRate)}%`}
        icon={<Percent size={16} />}
        tone="neutral"
        detail={loading ? undefined : "Ganhos ÷ negócios finalizados"}
        loading={loading}
      />
    </section>

    <section aria-labelledby="crm-finished-history-title" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex min-w-0 items-baseline gap-2">
          <h2 id="crm-finished-history-title" className="text-base font-bold text-slate-900">Histórico de negócios</h2>
          {!loading && !error && <span className="text-xs tabular-nums text-slate-500">{visible.length} {visible.length === 1 ? "resultado" : "resultados"}</span>}
        </div>
        <div role="group" aria-label="Filtrar negócios por resultado" className="inline-flex w-fit max-w-full rounded-lg border border-slate-200 bg-slate-50 p-0.5">
          {outcomes.map(([value, label]) => <button key={value} type="button" aria-pressed={outcomeFilter === value} onClick={() => onOutcomeFilter(value)} className={outcomeFilter === value ? "min-h-9 rounded-md border border-emerald-100 bg-white px-3 text-xs font-bold text-emerald-800 shadow-sm" : "min-h-9 rounded-md px-3 text-xs font-semibold text-slate-600 hover:text-slate-900"}>{label}</button>)}
        </div>
      </div>

      {error ? <div role="alert" className="flex flex-col items-center gap-2 px-4 py-8 text-center">
        <p className="text-sm font-semibold text-slate-800">Não foi possível carregar o histórico</p>
        <p className="text-sm text-slate-600">{error}</p>
        {onRetry && <button type="button" onClick={onRetry} className="mt-1 inline-flex min-h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00a83e]"><RotateCcw size={14} />Tentar novamente</button>}
      </div> : loading ? <HistorySkeleton />
        : visible.length === 0 ? <EmptyState
          hasFinishedDeals={hasFinishedDeals}
          hasActiveFilters={hasActiveFilters || outcomeFilter !== "ALL"}
          onClearFilters={onClearFilters}
        />
          : <div className="overflow-x-auto overscroll-x-contain">
            <table className="w-full min-w-[760px] table-fixed text-left text-sm">
              <caption className="sr-only">Histórico de negócios ganhos e perdidos</caption>
              <thead className="bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="w-[28%] px-4 py-3 sm:px-5">Negócio</th>
                  <th scope="col" className="w-[18%] px-3 py-3">Cliente</th>
                  <th scope="col" className="w-[12%] px-3 py-3">Resultado</th>
                  <th scope="col" className="w-[15%] px-3 py-3">Valor</th>
                  <th scope="col" className="w-[13%] px-3 py-3">Data de fechamento</th>
                  <th scope="col" className="w-[14%] px-3 py-3 pr-5">Responsável</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((record) => <FinishedDealRow key={record.deal.id} record={record} team={team} onOpen={() => onOpen(record)} />)}
              </tbody>
            </table>
          </div>}
    </section>
  </section>;
}

function FinishedDealRow({ record, team, onOpen }: { record: CrmDealRecord; team: TeamMember[]; onOpen: () => void }) {
  const { deal } = record;
  const outcome = finishedDealOutcomePresentation(deal.outcome);
  const amount = deal.outcome === "WON" ? deal.actualAmount : deal.estimatedAmount;
  const formattedAmount = amount == null ? "—" : formatCrmBrlCompact(amount) || "—";
  const owner = team.find((member) => member.membershipId === deal.ownerMembershipId)?.name;
  const closedDate = formatFinishedDealCloseDate(deal.closedAt);

  return <tr className="group hover:bg-slate-50/70">
    <td className="px-4 py-3 sm:px-5">
      <button type="button" onClick={onOpen} aria-label={`Abrir detalhes da oportunidade ${deal.title || "sem título"}`} className="block min-h-10 w-full min-w-0 rounded-md text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00a83e]">
        <span className="block truncate font-semibold text-slate-900 group-hover:text-emerald-800" title={deal.title || "Oportunidade sem título"}>{deal.title || "Oportunidade sem título"}</span>
        {record.farm?.name && <span className="mt-0.5 block truncate text-xs text-slate-500" title={record.farm.name}>{record.farm.name}</span>}
      </button>
    </td>
    <td className="truncate px-3 py-3 text-slate-700" title={record.customer?.displayName || undefined}>{record.customer?.displayName || "—"}</td>
    <td className="px-3 py-3"><span className={`inline-flex min-h-6 items-center rounded-full px-2.5 text-xs font-semibold ${outcome.tone === "won" ? "bg-emerald-50 text-emerald-800" : outcome.tone === "lost" ? "bg-rose-50 text-rose-800" : "bg-slate-100 text-slate-600"}`}>{outcome.label}</span></td>
    <td className="px-3 py-3 font-medium tabular-nums text-slate-800" title={amount == null ? undefined : deal.outcome === "WON" ? "Valor final" : "Valor estimado"}>{formattedAmount}</td>
    <td className="px-3 py-3 tabular-nums text-slate-600">{closedDate || "—"}</td>
    <td className="truncate px-3 py-3 pr-5 text-slate-600" title={owner ? formatFullName(owner) : undefined} aria-label={owner ? formatFullName(owner) : "Sem responsável"}>{owner ? formatShortName(owner, team.map((member) => member.name)) : "—"}</td>
  </tr>;
}

function EmptyState({ hasFinishedDeals, hasActiveFilters, onClearFilters }: { hasFinishedDeals: boolean; hasActiveFilters: boolean; onClearFilters?: () => void }) {
  const filtered = hasFinishedDeals || hasActiveFilters;
  return <div className="flex flex-col items-center px-4 py-8 text-center sm:py-10">
    <span className="mb-3 inline-flex size-9 items-center justify-center rounded-full bg-slate-100 text-slate-500"><History size={17} aria-hidden="true" /></span>
    <h3 className="text-sm font-semibold text-slate-800">{filtered ? "Nenhum resultado encontrado" : "Nenhum negócio finalizado ainda"}</h3>
    <p className="mt-1 max-w-md text-sm leading-5 text-slate-500">{filtered ? "Não encontramos negócios finalizados com os filtros selecionados." : "Os negócios aparecerão aqui quando forem marcados como ganhos ou perdidos."}</p>
    {filtered && hasActiveFilters && onClearFilters && <button type="button" onClick={onClearFilters} className="mt-3 inline-flex min-h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00a83e]">Limpar filtros</button>}
  </div>;
}

function HistorySkeleton() {
  return <div role="status" aria-label="Carregando histórico de negócios" aria-busy="true" className="space-y-4 p-4 sm:p-5">
    {Array.from({ length: 5 }, (_, index) => <div key={index} className="grid grid-cols-[2fr_1.3fr_.8fr_1fr_1fr_1fr] gap-4 border-b border-slate-100 pb-3">
      {Array.from({ length: 6 }, (_, cell) => <span key={cell} className="ceruti-skeleton h-4 rounded" />)}
    </div>)}
    <span className="sr-only">Atualizando negócios finalizados.</span>
  </div>;
}

function SummaryCard({ label, value, icon, tone, detail, loading }: { label: string; value: string | number; icon: ReactNode; tone: "won" | "lost" | "neutral"; detail?: string; loading: boolean }) {
  const color = tone === "won" ? "text-emerald-700" : tone === "lost" ? "text-rose-700" : "text-slate-500";
  return <article className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-4">
    <div className="flex items-center gap-2"><span className={`inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-slate-50 ${color}`}>{icon}</span><p className="min-w-0 truncate text-xs font-semibold text-slate-600">{label}</p></div>
    {loading ? <span aria-hidden="true" className="ceruti-skeleton mt-3 block h-7 w-24 rounded" /> : <p className="mt-2 truncate text-xl font-black tabular-nums tracking-tight text-slate-900">{value}</p>}
    {detail && !loading && <p className="mt-1 min-h-4 text-[11px] leading-4 text-slate-500">{detail}</p>}
    {loading && <span className="sr-only">Carregando indicador {label}.</span>}
  </article>;
}
