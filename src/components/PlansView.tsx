import { useEffect, useState, useSyncExternalStore } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { AlertCircle, ArrowRight, CheckCircle2, CreditCard, ExternalLink, FileText, Layers3, LayoutDashboard, RefreshCw, Sparkles, Users } from "lucide-react";
import { getDashboardBillingSummary, type DashboardBillingSummary } from "../auth/api";
import {
  billingAccessModeLabel,
  billingFinancialStatusLabel,
  billingFrequencyLabel,
  billingPaymentMethodLabel,
  billingPaymentStatusLabel,
  billingPlanLabel,
  billingRenewalLabel,
  billingSeatCount,
  formatBillingInstant,
  formatBillingMoney,
  formatCivilBillingDate,
  knownFact,
  isConfirmedBillingPayment,
} from "../dashboard/billing-presentation";
import { safeInvoiceUrl } from "../dashboard/billing-links";
import { dashboardDataCache } from "../dashboard/cache";
import { dashboardKeys } from "../dashboard/keys";
import { BillingLedger } from "./plans/BillingLedger";
import { LicenseCapacityAlerts, LicenseUsage } from "./plans/LicenseUsage";
import { PlanCapabilities } from "./plans/PlanCapabilities";

type PlansArea = "overview" | "plans" | "payments" | "licenses";

const entryContainer = {
  hidden: { opacity: 1 },
  visible: { opacity: 1, transition: { staggerChildren: 0.065 } },
};
const entryItem = {
  hidden: { opacity: 0, y: 7 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.28, ease: "easeOut" as const } },
};

const planAreas: Array<{ id: PlansArea; label: string; Icon: typeof Layers3 }> = [
  { id: "overview", label: "Visão geral", Icon: LayoutDashboard },
  { id: "plans", label: "Planos", Icon: Sparkles },
  { id: "payments", label: "Pagamentos", Icon: CreditCard },
  { id: "licenses", label: "Licenças", Icon: Users },
];

function selectedPlansArea(): PlansArea {
  const value = new URLSearchParams(window.location.search).get("billing");
  return value === "plans" || value === "payments" || value === "licenses" ? value : "overview";
}

