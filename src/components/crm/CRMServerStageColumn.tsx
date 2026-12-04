import { useRef } from "react";
import type { TeamMember } from "../../dashboard/team";
import type { CrmDealRecord, CrmStage } from "../../dashboard/crm/api";
import { ArrowDownToLine, GripVertical, LoaderCircle, MapPin, UserRound } from "lucide-react";
import { formatCrmBrlCompact } from "../../dashboard/crm/money";
import { CRMTagChip } from "./CRMTagChip";
import { formatFullName, formatShortName } from "../../dashboard/user-name";

type StageSummary = { count: number; estimatedAmount: string | null } | null;
type Props = {
  stage: CrmStage;
  stages: CrmStage[];
  records: CrmDealRecord[];
  team: TeamMember[];
  summary: StageSummary;
  busy: boolean;
  savingId?: string | null;
  canMove: (record: CrmDealRecord) => boolean;
  onMove: (record: CrmDealRecord, stageId: string) => void;
  onOpen: (record: CrmDealRecord) => void;
  onShare: (record: CrmDealRecord) => void;
  onWhatsApp: (record: CrmDealRecord) => void;
  draggingId?: string | null;
  dropTarget?: boolean;
  onDragStart?: (record: CrmDealRecord) => void;
  onDragEnd?: () => void;
  onDragOver?: (stageId: string) => void;
  onDrop?: (stageId: string) => void;
};

const priorities: Record<string, string> = { LOW: "Baixa", NORMAL: "Normal", HIGH: "Alta", URGENT: "Urgente" };

