import { useId, useState } from "react";
import { BarChart3, BriefcaseBusiness, CircleDollarSign, TrendingUp, Users } from "lucide-react";
import type { TeamMember } from "../../dashboard/team";
import type { CrmDealRecord } from "../../dashboard/crm/api";
import {
  averageBenchmarkPercent,
  averageMoneyUnits,
  consultantWorkload,
  executivePriorityDistribution,
  filterExecutiveDeals,
  moneyUnits,
  unitsMoney,
  type ExecutivePriorityFilter,
} from "../../dashboard/crm/executive";
import { formatCrmBrlCompact } from "../../dashboard/crm/money";
import { formatFullName, formatShortName, getInitials } from "../../dashboard/user-name";

type Row = Record<string, unknown>;
const money = (value: unknown) => typeof value === "string" || typeof value === "number" ? formatCrmBrlCompact(value) || "—" : "—";
const priorityColors = { high: "#e11d48", medium: "#f59e0b", low: "#0ea5e9" };
const priorityNames = { high: "Alta", medium: "Média", low: "Baixa" };

function PanelCard({ label, value, note, icon, children, footer, highlight = false }: {
  label: string;
  value: string;
  note: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  footer: React.ReactNode;
  highlight?: boolean;
}) {
  return <article className="flex min-h-[228px] min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md sm:p-5">
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{label}</p>
        <p className={`mt-1 truncate text-xl font-bold tabular-nums sm:text-2xl ${highlight ? "text-[#00a83e]" : "text-slate-900"}`} title={value}>{value}</p>
      </div>
      <span className="shrink-0 rounded-xl bg-emerald-50 p-2 text-emerald-700">{icon}</span>
    </div>
    <p className="mt-1 min-h-4 text-[11px] text-slate-500">{note}</p>
    <div className="flex min-h-20 flex-1 items-center justify-center py-3">{children}</div>
    <div className="border-t border-slate-100 pt-2 text-[11px] text-slate-500">{footer}</div>
  </article>;
}