function updatePlansArea(area: PlansArea) {
  const url = new URL(window.location.href);
  if (area === "overview") url.searchParams.delete("billing");
  else url.searchParams.set("billing", area);
  window.history.pushState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

type PlansPageState =
  | { kind: "loading" }
  | { kind: "error"; message?: string }
  | { kind: "unavailable" }
  | { kind: "ready"; summary: DashboardBillingSummary };

interface PlansViewProps {
  accessToken: string;
  organizationId: string;
  onManageTeam?: () => void;
  canPurchaseLicenses?: boolean;
  onAddLicenses?: () => void;
}

interface PlansSummaryContentProps {
  state: PlansPageState;
  onRetry?: () => void;
  area?: PlansArea;
  accessToken?: string;
  organizationId?: string;
  onManageTeam?: () => void;
  canPurchaseLicenses?: boolean;
  onAddLicenses?: () => void;
}

function billingFailureMessage(error: unknown) {
  const candidate = error as { status?: unknown; name?: unknown } | null;
  if (candidate?.status === 401) return "Sua sessão expirou. Entre novamente para consultar os dados da assinatura.";
  if (candidate?.status === 403) return "Você não tem acesso aos dados financeiros desta organização.";
  if (candidate?.status === 404) return "Não encontramos esta organização ou sua assinatura.";
  if (candidate?.status === 409) return "A organização selecionada mudou. Atualize os dados antes de continuar.";
  if (candidate?.name === "AbortError") return "A consulta demorou mais que o esperado. Tente novamente.";
  if (typeof candidate?.status === "number" && candidate.status >= 500) return "O serviço financeiro está indisponível no momento. Tente novamente mais tarde.";
  return "Não foi possível consultar os dados financeiros. Verifique sua conexão e tente novamente.";
}

function PlansLoading() {
  return <div className="w-full space-y-6" aria-busy="true" aria-label="Carregando assinatura">
    <div className="h-8 w-52 animate-pulse rounded-lg bg-slate-200" />
    <div className="grid gap-4 lg:grid-cols-[1.3fr_0.7fr]"><div className="h-64 animate-pulse rounded-2xl bg-slate-200" /><div className="h-64 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200" /></div>
    <div className="h-44 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200" />
    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">{[0, 1, 2, 3, 4].map((item) => <div key={item} className="h-20 animate-pulse rounded-xl bg-white ring-1 ring-slate-200" />)}</div>
    <span className="sr-only">Carregando</span>
  </div>;
}

function BillingRow({ label, children }: { label: string; children: ReactNode }) {
  return <div className="flex min-w-0 items-center justify-between gap-4 py-3"><dt className="text-sm text-slate-500">{label}</dt><dd className="min-w-0 break-words text-right text-sm font-semibold text-slate-900">{children}</dd></div>;
}

function AnimatedFact({ value, className = "" }: { value: string; className?: string }) {
  const reduceMotion = useReducedMotion();
  return <AnimatePresence mode="wait" initial={false}><motion.span key={value} initial={reduceMotion ? false : { opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} exit={reduceMotion ? undefined : { opacity: 0, y: -2 }} transition={{ duration: reduceMotion ? 0 : 0.18, ease: "easeOut" }} className={`inline-block ${className}`}>{value}</motion.span></AnimatePresence>;
}

function CurrentPlanHero({ summary }: { summary: DashboardBillingSummary }) {
  const hasContract = Boolean(summary.contract.id);
  const plan = summary.contract.plan;
  const monthlyEquivalent = formatBillingMoney(knownFact(summary.pricing.monthlyEquivalentAmount), summary.pricing.currency);
  const periodStart = formatCivilBillingDate(knownFact(summary.contract.periodStartsOn))
    ?? formatBillingInstant(knownFact(summary.contract.periodStartsAt));
  const periodEnd = formatBillingInstant(knownFact(summary.contract.periodEndsAt));
  const renewalKnown = summary.contract.renewalStatus === "KNOWN" && summary.contract.renewalMode !== "UNKNOWN";
  const frequency = billingFrequencyLabel(summary.frequency);

  return <section aria-labelledby="current-plan-title" className="relative isolate flex min-h-56 min-w-0 flex-col overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-950 via-emerald-900 to-slate-900 p-5 text-white shadow-sm sm:p-6">
    <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-emerald-400/10 blur-3xl" />
    <div className="relative flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0"><div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-emerald-200"><Sparkles className="h-4 w-4" aria-hidden="true" />Assinatura</div>
        <h2 id="current-plan-title" className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">{hasContract && plan ? `Plano ${billingPlanLabel(plan)}` : hasContract ? "Plano contratado" : "Nenhuma assinatura vigente"}</h2>
        {frequency && <p className="mt-1 text-sm text-emerald-100/80">Cobrança {frequency.toLowerCase()}</p>}
        {!hasContract && <p className="mt-2 max-w-lg text-sm leading-6 text-slate-200">Os dados de assinatura não estão disponíveis para esta organização.</p>}
      </div>
      {hasContract && <div className="flex flex-wrap gap-2 sm:justify-end"><span className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white ring-1 ring-white/15">{billingFinancialStatusLabel(summary.contract.financialStatus ?? summary.financialStatus)}</span><span className="rounded-full bg-emerald-300/15 px-3 py-1.5 text-xs font-semibold text-emerald-100 ring-1 ring-emerald-200/20">{billingAccessModeLabel(summary.contract.dashboardAccessMode ?? summary.dashboardAccessMode)}</span></div>}
    </div>
    {hasContract && <div className="relative mt-auto grid gap-4 border-t border-white/15 pt-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
      <div><p className="text-sm font-medium text-emerald-100/70">Equivalente mensal contratado</p><p className="mt-1 text-3xl font-bold tabular-nums tracking-tight text-white"><AnimatedFact value={monthlyEquivalent ?? "Não informado"} /></p><p className="mt-1 text-sm text-emerald-100/70">{summary.pricing.billingBasis === "PER_COLLABORATOR_MONTHLY_EQUIVALENT" ? "Valor total mensal equivalente do contrato" : "Valor informado no contrato"}</p></div>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm sm:justify-end"><div><p className="text-xs text-emerald-100/70">Acesso desde</p><p className="mt-1 font-semibold tabular-nums">{periodStart ?? "Não informado"}</p></div><ArrowRight className="mt-5 hidden h-4 w-4 text-emerald-100/60 sm:block" aria-hidden="true" /><div><p className="text-xs text-emerald-100/70">Acesso até</p><p className="mt-1 font-semibold tabular-nums">{periodEnd ?? "Não informado"}</p></div></div>
    </div>}
    {hasContract && renewalKnown && <p className="relative mt-3 border-t border-white/10 pt-3 text-xs text-emerald-100/80">{billingRenewalLabel(summary.contract.renewalMode)}</p>}
  </section>;
}

function BillingOverview({ summary }: { summary: DashboardBillingSummary }) {
  const currency = summary.pricing.currency;
  const cycleTotal = formatBillingMoney(knownFact(summary.pricing.cycleTotalAmount), currency);
  const monthlyEquivalent = formatBillingMoney(knownFact(summary.pricing.monthlyEquivalentAmount), currency);
  const nextCharge = knownFact(summary.payment.nextCharge);
  const nextChargeAmount = formatBillingMoney(nextCharge?.amount, currency);
  const nextChargeDate = formatCivilBillingDate(nextCharge?.dueOn);
  const latestPayment = "value" in summary.payment.latestPayment ? null : summary.payment.latestPayment;
  const confirmed = latestPayment ? isConfirmedBillingPayment(latestPayment.status) : isConfirmedBillingPayment(knownFact(summary.payment.paymentStatus));
  const latestAmount = confirmed ? formatBillingMoney(latestPayment?.amount, currency) : null;
  const paidDate = confirmed
    ? formatCivilBillingDate(latestPayment?.paidOn ?? knownFact(summary.payment.paidOn)) ?? formatBillingInstant(latestPayment?.paidAt ?? knownFact(summary.payment.paidAt))
    : null;
  const paymentMethod = billingPaymentMethodLabel(nextCharge?.status ? summary.payment.paymentMethod : latestPayment?.paymentMethod ?? summary.payment.paymentMethod);
  const invoice = safeInvoiceUrl(nextCharge?.invoiceUrl ?? latestPayment?.invoiceUrl ?? summary.invoiceUrl);

  return <section aria-labelledby="billing-overview-title" className="min-w-0 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200/70">
    <div className="flex flex-wrap items-start justify-between gap-4"><div><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700"><CreditCard className="h-5 w-5" aria-hidden="true" /></span><h2 id="billing-overview-title" className="text-lg font-bold tracking-tight text-slate-950">Resumo financeiro</h2></div><p className="mt-2 pl-[3.25rem] text-sm text-slate-500">Valores e pagamentos registrados no contrato.</p></div>{invoice && <a href={invoice} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-emerald-800 transition-colors hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"><FileText className="h-4 w-4" aria-hidden="true" />Ver fatura<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /></a>}</div>
    <div className="mt-6 grid gap-6 border-b border-slate-100 pb-6 sm:grid-cols-2">
      <div><p className="text-sm text-slate-500">Total do ciclo</p><p className="mt-1 text-2xl font-bold tabular-nums tracking-tight text-slate-950"><AnimatedFact value={cycleTotal ?? "Não informado"} /></p><p className="mt-1 text-sm text-slate-500">Valor efetivo do período contratado</p></div>
      <div><p className="text-sm text-slate-500">Equivalente mensal</p><p className="mt-1 text-2xl font-bold tabular-nums tracking-tight text-slate-950"><AnimatedFact value={monthlyEquivalent ?? "Não informado"} /></p><p className="mt-1 text-sm text-slate-500">Referência mensal do contrato</p></div>
    </div>
    <dl className="divide-y divide-slate-100 sm:grid sm:grid-cols-2 sm:gap-x-8 sm:divide-y-0">
      <BillingRow label="Forma de pagamento">{paymentMethod ?? "Não informada"}</BillingRow>
      <BillingRow label="Último pagamento">{confirmed ? <span>{latestAmount ?? billingPaymentStatusLabel(latestPayment?.status ?? knownFact(summary.payment.paymentStatus)) ?? "Confirmado"}{paidDate ? <span className="ml-1.5 font-normal text-slate-500">· {paidDate}</span> : null}</span> : "Sem confirmação registrada"}</BillingRow>
      <BillingRow label="Próxima cobrança">{nextCharge ? nextChargeAmount ?? billingPaymentStatusLabel(nextCharge.status) ?? "Valor não informado" : summary.payment.nextCharge.state === "NOT_APPLICABLE" ? "Não há cobrança emitida" : "Não informada"}</BillingRow>
      <BillingRow label="Vencimento">{nextCharge ? nextChargeDate ?? "Data não informada" : "—"}</BillingRow>
    </dl>
  </section>;
}

function PlanAreaContent({ state, area, accessToken, organizationId, onRetry, onManageTeam, canPurchaseLicenses = false, onAddLicenses }: PlansSummaryContentProps & { area: PlansArea }) {
  const reduceMotion = useReducedMotion();
  if (state.kind === "loading") return <PlansLoading />;
  if (state.kind === "error") return <section className="flex min-h-48 w-full items-center gap-4 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-rose-200" role="alert"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-700"><AlertCircle className="h-5 w-5" aria-hidden="true" /></span><div><h2 className="text-base font-bold text-slate-900">Não foi possível carregar a assinatura</h2><p className="mt-1 text-sm text-slate-600">{state.message ?? "Verifique sua conexão e tente novamente."}</p><button type="button" onClick={onRetry} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-lg bg-emerald-700 px-3.5 text-sm font-semibold text-white hover:bg-emerald-800"><RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />Tentar novamente</button></div></section>;
  if (state.kind === "unavailable") return <section className="w-full rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200"><h2 className="text-base font-bold text-slate-900">Dados financeiros indisponíveis</h2><p className="mt-1 text-sm text-slate-600">Não foi possível consultar os dados da assinatura.</p></section>;

  const { summary } = state;
  const contracted = billingSeatCount(summary.seats.contracted);
  const occupied = billingSeatCount(summary.seats.occupied);
  const available = billingSeatCount(summary.seats.available);
  const plan = summary.contract.plan;
  const unitAmount = formatBillingMoney(knownFact(summary.pricing.unitMonthlyAmount), summary.pricing.currency);
  const monthlyEquivalent = formatBillingMoney(knownFact(summary.pricing.monthlyEquivalentAmount), summary.pricing.currency);
  const cycleTotal = formatBillingMoney(knownFact(summary.pricing.cycleTotalAmount), summary.pricing.currency);
  const supportHref = "https://api.whatsapp.com/send?phone=5567998190294&text=Ol%C3%A1%2C%20preciso%20de%20ajuda%20com%20meu%20plano%20Ceruti.";

  return <div className="w-full space-y-6">
    <header className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-sm font-semibold uppercase tracking-[0.12em] text-emerald-800">Assinatura da organização</p><h1 className="mt-1 text-[1.75rem] font-bold tracking-tight text-slate-950 sm:text-[2rem]">{area === "overview" ? "Planos e assinatura" : area === "plans" ? "Seu plano" : area === "payments" ? "Pagamentos" : "Licenças"}</h1><p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">{area === "overview" ? "Tudo sobre seu plano, equipe e pagamentos em um só lugar." : area === "plans" ? "Veja os recursos e valores registrados na assinatura atual." : area === "payments" ? "Acompanhe os pagamentos e as cobranças da organização." : "Acompanhe as licenças contratadas e o uso da equipe."}</p></div></header>

    {area === "overview" && <motion.div initial={reduceMotion ? false : "hidden"} animate="visible" variants={entryContainer} className="space-y-6">
      <div className="grid items-stretch gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(20rem,1fr)]">
        <motion.div variants={reduceMotion ? undefined : entryItem}><CurrentPlanHero summary={summary} /></motion.div>
        <motion.div variants={reduceMotion ? undefined : entryItem}><LicenseUsage compact contracted={contracted} occupied={occupied} available={available} capacityStatus={summary.seats.capacityStatus} onManageTeam={onManageTeam} canPurchaseLicenses={canPurchaseLicenses} onAddLicenses={onAddLicenses} showCapacityAlerts={false} /></motion.div>
      </div>
      <motion.div variants={reduceMotion ? undefined : entryItem}><LicenseCapacityAlerts contracted={contracted} occupied={occupied} capacityStatus={summary.seats.capacityStatus} /></motion.div>
      <motion.div variants={reduceMotion ? undefined : entryItem}><BillingOverview summary={summary} /></motion.div>
      <motion.div variants={reduceMotion ? undefined : entryItem}><PlanCapabilities capabilities={summary.contract.capabilities} /></motion.div>
    </motion.div>}

    {area === "plans" && <motion.div initial={reduceMotion ? false : "hidden"} animate="visible" variants={entryContainer} className="space-y-6">
      <section aria-labelledby="plan-current-title" className="relative overflow-hidden rounded-2xl bg-white p-6 shadow-sm ring-1 ring-emerald-200 sm:p-8">
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-1/3 bg-gradient-to-l from-emerald-50/80 to-transparent" />
        <div className="relative flex flex-wrap items-start justify-between gap-4"><div><span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-sm font-bold text-emerald-900"><CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />Seu plano atual</span><h2 id="plan-current-title" className="mt-3 text-3xl font-bold tracking-tight text-slate-950">{plan ? billingPlanLabel(plan) : "Plano não identificado"}</h2><p className="mt-1 text-sm text-slate-600">{billingFrequencyLabel(summary.frequency) ?? "Periodicidade não informada"} · {contracted ?? "—"} licenças</p></div>{summary.contract.financialStatus && <p className="whitespace-nowrap rounded-full bg-slate-100 px-3 py-1.5 text-sm font-semibold text-slate-700">{billingFinancialStatusLabel(summary.contract.financialStatus)}</p>}</div>
        <div className="relative mt-6 grid gap-6 border-t border-slate-100 pt-6 sm:grid-cols-3"><div><p className="text-sm text-slate-500">Mensal equivalente por licença</p><p className="mt-1 text-3xl font-bold tabular-nums text-slate-950">{unitAmount ?? "Não informado"}</p></div><div><p className="text-sm text-slate-500">Equivalente mensal contratado</p><p className="mt-1 text-3xl font-bold tabular-nums text-slate-950">{monthlyEquivalent ?? "Não informado"}</p></div><div><p className="text-sm text-slate-500">Valor total do ciclo</p><p className="mt-1 text-3xl font-bold tabular-nums text-slate-950">{cycleTotal ?? "Não informado"}</p></div></div>
      </section>
      <PlanCapabilities capabilities={summary.contract.capabilities} />
      {canPurchaseLicenses && <div className="flex flex-col gap-4 rounded-2xl bg-emerald-50/70 p-6 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="text-base font-semibold text-slate-900">Precisa ampliar sua equipe?</h2><p className="mt-1 text-sm text-slate-600">Consulte as condições para adicionar licenças à organização.</p></div><button type="button" onClick={onAddLicenses} disabled={!onAddLicenses} title={!onAddLicenses ? "A ampliação de licenças ainda não está habilitada neste ambiente." : undefined} className="inline-flex min-h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-lg bg-emerald-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-55">Adicionar licenças</button></div>}
      <section className="flex flex-col gap-4 rounded-2xl bg-slate-100/80 p-6 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><h2 className="text-base font-semibold text-slate-900">Precisa alterar seu plano?</h2><p className="mt-1 text-sm text-slate-600">Nossa equipe pode ajudar.</p></div><a href={supportHref} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 self-start rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white transition-transform hover:-translate-y-px hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2">Falar com a equipe<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /></a></section>
    </motion.div>}

    {area === "payments" && <BillingLedger key={organizationId} accessToken={accessToken ?? ""} organizationId={organizationId ?? ""} />}

    {area === "licenses" && <motion.div initial={reduceMotion ? false : "hidden"} animate="visible" variants={entryContainer} className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(20rem,0.8fr)]">
      <motion.div variants={reduceMotion ? undefined : entryItem}><LicenseUsage contracted={contracted} occupied={occupied} available={available} capacityStatus={summary.seats.capacityStatus} onManageTeam={onManageTeam} canPurchaseLicenses={canPurchaseLicenses} onAddLicenses={onAddLicenses} /></motion.div>
      <motion.aside variants={reduceMotion ? undefined : entryItem} className="flex flex-col justify-between gap-6 rounded-2xl bg-slate-100/80 p-6"><div><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-emerald-800"><Users className="h-5 w-5" aria-hidden="true" /></span><h2 className="mt-4 text-base font-bold text-slate-950">Sua equipe, em contexto</h2><p className="mt-2 text-sm leading-6 text-slate-600">As licenças refletem a capacidade do contrato e os acessos vinculados à organização.</p></div>{onManageTeam && <button type="button" onClick={onManageTeam} className="inline-flex min-h-11 items-center justify-center gap-2 self-start whitespace-nowrap rounded-lg bg-white px-4 text-sm font-semibold text-slate-800 shadow-sm ring-1 ring-slate-200 transition-colors hover:bg-emerald-50 hover:text-emerald-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">Abrir equipe<ArrowRight className="h-4 w-4" aria-hidden="true" /></button>}<p className="border-t border-slate-200 pt-4 text-sm leading-6 text-slate-500">Para adicionar ou reduzir licenças, fale com a equipe Ceruti. Alterações dependem de confirmação contratual.</p></motion.aside>
    </motion.div>}
  </div>;
}

export function PlansSummaryContent({ state, onRetry, area = "overview", accessToken = "", organizationId = "", onManageTeam, canPurchaseLicenses, onAddLicenses }: PlansSummaryContentProps) {
  return <PlanAreaContent state={state} area={area} accessToken={accessToken} organizationId={organizationId} onRetry={onRetry} onManageTeam={onManageTeam} canPurchaseLicenses={canPurchaseLicenses} onAddLicenses={onAddLicenses} />;
}

export function PlansView({ accessToken, organizationId, onManageTeam, canPurchaseLicenses, onAddLicenses }: PlansViewProps) {
  const reduceMotion = useReducedMotion();
  const [retry, setRetry] = useState(0);
  const [area, setArea] = useState<PlansArea>(selectedPlansArea);
  const summaryKey = dashboardKeys.billingSummary(organizationId);
  const snapshot = useSyncExternalStore(
    dashboardDataCache.subscribe,
    () => dashboardDataCache.getSnapshot<DashboardBillingSummary>(summaryKey),
    () => dashboardDataCache.getSnapshot<DashboardBillingSummary>(summaryKey),
  );

  useEffect(() => {
    const onPopState = () => setArea(selectedPlansArea());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  useEffect(() => dashboardDataCache.watch(["dashboard", organizationId, "billing"]), [organizationId]);
  useEffect(() => {
    if (!accessToken || !organizationId) return;
    void dashboardDataCache.fetch(summaryKey, () => getDashboardBillingSummary(accessToken, organizationId), retry > 0).catch(() => undefined);
  }, [accessToken, organizationId, summaryKey.join(":"), retry]);

  const state: PlansPageState = snapshot.data
    ? { kind: "ready", summary: snapshot.data }
    : snapshot.error ? { kind: "error", message: billingFailureMessage(snapshot.error) } : { kind: "loading" };
  const chooseArea = (next: PlansArea) => {
    setArea(next);
    updatePlansArea(next);
  };
  const moveTab = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    const nextIndex = event.key === "ArrowRight" ? (currentIndex + 1) % planAreas.length
      : event.key === "ArrowLeft" ? (currentIndex - 1 + planAreas.length) % planAreas.length
        : event.key === "Home" ? 0 : event.key === "End" ? planAreas.length - 1 : -1;
    if (nextIndex >= 0) {
      event.preventDefault();
      const next = planAreas[nextIndex];
      if (next) {
        chooseArea(next.id);
        document.getElementById(`billing-area-${next.id}`)?.focus();
      }
    }
  };

  return <div className="mx-auto w-full max-w-[1440px] space-y-6">
    <nav aria-label="Seções de planos e assinatura" role="tablist" className="flex max-w-full gap-1 overflow-x-auto rounded-xl bg-slate-100/80 p-1 ring-1 ring-slate-200/70">
      {planAreas.map(({ id, label, Icon }, index) => <button key={id} id={`billing-area-${id}`} type="button" role="tab" aria-controls="billing-area-panel" aria-selected={area === id} tabIndex={area === id ? 0 : -1} onKeyDown={(event) => moveTab(event, index)} onClick={() => chooseArea(id)} className={`relative inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1 sm:px-4 ${area === id ? "text-slate-950" : "text-slate-500 hover:text-slate-800"}`}>
        {area === id && <motion.span layoutId="billing-active-tab" transition={{ duration: reduceMotion ? 0 : 0.22, ease: "easeOut" }} className="absolute inset-0 rounded-lg bg-white shadow-sm ring-1 ring-slate-200/70" aria-hidden="true" />}
        <Icon className="relative h-4 w-4" aria-hidden="true" /><span className="relative">{label}</span>
      </button>)}
    </nav>
    <div id="billing-area-panel" role="tabpanel" aria-labelledby={`billing-area-${area}`} className="min-w-0">
      <AnimatePresence mode="wait" initial={false}><motion.div key={area} initial={reduceMotion ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={reduceMotion ? undefined : { opacity: 0, y: -3 }} transition={{ duration: reduceMotion ? 0 : 0.2, ease: "easeOut" }}><PlansSummaryContent state={state} area={area} accessToken={accessToken} organizationId={organizationId} onRetry={() => setRetry((value) => value + 1)} onManageTeam={onManageTeam} canPurchaseLicenses={canPurchaseLicenses} onAddLicenses={onAddLicenses} /></motion.div></AnimatePresence>
    </div>
  </div>;
}