export function CRMServerStageColumn({ stage, stages, records, team, summary, busy, savingId, canMove, onMove, onOpen, onShare, onWhatsApp, draggingId, dropTarget, onDragStart, onDragEnd, onDragOver, onDrop }: Props) {
  const suppressClickAfterDrag = useRef(false);
  return <section aria-label={stage.name} onDragOver={(event) => { if (!draggingId) return; event.preventDefault(); event.dataTransfer.dropEffect = "move"; onDragOver?.(stage.id); }} onDrop={(event) => { event.preventDefault(); onDrop?.(stage.id); }} className={`flex h-fit w-[min(18rem,calc(100vw-2rem))] shrink-0 self-start flex-col rounded-2xl border bg-slate-50/80 p-2.5 transition-[background-color,border-color,box-shadow,transform] duration-200 sm:w-[19rem] motion-reduce:transform-none motion-reduce:transition-none ${dropTarget ? "scale-[1.005] border-2 border-[#00a83e] bg-emerald-50/80 shadow-md ring-4 ring-[#00a83e]/15" : "border-slate-200"}`}>
    <header className="mb-2.5 flex items-start gap-2 border-b border-slate-200 pb-2.5">
      <span aria-hidden="true" className="mt-1 h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-white shadow-sm" style={{ backgroundColor: stage.color ?? "#00a83e" }} />
      <div className="min-w-0 flex-1"><h2 className="truncate text-[15px] font-bold text-slate-900">{stage.name}</h2><p className="mt-1 text-[13px] text-slate-600">{summary ? `${summary.count} em aberto na etapa (sem filtros)` : `${records.length} carregadas`}</p><p className="mt-1 text-[13px] font-semibold text-slate-800">{summary?.estimatedAmount != null ? formatCrmBrlCompact(summary.estimatedAmount) || "Valor indisponível" : "Valor da etapa indisponível"}</p></div>
    </header>
    {dropTarget && draggingId && <div aria-live="polite" className="mb-3 flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#00a83e] bg-emerald-50 px-3 py-2 text-center text-xs font-bold text-[#008a33] motion-safe:animate-pulse motion-reduce:animate-none"><ArrowDownToLine size={15} aria-hidden="true" />Soltar oportunidade em {stage.name}</div>}
    <div className="space-y-2.5">
      {records.map((record) => {
        const deal = record.deal;
        const probability = deal.probabilityOverride ?? stage.defaultProbability;
        const person = team.find((member) => member.membershipId === deal.ownerMembershipId);
        const location = [record.farm?.municipality, record.farm?.state].filter(Boolean).join(" / ");
        const isDragging = draggingId === deal.id;
        const isSaving = savingId === deal.id;
        return <article key={deal.id} draggable={!busy && !isSaving && canMove(record)} aria-grabbed={isDragging} onClick={(event) => { if (suppressClickAfterDrag.current) { suppressClickAfterDrag.current = false; return; } if ((event.target as HTMLElement).closest("button,select,input,textarea,a,summary,details,[role='button']")) return; onOpen(record); }} onDragStart={(event) => { if ((event.target as HTMLElement).closest("button,select,input,textarea,a,summary,details,[role='button']")) { event.preventDefault(); return; } suppressClickAfterDrag.current = true; event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", deal.id); const card = event.currentTarget; const bounds = card.getBoundingClientRect(); const preview = card.cloneNode(true) as HTMLElement; preview.setAttribute("aria-hidden", "true"); preview.removeAttribute("draggable"); Object.assign(preview.style, { position: "fixed", left: "-10000px", top: "-10000px", width: `${bounds.width}px`, minHeight: "0", opacity: "0.92", transform: "rotate(1deg) scale(1.02)", border: "1px solid #00a83e", background: "#ffffff", boxShadow: "0 16px 32px rgba(15, 23, 42, 0.18)", pointerEvents: "none" }); document.body.appendChild(preview); event.dataTransfer.setDragImage(preview, Math.max(0, Math.min(event.clientX - bounds.left, bounds.width)), Math.max(0, Math.min(event.clientY - bounds.top, bounds.height))); window.setTimeout(() => preview.remove(), 0); onDragStart?.(record); }} onDragEnd={() => { onDragEnd?.(); window.setTimeout(() => { suppressClickAfterDrag.current = false; }, 0); }} className={`flex min-h-[18.5rem] cursor-pointer flex-col rounded-xl border border-slate-200 bg-white p-2.5 transition-[border-color,box-shadow,opacity,transform] duration-200 hover:border-emerald-200 hover:shadow-sm focus-within:border-[#00a83e] focus-within:ring-2 focus-within:ring-[#00a83e]/15 motion-reduce:transition-none ${isDragging ? "scale-[.98] border-dashed border-[#00a83e] bg-emerald-50/50 opacity-25 shadow-inner motion-reduce:transform-none" : ""} ${isSaving ? "border-emerald-200" : ""}`}>
            <div className="-mx-2.5 -mt-2.5 mb-2 rounded-t-xl bg-slate-100/80 px-2.5 pb-2.5 pt-2.5">
            {isSaving && <p role="status" className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white px-2 py-1 text-xs font-semibold text-emerald-800"><LoaderCircle size={14} className="animate-spin motion-reduce:animate-none" />Salvando etapa</p>}
            <div className="mb-2 flex items-center justify-between gap-2"><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${deal.priority === "HIGH" || deal.priority === "URGENT" ? "bg-amber-50 text-amber-800" : "bg-white text-slate-600"}`}>{priorities[deal.priority] ?? deal.priority}</span>{canMove(record) && <span title="Arraste para mover" className="text-slate-400"><GripVertical size={17} /></span>}</div>
            <button type="button" onClick={() => onOpen(record)} className="w-full rounded text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00a83e]"><span className="block truncate text-[15px] font-bold leading-snug text-slate-900" title={deal.title}>{deal.title}</span></button>
            {record.tags && record.tags.length > 0 && <div className="mt-2 flex min-h-6 flex-wrap items-center gap-1.5">{record.tags.slice(0, 3).map((tag) => <CRMTagChip key={tag.id} tag={tag} className="max-w-32 truncate" />)}{record.tags.length > 3 && <details className="group"><summary aria-label={`Mostrar mais ${record.tags.length - 3} tags`} className="cursor-pointer list-none rounded-full px-1.5 py-0.5 text-[11px] font-semibold text-slate-500 hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00a83e]">+{record.tags.length - 3}</summary><div className="mt-1 flex flex-wrap gap-1.5">{record.tags.slice(3).map((tag) => <CRMTagChip key={tag.id} tag={tag} className="max-w-32 truncate" />)}</div></details>}</div>}
          </div>
          <div className="mt-2.5 space-y-2">
            <p className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-slate-800" title={record.customer?.displayName ?? "Cliente não vinculado"}>
              <UserRound size={16} aria-hidden="true" className="shrink-0 text-slate-500" />
              <span className="truncate">{record.customer?.displayName ?? "Cliente não vinculado"}</span>
            </p>
            <p className="flex min-w-0 items-center gap-1.5 text-[13px] text-slate-500" title={record.farm ? `${record.farm.name}${location ? ` · ${location}` : ""}` : "Sem propriedade cadastrada"}>
              <MapPin size={16} aria-hidden="true" className="shrink-0 text-slate-400" />
              <span className="truncate">{record.farm ? `${record.farm.name}${location ? ` · ${location}` : ""}` : "Sem propriedade cadastrada"}</span>
            </p>
          </div>
          <div className="mt-auto grid grid-cols-[1fr_auto] items-end gap-2 border-t border-slate-100 pt-3.5"><div className="min-w-0"><p className="text-[10px] font-semibold tracking-wide text-slate-400">VALOR ESTIMADO</p><p className="truncate text-lg font-bold text-emerald-800">{deal.estimatedAmount ? formatCrmBrlCompact(deal.estimatedAmount) || "Valor indisponível" : "—"}</p></div><div className="max-w-28 text-right"><p className="text-[10px] font-semibold tracking-wide text-slate-400">CONSULTOR</p><p className="truncate text-[13px] font-semibold text-slate-700" title={person ? formatFullName(person.name) : "Consultor não disponível"} aria-label={person ? formatFullName(person.name) : "Consultor não disponível"}>{person ? formatShortName(person.name, team.map((member) => member.name)) : "Consultor não disponível"}</p></div></div>
          {probability != null && <div className="mt-2.5 flex items-center gap-2"><div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full transition-[width] duration-200 motion-reduce:transition-none" style={{ width: `${Math.min(100, Math.max(0, probability))}%`, backgroundColor: stage.color ?? "#00a83e" }} /></div><span className="text-xs font-medium text-slate-600">{probability}%</span></div>}
          <div className="mt-3 flex flex-wrap items-center justify-end gap-1"><button type="button" className="rounded-lg px-2 py-1.5 text-[13px] font-semibold text-slate-600 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00a83e] disabled:opacity-40" disabled={!deal.customerId} onClick={() => onWhatsApp(record)}>WhatsApp</button><button type="button" className="rounded-lg px-2 py-1.5 text-[13px] font-semibold text-slate-600 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00a83e]" onClick={() => onShare(record)}>Compartilhar</button></div>
          <select aria-label={`Mover ${deal.title} de etapa`} className="mt-2 min-h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-[13px] text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00a83e] disabled:opacity-50" value={deal.stageId} disabled={busy || !canMove(record)} onChange={(event) => onMove(record, event.target.value)}>{stages.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}</select>
        </article>;
      })}
      {records.length === 0 && <p className="rounded-xl border border-dashed border-slate-200 bg-white px-3 py-8 text-center text-xs text-slate-500">Sem oportunidades nesta etapa</p>}
    </div>
  </section>;
}
