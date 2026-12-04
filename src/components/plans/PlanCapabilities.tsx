import { Activity, BriefcaseBusiness, CalendarDays, Check, LayoutDashboard, Users, X } from "lucide-react";
import type { DashboardPlanCapabilities } from "../../auth/api";

const features: Array<{ id: keyof DashboardPlanCapabilities; label: string; description: string; Icon: typeof Users }> = [
  { id: "overview", label: "Visão geral", description: "Indicadores da operação", Icon: LayoutDashboard },
  { id: "team", label: "Equipe", description: "Acessos e colaboradores", Icon: Users },
  { id: "monitoring", label: "Monitoramento", description: "Atividade e acompanhamento", Icon: Activity },
  { id: "automaticScheduling", label: "Calendário inteligente", description: "Agenda compartilhada", Icon: CalendarDays },
  { id: "intelligentCrm", label: "CRM inteligente", description: "Gestão de oportunidades", Icon: BriefcaseBusiness },
];

export function PlanCapabilities({ capabilities }: { capabilities: DashboardPlanCapabilities }) {
  return <section aria-labelledby="plan-capabilities-title">
    <div className="mb-4 flex items-end justify-between gap-3"><div><h2 id="plan-capabilities-title" className="text-lg font-bold tracking-tight text-slate-950">Recursos do seu plano</h2><p className="mt-1 text-sm text-slate-500">Disponibilidade conforme sua assinatura atual.</p></div></div>
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
      {features.map(({ id, label, description, Icon }) => {
        const available = capabilities[id];
        return <li key={id} className={`flex min-w-0 items-start gap-3 rounded-xl px-4 py-4 ${available ? "bg-white" : "bg-slate-100/70"}`}>
          <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${available ? "bg-emerald-50 text-emerald-800" : "bg-slate-200/70 text-slate-500"}`}><Icon className="h-4 w-4" aria-hidden="true" /></span>
          <span className="min-w-0"><span className={`flex items-center gap-1.5 text-base font-semibold ${available ? "text-slate-900" : "text-slate-500"}`}>{label}{available ? <Check className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-label="Disponível" /> : <X className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-label="Indisponível" />}</span><span className="mt-1 block text-sm leading-5 text-slate-500">{available ? description : "Não incluído nesta assinatura"}</span></span>
        </li>;
      })}
    </ul>
  </section>;
}
