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
}

export function LicenseUsage({ contracted, occupied, available, capacityStatus, onManageTeam, canPurchaseLicenses = false, onAddLicenses, compact = false }: LicenseUsageProps) {
  const reduceMotion = useReducedMotion();
  const percentage = contracted !== null && contracted > 0 && occupied !== null
    ? Math.round((occupied / contracted) * 100)
    : null;
  const visualPercentage = percentage === null ? 0 : Math.min(percentage, 100);
  const exceeded = capacityStatus === "OVER_CAPACITY" || (contracted !== null && occupied !== null && occupied > contracted);

  return <section aria-label="Utilização das licenças" className={`min-w-0 rounded-2xl bg-white ${compact ? "p-4 sm:p-5" : "p-5 sm:p-6"}`}>
    <header className="flex items-start justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800"><Users className="h-5 w-5" aria-hidden="true" /></span>
        <div><p className="text-sm font-bold text-slate-900">Licenças da equipe</p><p className="mt-0.5 text-xs text-slate-500">Capacidade atual da organização</p></div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-1">
        {canPurchaseLicenses && <button type="button" onClick={onAddLicenses} disabled={!onAddLicenses} title={!onAddLicenses ? "A ampliação de licenças ainda não está habilitada neste ambiente." : undefined} className="inline-flex min-h-10 shrink-0 items-center rounded-lg px-2.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:cursor-not-allowed disabled:opacity-55">Adicionar licenças</button>}
        {onManageTeam && <button type="button" onClick={onManageTeam} className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">Gerenciar equipe<ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" /></button>}
      </div>
    </header>

    <div className="mt-5 grid grid-cols-3 divide-x divide-slate-100">
      <div className="pr-2"><p className="text-[11px] font-medium text-slate-500 sm:text-xs">Contratadas</p><p className="mt-1 text-2xl font-bold tabular-nums tracking-tight text-slate-950">{contracted ?? "—"}</p></div>
      <div className="px-3"><p className="text-[11px] font-medium text-slate-500 sm:text-xs">Utilizadas</p><p className="mt-1 text-2xl font-bold tabular-nums tracking-tight text-slate-950">{occupied ?? "—"}</p></div>
      <div className="pl-3"><p className="text-[11px] font-medium text-slate-500 sm:text-xs">Disponíveis</p><p className="mt-1 text-2xl font-bold tabular-nums tracking-tight text-emerald-800">{available ?? "—"}</p></div>
    </div>

    <div className="mt-5">
      <div className="mb-2 flex items-center justify-between gap-3 text-xs">
        <span className="font-medium text-slate-600">Ocupação</span>
        <span className={`font-bold tabular-nums ${exceeded ? "text-amber-800" : "text-slate-800"}`}>{percentage === null ? (contracted === 0 && occupied !== null ? "Sem capacidade contratada" : "Indisponível") : `${percentage}%${exceeded ? " · acima da capacidade" : ""}`}</span>
      </div>
      <div className={`h-2.5 overflow-hidden rounded-full ${exceeded ? "bg-amber-100" : "bg-slate-100"}`} role="img" aria-label={percentage === null ? "Taxa de ocupação indisponível" : `Ocupação de ${percentage}%${exceeded ? ", acima da capacidade" : ""}`}>
        <motion.div className={`h-full rounded-full ${exceeded ? "bg-amber-500" : "bg-emerald-600"}`} initial={reduceMotion ? false : { width: 0 }} animate={{ width: `${visualPercentage}%` }} transition={{ duration: reduceMotion ? 0 : 0.62, ease: [0.22, 1, 0.36, 1] }} />
      </div>
    </div>

    {exceeded && capacityStatus !== "ITEM_QUANTITY_MISMATCH" && <div role="status" className="mt-4 flex items-start gap-2.5 rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-950"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /><p><span className="font-semibold">Capacidade excedida.</span> A equipe utiliza mais licenças que o total contratado. Fale com a equipe Ceruti para revisar.</p></div>}
    {capacityStatus === "ITEM_QUANTITY_MISMATCH" && <div role="status" className="mt-4 flex items-start gap-2.5 rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-950"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /><p><span className="font-semibold">Precisamos conferir sua capacidade.</span> Os dados do contrato e da cobrança estão diferentes. Entre em contato com a equipe Ceruti.</p></div>}
  </section>;
}