export function CRMExecutivePanel({ metrics, stages, people, records, team, loading, workloadError, period, onPeriod }: {
  metrics: Row | null;
  stages: Row[];
  people: Row[];
  records: CrmDealRecord[];
  team: TeamMember[];
  loading: boolean;
  workloadError?: boolean;
  period: { from: string; to: string };
  onPeriod: (value: { from: string; to: string }) => void;
}) {
  const [priorityFilter, setPriorityFilter] = useState<ExecutivePriorityFilter>("ALL");
  const chartId = useId().replaceAll(":", "");
  const open = metrics?.open as Row | undefined;
  const closed = metrics?.closedInPeriod as Row | undefined;
  const cohort = metrics?.cohort as Row | undefined;

  const allOpenRecords = filterExecutiveDeals(records, "ALL");
  const visibleRecords = filterExecutiveDeals(records, priorityFilter);
  const filteredAmount = visibleRecords.reduce((sum, record) => sum + moneyUnits(record.deal.estimatedAmount), 0n);
  const valuedRecords = visibleRecords.filter((record) => record.deal.estimatedAmount !== null);
  const valuedAmounts = valuedRecords.map((record) => moneyUnits(record.deal.estimatedAmount));
  const filteredAverageUnits = averageMoneyUnits(valuedAmounts);
  const filteredAverage = filteredAverageUnits === null ? null : unitsMoney(filteredAverageUnits);
  const openAmount = priorityFilter === "ALL"
    ? (typeof open?.estimatedAmount === "string" ? open.estimatedAmount : null)
    : workloadError ? null : unitsMoney(filteredAmount);
  const openCount = priorityFilter === "ALL"
    ? (typeof open?.count === "number" && Number.isInteger(open.count) ? `${open.count} ${open.count === 1 ? "negócio" : "negócios"}` : "—")
    : workloadError ? "—" : `${visibleRecords.length} ${visibleRecords.length === 1 ? "negócio" : "negócios"}`;
  const averageValue = priorityFilter === "ALL"
    ? (open?.count === 0 ? "—" : money(open?.averageEstimatedAmount))
    : workloadError || filteredAverage === null ? "—" : money(filteredAverage);
  const workload = consultantWorkload(priorityFilter === "ALL" ? allOpenRecords : visibleRecords);
  const wonByOwner = new Map(people
    .filter((person) => typeof person.ownerMembershipId === "string" && person.ownerMembershipId.length > 0)
    .map((person) => [person.ownerMembershipId as string, person]));
  const consultantIds = priorityFilter === "ALL"
    ? [...new Set([...workload.keys(), ...wonByOwner.keys()])]
    : [...workload.keys()];
  const visibleConsultantIds = consultantIds.filter((id) => team.some((member) => member.membershipId === id));

  const priorityCounts = executivePriorityDistribution(priorityFilter === "ALL" ? allOpenRecords : visibleRecords);
  const priorityTotal = priorityCounts.high + priorityCounts.medium + priorityCounts.low;
  let donutAngle = 0;
  const donutSegments = (Object.keys(priorityNames) as Array<keyof typeof priorityNames>).map((key) => {
    const count = priorityCounts[key];
    const from = donutAngle;
    donutAngle += priorityTotal ? count / priorityTotal * 360 : 0;
    return count ? `${priorityColors[key]} ${from}deg ${donutAngle}deg` : null;
  }).filter((segment): segment is string => segment !== null);

  const apiStages: Row[] = stages.map((stage): Row => ({
    ...stage,
    stageId: String(stage.stageId ?? ""),
    stageName: String(stage.stageName ?? "Etapa"),
  }));
  const scopedStages = priorityFilter === "ALL" ? apiStages : apiStages.map((stage) => {
    const stageRecords = visibleRecords.filter((record) => record.deal.stageId === stage.stageId);
    const amount = stageRecords.reduce((sum, record) => sum + moneyUnits(record.deal.estimatedAmount), 0n);
    return { ...stage, count: stageRecords.length, estimatedAmount: unitsMoney(amount) };
  });
  const stageValues = scopedStages.map((stage) => ({
    id: stage.stageId,
    label: stage.stageName,
    amount: moneyUnits(typeof stage.estimatedAmount === "string" ? stage.estimatedAmount : null),
  }));
  const strongestStages = [...stageValues].sort((left, right) => left.amount === right.amount ? 0 : left.amount > right.amount ? -1 : 1).slice(0, 3);
  const maxStageAmount = stageValues.reduce((max, stage) => stage.amount > max ? stage.amount : max, 0n);
  const areaPoints = stageValues.map((stage, index) => {
    const x = stageValues.length === 1 ? 160 : 14 + (index / (stageValues.length - 1)) * 292;
    const y = maxStageAmount > 0n ? 76 - Number(stage.amount * 56n / maxStageAmount) : 76;
    return { ...stage, x, y };
  });
  const areaPath = areaPoints.reduce((path, point, index) => {
    if (index === 0) return `M ${point.x} ${point.y}`;
    const previous = areaPoints[index - 1]!;
    const middle = (previous.x + point.x) / 2;
    return `${path} C ${middle} ${previous.y}, ${middle} ${point.y}, ${point.x} ${point.y}`;
  }, "");
  const areaFill = areaPoints.length === 1
    ? `M ${areaPoints[0]!.x - 24} 84 L ${areaPoints[0]!.x} ${areaPoints[0]!.y} L ${areaPoints[0]!.x + 24} 84 Z`
    : areaPoints.length ? `${areaPath} L ${areaPoints.at(-1)!.x} 84 L ${areaPoints[0]!.x} 84 Z` : "";

  const contractAmounts = workloadError ? [] : valuedAmounts;
  const minimum = contractAmounts.length ? contractAmounts.reduce((a, b) => a < b ? a : b) : null;
  const maximum = contractAmounts.length ? contractAmounts.reduce((a, b) => a > b ? a : b) : null;
  const chartDeals = valuedRecords.slice(0, 7);
  const chartAmounts = chartDeals.map((record) => moneyUnits(record.deal.estimatedAmount));
  const chartAverageUnits = averageMoneyUnits(chartAmounts);
  const benchmarkPercent = workloadError ? null : averageBenchmarkPercent(chartAmounts);
  const chartMax = chartDeals.reduce((max, record) => {
    const value = moneyUnits(record.deal.estimatedAmount);
    return value > max ? value : max;
  }, 0n);

  const conversionValue = cohort?.conversionPercent == null ? null : Number(cohort.conversionPercent);
  const conversion = conversionValue !== null && Number.isFinite(conversionValue) && conversionValue >= 0 && conversionValue <= 100
    ? conversionValue : null;
  const revenueValue = priorityFilter === "ALL" ? money(closed?.contractedRevenue) : "—";
  const periodWonCount = typeof closed?.wonCount === "number" && Number.isInteger(closed.wonCount) ? closed.wonCount : null;

  return <section className="space-y-4" aria-label="Painel executivo de métricas agro">
    <header className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm sm:px-5 lg:flex-row lg:items-center lg:justify-between">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-base font-bold tracking-tight text-slate-900 sm:text-lg"><span className="h-2 w-2 shrink-0 rounded-full bg-[#00a83e]" />Painel Executivo de Métricas Agro</h2>
        <p className="mt-1 text-[11px] text-slate-500">Visão da carteira aberta e dos negócios ganhos no período selecionado.</p>
      </div>
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end sm:justify-end">
        <div role="group" aria-label="Prioridade dos negócios" className="inline-flex min-h-10 max-w-full rounded-xl border border-slate-200 bg-slate-50 p-1">
          {([ ["ALL", "Todos os Negócios"], ["HIGH", "Prioridade Alta"], ["MEDIUM", "Prioridade Média"] ] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={priorityFilter === value} disabled={Boolean(workloadError && value !== "ALL")} onClick={() => setPriorityFilter(value)} className={`min-h-8 flex-1 rounded-lg px-2 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00a83e] disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none sm:px-3 sm:text-xs ${priorityFilter === value ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>{label}</button>)}
        </div>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <label className="min-w-0 text-slate-500">De<input aria-label="Início do período" type="date" className="mt-1 block min-h-9 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00a83e]" value={period.from} onChange={(event) => onPeriod({ ...period, from: event.target.value })} /></label>
          <label className="min-w-0 text-slate-500">Até (exclusivo)<input aria-label="Fim exclusivo do período" type="date" className="mt-1 block min-h-9 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00a83e]" value={period.to} onChange={(event) => onPeriod({ ...period, to: event.target.value })} /></label>
        </div>
      </div>
    </header>

    {!metrics && <p role="status" className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500">{loading ? "Carregando indicadores…" : "Indicadores indisponíveis. Atualize para tentar novamente."}</p>}

    <div className="grid min-w-0 gap-3 sm:grid-cols-2 2xl:grid-cols-4">
      <PanelCard label="Volume no funil" value={money(openAmount)} note="Oportunidades em aberto" icon={<CircleDollarSign size={18} aria-hidden="true" />} footer={<div className="flex items-center justify-between gap-2"><span>Volume aberto por etapa</span><span className="font-semibold text-slate-700">{scopedStages.length} {scopedStages.length === 1 ? "etapa" : "etapas"}</span></div>}>
        {maxStageAmount > 0n ? <svg viewBox="0 0 320 92" className="h-20 w-full overflow-visible" role="img" aria-label="Distribuição do volume das oportunidades abertas por etapa, sem eixo de tempo">
          <defs><linearGradient id={`crm-stage-area-${chartId}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#00a83e" stopOpacity="0.25" /><stop offset="100%" stopColor="#00a83e" stopOpacity="0.02" /></linearGradient></defs>
          <path d={areaFill} fill={`url(#crm-stage-area-${chartId})`} />
          <path d={areaPath} fill="none" stroke="#00a83e" strokeWidth="2.5" strokeLinecap="round" />
          {areaPoints.map((point) => <circle key={point.id} cx={point.x} cy={point.y} r="3" fill="white" stroke="#00a83e" strokeWidth="2"><title>{`${point.label}: ${formatCrmBrlCompact(unitsMoney(point.amount))}`}</title></circle>)}
        </svg> : <p className="text-xs text-slate-400">{loading ? "Carregando etapas…" : "Sem oportunidades abertas com valor."}</p>}
      </PanelCard>

      <PanelCard label="Oportunidades" value={openCount} note="Distribuição por prioridade na carteira aberta" icon={<BriefcaseBusiness size={18} aria-hidden="true" />} footer={<div className="flex flex-wrap gap-x-3 gap-y-1">{(Object.keys(priorityNames) as Array<keyof typeof priorityNames>).map((key) => <span key={key} className="inline-flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: priorityColors[key] }} />{priorityNames[key]} ({priorityCounts[key]})</span>)}</div>}>
        {!workloadError && priorityTotal > 0 ? <div className="relative h-24 w-24 rounded-full" style={{ background: `conic-gradient(${donutSegments.join(", ")})` }} role="img" aria-label={`Prioridade alta ${priorityCounts.high}, média ${priorityCounts.medium}, baixa ${priorityCounts.low}`}><div className="absolute inset-3 flex flex-col items-center justify-center rounded-full bg-white"><strong className="text-lg tabular-nums text-slate-800">{priorityTotal}</strong><span className="text-[9px] font-bold uppercase text-slate-500">negócios</span></div></div> : <p className="text-center text-xs text-slate-400">{workloadError ? "Distribuição indisponível" : loading ? "Carregando oportunidades…" : "Sem negócios em aberto"}</p>}
      </PanelCard>

      <PanelCard label="Ticket médio" value={averageValue} note="Valor estimado das oportunidades abertas com valor" icon={<BarChart3 size={18} aria-hidden="true" />} footer={<span>Faixa da carteira: {minimum === null ? "—" : formatCrmBrlCompact(unitsMoney(minimum))} a {maximum === null ? "—" : formatCrmBrlCompact(unitsMoney(maximum))}</span>}>
        {workloadError ? <p className="text-xs text-slate-400">Comparativo indisponível</p> : chartDeals.length > 0 && chartMax > 0n ? <div className="relative flex h-20 w-full items-end gap-2 px-1" role="img" aria-label={`Valores das oportunidades abertas exibidas. Média ${chartAverageUnits === null ? "indisponível" : money(unitsMoney(chartAverageUnits))}`}>
          {benchmarkPercent !== null && <div className="absolute left-0 right-0 z-10 border-t border-dashed border-amber-400" style={{ bottom: `${benchmarkPercent}%` }}><span className="absolute -top-3 right-0 bg-white px-1 text-[9px] font-semibold text-amber-700">Média</span></div>}
          {chartDeals.map((record) => {
            const amount = moneyUnits(record.deal.estimatedAmount);
            const height = amount > 0n ? Math.max(4, Number(amount * 1_000n / chartMax) / 10) : 0;
            return <div key={record.deal.id} className="group relative z-0 flex h-full min-w-0 flex-1 items-end" title={`${record.deal.title}: ${money(record.deal.estimatedAmount)}`}><div className="w-full rounded-t bg-amber-400 transition-colors group-hover:bg-amber-500" style={{ height: `${height}%` }} /></div>;
          })}
        </div> : <p className="text-xs text-slate-400">{loading ? "Carregando oportunidades…" : "Sem valores para comparar."}</p>}
      </PanelCard>

      <PanelCard label="Faturamento" value={revenueValue} note={priorityFilter === "ALL" ? "Valor dos negócios ganhos no período · não é receita recebida" : "Ganhos filtrados por prioridade não estão disponíveis na API"} icon={<TrendingUp size={18} aria-hidden="true" />} highlight footer={<span>{priorityFilter !== "ALL" ? "Valor indisponível para este filtro" : periodWonCount === null ? "Quantidade de ganhos indisponível" : `${periodWonCount} ${periodWonCount === 1 ? "negócio ganho" : "negócios ganhos"}`}</span>}>
        <div className="w-full rounded-xl border border-slate-100 bg-slate-50 p-3">
          <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500"><span>Conversão da coorte no período</span><strong className="text-emerald-700">{priorityFilter === "ALL" && conversion !== null ? `${conversion}%` : "—"}</strong></div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-label="Conversão da coorte no período" aria-valuemin={0} aria-valuemax={100} aria-valuenow={priorityFilter === "ALL" ? conversion ?? 0 : 0}><div className="h-full rounded-full bg-[#00a83e] transition-[width]" style={{ width: priorityFilter === "ALL" && conversion !== null ? `${conversion}%` : "0%" }} /></div>
          {conversion === null && <p className="mt-1 text-[9px] text-slate-400">Indicador indisponível; a API não fornece meta de faturamento.</p>}
        </div>
      </PanelCard>
    </div>

    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.9fr)_minmax(18rem,1fr)]">
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <header className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3"><div><h3 className="text-sm font-bold text-slate-900">Volume alocado por etapa</h3><p className="mt-1 text-[11px] text-slate-500">Carteira aberta agrupada pelas etapas reais do pipeline</p></div><span className="shrink-0 text-[11px] text-slate-500">{scopedStages.length} {scopedStages.length === 1 ? "etapa" : "etapas"} no funil</span></header>
        <div className="space-y-2">{scopedStages.map((stage) => {
          const amount = typeof stage.estimatedAmount === "string" ? stage.estimatedAmount : null;
          const units = moneyUnits(amount);
          const share = amount !== null && openAmount !== null && moneyUnits(openAmount) > 0n
            ? Number(units * 10_000n / moneyUnits(openAmount)) / 100 : null;
          const count = typeof stage.count === "number" && Number.isFinite(stage.count) ? stage.count : 0;
          return <div key={stage.stageId} className="grid min-h-12 min-w-0 grid-cols-[minmax(0,1fr)_minmax(3.5rem,7rem)_auto] items-center gap-2 rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2 text-xs sm:gap-3">
            <div className="min-w-0"><p className="truncate font-semibold text-slate-800">{stage.stageName}</p><p className="text-[10px] text-slate-500">{count} {count === 1 ? "oportunidade" : "oportunidades"}</p></div>
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-[#00a83e]" style={{ width: `${Math.min(100, share ?? 0)}%` }} /></div>
            <div className="min-w-[5rem] text-right tabular-nums"><p className="font-semibold text-slate-800">{money(amount)}</p><p className="text-[10px] text-slate-500">{share === null ? "—" : `${share.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% do total`}</p></div>
          </div>;
        })}{scopedStages.length === 0 && <p className="py-4 text-xs text-slate-500">Nenhuma etapa disponível no pipeline.</p>}</div>
      </section>

      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <header className="mb-3 border-b border-slate-100 pb-3"><h3 className="flex items-center gap-2 text-sm font-bold text-slate-900"><Users size={16} className="text-emerald-700" aria-hidden="true" />Consultores em atividade</h3><p className="mt-1 text-[11px] text-slate-500">Carteira aberta · ganhos no período</p></header>
        {workloadError && <p role="status" className="mb-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">Carteiras indisponíveis. Atualize para tentar novamente.</p>}
        <div className="divide-y divide-slate-100">{visibleConsultantIds.map((id) => {
          const current = workload.get(id);
          const won = wonByOwner.get(id);
          const name = team.find((member) => member.membershipId === id)?.name;
          const fullName = name ? formatFullName(name) : "Consultor não disponível";
          const peers = team.map((member) => member.name);
          return <div key={id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 py-3 text-xs">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-50 text-[9px] font-bold text-emerald-700">{name ? getInitials(name) : "?"}</span>
            <div className="min-w-0"><p title={fullName} aria-label={fullName} className="truncate font-semibold text-slate-800">{name ? formatShortName(name, peers) : fullName}</p><p className="text-[10px] text-slate-500">{workloadError ? "Carteira indisponível" : `${current?.count ?? 0} ${current?.count === 1 ? "oportunidade" : "oportunidades"}`}</p></div>
            <div className="text-right tabular-nums"><p className="font-semibold text-slate-800">{workloadError ? "—" : formatCrmBrlCompact(unitsMoney(current?.volume ?? 0n))}</p><p className="text-[10px] font-semibold text-emerald-700">{priorityFilter !== "ALL" ? "Ganhos indisponíveis por prioridade" : money(won?.contractedRevenue) + " ganhos"}</p></div>
          </div>;
        })}{visibleConsultantIds.length === 0 && !workloadError && <p className="py-4 text-xs text-slate-500">Nenhum consultor com oportunidades ou ganhos no período.</p>}</div>
        {loading && <p role="status" className="mt-3 text-xs text-slate-500">Atualizando carteiras…</p>}
      </section>
    </div>
    {strongestStages.length > 0 && <p className="sr-only">Etapas de maior volume: {strongestStages.map((stage) => stage.label).join(", ")}</p>}
  </section>;
}
