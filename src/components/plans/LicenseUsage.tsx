import { ArrowUpRight, AlertTriangle, Users } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

interface LicenseUsageProps {
  contracted: number | null;
  occupied: number | null;
  available: number | null;
  capacityStatus: "CONSISTENT" | "OVER_CAPACITY" | "ITEM_QUANTITY_MISMATCH" | "UNKNOWN";
  onManageTeam?: () => void;
  canPurchaseLicenses?: boolean;
  onAddLicenses?: () => void;
  compact?: boolean;
  showCapacityAlerts?: boolean;
}

interface LicenseCapacityAlertsProps {
  contracted: number | null;
  occupied: number | null;
  capacityStatus: LicenseUsageProps["capacityStatus"];
}

export function LicenseCapacityAlerts({ contracted, occupied, capacityStatus }: LicenseCapacityAlertsProps) {
  const exceeded = capacityStatus === "OVER_CAPACITY" || (contracted !== null && occupied !== null && occupied > contracted);
  if (!exceeded && capacityStatus !== "ITEM_QUANTITY_MISMATCH") return null;

  return <div className="space-y-3">
    {exceeded && capacityStatus !== "ITEM_QUANTITY_MISMATCH" && <div role="status" className="flex items-start gap-3 rounded-xl bg-amber-50 px-4 py-3.5 text-sm text-amber-950"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /><p><span className="font-semibold">Capacidade excedida.</span> A equipe utiliza mais licenças que o total contratado. Fale com a equipe Ceruti para revisar.</p></div>}
    {capacityStatus === "ITEM_QUANTITY_MISMATCH" && <div role="status" className="flex items-start gap-3 rounded-xl bg-amber-50 px-4 py-3.5 text-sm text-amber-950"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /><p><span className="font-semibold">Precisamos conferir sua capacidade.</span> Os dados do contrato e da cobrança estão diferentes. Entre em contato com a equipe Ceruti.</p></div>}
  </div>;
}

export function LicenseUsage({ contracted, occupied, available, capacityStatus, onManageTeam, canPurchaseLicenses = false, onAddLicenses, compact = false, showCapacityAlerts = true }: LicenseUsageProps) {
  const reduceMotion = useReducedMotion();
  const percentage = contracted !== null && contracted > 0 && occupied !== null
    ? Math.round((occupied / contracted) * 100)
    : null;
  const visualPercentage = percentage === null ? 0 : Math.min(percentage, 100);
  const exceeded = capacityStatus === "OVER_CAPACITY" || (contracted !== null && occupied !== null && occupied > contracted);

  return <section aria-label="Utilização das licenças" className={`min-w-0 rounded-2xl bg-white ${compact ? "p-5 sm:p-6" : "p-6"}`}>
    <header className="flex flex-col gap-3 2xl:flex-row 2xl:items-start 2xl:justify-between">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800"><Users className="h-5 w-5" aria-hidden="true" /></span>
        <div><p className="text-base font-bold text-slate-900">Licenças da equipe</p><p className="mt-0.5 text-sm text-slate-500">Capacidade atual da organização</p></div>
      </div>
      <div className="flex flex-wrap items-center justify-start gap-2 2xl:justify-end">
        {canPurchaseLicenses && <button type="button" onClick={onAddLicenses} disabled={!onAddLicenses} title={!onAddLicenses ? "A ampliação de licenças ainda não está habilitada neste ambiente." : undefined} className="inline-flex min-h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-55">Adicionar licenças</button>}
        {onManageTeam && <button type="button" onClick={onManageTeam} className="inline-flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-3 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">Gerenciar equipe<ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" /></button>}
      </div>
    </header>

    <div className="mt-6 grid grid-cols-3 divide-x divide-slate-100">
      <div className="min-w-0 pr-2"><p className="text-sm font-medium text-slate-500">Contratadas</p><p className="mt-1 text-3xl font-bold tabular-nums tracking-tight text-slate-950">{contracted ?? "—"}</p></div>
      <div className="min-w-0 px-3"><p className="text-sm font-medium text-slate-500">Utilizadas</p><p className="mt-1 text-3xl font-bold tabular-nums tracking-tight text-slate-950">{occupied ?? "—"}</p></div>
      <div className="min-w-0 pl-3"><p className="text-sm font-medium text-slate-500">Disponíveis</p><p className="mt-1 text-3xl font-bold tabular-nums tracking-tight text-emerald-800">{available ?? "—"}</p></div>
    </div>

    <div className="mt-6">
      <div className="mb-2 flex items-center justify-between gap-3 text-sm">
        <span className="font-medium text-slate-600">Ocupação</span>
        <span className={`font-bold tabular-nums ${exceeded ? "text-amber-800" : "text-slate-800"}`}>{percentage === null ? (contracted === 0 && occupied !== null ? "Sem capacidade contratada" : "Indisponível") : `${percentage}%${exceeded ? " · acima da capacidade" : ""}`}</span>
      </div>
      <div className={`h-2.5 overflow-hidden rounded-full ${exceeded ? "bg-amber-100" : "bg-slate-100"}`} role="img" aria-label={percentage === null ? "Taxa de ocupação indisponível" : `Ocupação de ${percentage}%${exceeded ? ", acima da capacidade" : ""}`}>
        <motion.div className={`h-full rounded-full ${exceeded ? "bg-amber-500" : "bg-emerald-600"}`} initial={reduceMotion ? false : { width: 0 }} animate={{ width: `${visualPercentage}%` }} transition={{ duration: reduceMotion ? 0 : 0.62, ease: [0.22, 1, 0.36, 1] }} />
      </div>
    </div>

    {showCapacityAlerts && <div className="mt-4"><LicenseCapacityAlerts contracted={contracted} occupied={occupied} capacityStatus={capacityStatus} /></div>}
  </section>;
}
