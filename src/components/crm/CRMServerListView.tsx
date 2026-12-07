import { CalendarDays, ExternalLink, MessageCircle, Pencil, Share2 } from "lucide-react";
import type { TeamMember } from "../../dashboard/team";
import type { CrmDealRecord, CrmStage } from "../../dashboard/crm/api";
import { formatCrmBrlCompact } from "../../dashboard/crm/money";
import { CRMTagChip } from "./CRMTagChip";

type Props = {
  records: CrmDealRecord[]; stages: CrmStage[]; team: TeamMember[]; membershipId: string; isOwner: boolean; busy: boolean;
  onOpen: (record: CrmDealRecord) => void; onEdit: (record: CrmDealRecord) => void;
  onMove: (record: CrmDealRecord, stageId: string) => void; onShare: (record: CrmDealRecord) => void; onWhatsApp: (record: CrmDealRecord) => void;
};

export function CRMServerListView({ records, stages, team, membershipId, isOwner, busy, onOpen, onEdit, onMove, onShare, onWhatsApp }: Props) {
  if (records.length === 0) return <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Nenhuma oportunidade encontrada.</div>;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white" aria-label="Lista de oportunidades">
    <table className="w-full min-w-[1200px] table-fixed text-left text-xs">
      <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wide text-slate-500"><tr><th className="w-[21%] px-3 py-2.5">Oportunidade e tags</th><th className="w-[16%] px-3 py-2.5">Cliente / Fazenda</th><th className="w-[13%] px-3 py-2.5">Fase do pipeline</th><th className="w-[12%] px-3 py-2.5">Consultor</th><th className="w-[11%] px-3 py-2.5 text-right">Valor estimado</th><th className="w-[10%] px-3 py-2.5">Fechamento</th><th className="w-[8%] px-3 py-2.5">Probabilidade</th><th className="w-[9%] px-3 py-2.5">Ações</th></tr></thead>
      <tbody className="divide-y divide-slate-100">{records.map((record) => {
        const deal = record.deal;
        const canEdit = deal.outcome === "OPEN" && (isOwner || deal.ownerMembershipId === membershipId);
        const probability = deal.probabilityOverride ?? record.stage.defaultProbability;
        const location = [record.farm?.municipality, record.farm?.state].filter(Boolean).join(" / ");
        return <tr key={deal.id} className="align-top transition-colors hover:bg-slate-50/70">
          <td className="px-3 py-2"><button type="button" onClick={() => onOpen(record)} title={deal.title} className="block max-w-full truncate text-left text-xs font-semibold text-slate-900 hover:text-emerald-700">{deal.title}</button><div className="mt-1 flex max-w-full flex-wrap gap-1">{(record.tags ?? []).map((tag) => <CRMTagChip key={tag.id} tag={tag} className="max-w-32 truncate px-1.5 py-0.5 text-[9px]" />)}</div></td>
          <td className="px-3 py-2"><span className="block truncate font-medium text-slate-800" title={record.customer?.displayName ?? ""}>{record.customer?.displayName ?? "Sem cliente"}</span><span className="mt-0.5 block truncate text-[11px] text-slate-500" title={record.farm?.name ?? ""}>{record.farm?.name ?? "Sem propriedade"}{location ? ` · ${location}` : ""}</span></td>
          <td className="px-3 py-2">{canEdit ? <select aria-label={`Fase de ${deal.title}`} className="max-w-full rounded-lg border border-slate-200 bg-white px-2 py-1 font-medium text-slate-700 focus:border-emerald-500" value={deal.stageId} disabled={busy} onChange={(event) => onMove(record, event.target.value)}>{stages.map((stage) => <option key={stage.id} value={stage.id}>{stage.name}</option>)}</select> : <span className="inline-block max-w-full truncate rounded-full bg-slate-100 px-2 py-1 font-medium text-slate-600">{record.stage.name}</span>}</td>
          <td className="px-3 py-2 text-slate-700">{team.find((member) => member.membershipId === deal.ownerMembershipId)?.name ?? "Não disponível"}</td>
          <td className="px-3 py-2 text-right font-semibold tabular-nums text-slate-800">{deal.estimatedAmount ? formatCrmBrlCompact(deal.estimatedAmount) || "Valor indisponível" : "—"}</td>
          <td className="px-3 py-2"><span className={deal.expectedCloseOn && deal.expectedCloseOn < today ? "text-amber-700" : "text-slate-600"}>{deal.expectedCloseOn ? <><CalendarDays size={12} className="mr-1 inline" />{deal.expectedCloseOn.split("-").reverse().join("/")}</> : "—"}</span></td>
          <td className="px-3 py-2">{probability == null ? <span className="text-slate-400">—</span> : <div className="flex items-center gap-2"><div className="h-1.5 min-w-8 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.max(0, Math.min(100, probability))}%` }} /></div><span className="font-semibold tabular-nums text-slate-700">{probability}%</span></div>}</td>
          <td className="px-3 py-2"><div className="flex gap-0.5"><button aria-label={`Compartilhar ${deal.title}`} title="Compartilhar" onClick={() => onShare(record)} className="rounded-md p-1 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700"><Share2 size={14} /></button>{deal.customerId && <button aria-label={`WhatsApp de ${deal.title}`} title="WhatsApp" onClick={() => onWhatsApp(record)} className="rounded-md p-1 text-emerald-600 hover:bg-emerald-50"><MessageCircle size={14} /></button>}<button aria-label={`Abrir ${deal.title}`} title="Detalhes" onClick={() => onOpen(record)} className="rounded-md p-1 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700"><ExternalLink size={14} /></button>{canEdit && <button aria-label={`Editar ${deal.title}`} title="Editar" onClick={() => onEdit(record)} className="rounded-md p-1 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700"><Pencil size={14} /></button>}</div></td>
        </tr>;
      })}</tbody>
    </table>
  </div>;
}
