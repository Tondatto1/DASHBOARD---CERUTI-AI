import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { CrmDealRecord } from "../../dashboard/crm/api";
import { crmTimelineSpan, initialCrmTimelineMonth, monthOffset } from "../../dashboard/crm/timeline";
import { formatCrmBrlCompact } from "../../dashboard/crm/money";

const DAY = 86_400_000;
const utcDay = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY;

export function CRMServerGanttView({ records, onOpen }: { records: CrmDealRecord[]; onOpen: (record: CrmDealRecord) => void }) {
  const [firstMonth, setFirstMonth] = useState(() => initialCrmTimelineMonth(records));
  const months = Array.from({ length: 4 }, (_, index) => monthOffset(firstMonth, index));
  const windowStart = utcDay(`${firstMonth}-01`);
  const windowEnd = utcDay(`${monthOffset(firstMonth, 4)}-01`);
  const duration = windowEnd - windowStart;
  return <section className="rounded-2xl border border-slate-200 bg-white" aria-label="Cronograma de oportunidades">
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3"><div><h2 className="text-sm font-bold text-slate-900">Cronograma e janela de fechamento</h2><p className="text-xs text-slate-500">Da criação à previsão de fechamento de cada oportunidade</p></div><div className="flex items-center gap-1"><button aria-label="Período anterior" className="rounded-lg border border-slate-200 p-2 hover:bg-slate-50" onClick={() => setFirstMonth(monthOffset(firstMonth, -4))}><ChevronLeft size={15} /></button><span className="min-w-28 text-center text-xs font-semibold text-slate-600">{firstMonth} – {months[3]}</span><button aria-label="Próximo período" className="rounded-lg border border-slate-200 p-2 hover:bg-slate-50" onClick={() => setFirstMonth(monthOffset(firstMonth, 4))}><ChevronRight size={15} /></button></div></header>
    <div className="overflow-x-auto"><div className="min-w-[950px]"><div className="grid grid-cols-[285px_1fr] border-b border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500"><div className="px-4 py-3">Oportunidade &amp; cliente</div><div className="grid grid-cols-4">{months.map((month) => <div key={month} className="border-l border-slate-100 px-2 py-3 text-center">{new Date(`${month}-01T12:00:00Z`).toLocaleDateString("pt-BR", { month: "short", year: "numeric", timeZone: "UTC" })}</div>)}</div></div>
      {records.map((record) => {
        const span = crmTimelineSpan(record);
        const left = span ? Math.max(0, (utcDay(span.start) - windowStart) / duration * 100) : 0;
        const right = span ? Math.min(100, (utcDay(span.end) + 1 - windowStart) / duration * 100) : 0;
        const visible = span && right > left && right > 0 && left < 100;
        const probability = record.deal.probabilityOverride ?? record.stage.defaultProbability;
        return <div key={record.deal.id} className="grid min-h-12 grid-cols-[285px_1fr] border-b border-slate-100 hover:bg-slate-50/70"><button className="min-w-0 px-4 py-2 text-left" onClick={() => onOpen(record)}><span className="block truncate text-xs font-semibold text-slate-900" title={record.deal.title}>{record.deal.title}</span><span className="block truncate text-[11px] text-slate-500">{record.customer?.displayName ?? "Sem cliente"} · {record.deal.estimatedAmount ? formatCrmBrlCompact(record.deal.estimatedAmount) || "Valor indisponível" : "Sem valor"}</span></button><div className="relative grid grid-cols-4" aria-label={span ? `Criado em ${span.start}; fechamento previsto para ${span.end}` : "Período indisponível"}>{months.map((month) => <div key={month} className="border-l border-slate-100" />)}{visible && <button className="absolute top-3 flex h-6 min-w-6 items-center justify-between gap-2 overflow-hidden rounded-md px-2 text-left text-[10px] font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700" style={{ left: `${left}%`, width: `${right - left}%`, backgroundColor: /^#[0-9a-fA-F]{6}$/.test(record.stage.color ?? "") ? record.stage.color! : "#00a83e" }} title={`${record.stage.name} · ${span.start} a ${span.end}${probability == null ? "" : ` · ${probability}%`}`} onClick={() => onOpen(record)}><span className="truncate">{record.stage.name}</span>{probability != null && <span className="shrink-0">{probability}%</span>}</button>}{!span && <span className="absolute left-3 top-4 text-xs text-slate-400">Sem período válido</span>}</div></div>;
      })}{records.length === 0 && <p className="p-8 text-center text-sm text-slate-500">Nenhuma oportunidade encontrada.</p>}
    </div></div><p className="border-t border-slate-100 px-4 py-2 text-[11px] text-slate-500">As barras usam a data de criação e a previsão de fechamento informadas pela API. A criação não representa o início efetivo da negociação.</p>
  </section>;
}
