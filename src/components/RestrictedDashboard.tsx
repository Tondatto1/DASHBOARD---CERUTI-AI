import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, CreditCard, LayoutDashboard, LockKeyhole, LogOut, Users, Activity, CalendarDays, BriefcaseBusiness, ShieldAlert, Minus, Plus, X } from "lucide-react";
import type { DashboardRecoveryAttempt, DashboardRecoveryOptions, DashboardRecoveryPaymentMethod, DashboardSession } from "../auth/api";
import { changeDashboardRecoveryPlan, getDashboardRecoveryAttempt, getDashboardRecoveryOptions, renewDashboardRecovery } from "../auth/api";
import { recoveryAttemptMessage } from "../dashboard/recovery-presentation";
import { dashboardDataCache } from "../dashboard/cache";
import { canStartRecoveryAttempt } from "../dashboard/recovery-access";
import { availableRecoveryFrequencies, availableRecoverySeats, findRecoveryPlan, findRecoveryPlanForFrequency, formatRecoveryAmount } from "../dashboard/recovery-plans";
import { billingFrequencyLabel } from "../dashboard/billing-presentation";
import { PlansView } from "./PlansView";
import { DashboardModal } from "./DashboardModal";
import { SecureCardForm } from "./SecureCardForm";
import type { DashboardTab } from "../dashboard/navigation";

type RestrictedDashboardProps = {
  accessToken: string;
  session: DashboardSession;
  onLogout: () => void;
  onRefreshSession: () => Promise<DashboardSession>;
};

type RestrictedDashboardContentProps = {
  accessToken: string;
  session: DashboardSession;
  activeTab: DashboardTab;
  onNavigateToPlans: () => void;
  onRefreshSession: () => Promise<DashboardSession>;
};

type Tab = "visao-geral" | "equipe" | "monitoramento" | "calendario" | "crm" | "planos";
const tabs: Array<{ id: Tab; label: string; Icon: typeof LayoutDashboard }> = [
  { id: "visao-geral", label: "Visão Geral", Icon: LayoutDashboard },
  { id: "equipe", label: "Equipe", Icon: Users },
  { id: "monitoramento", label: "Monitoramento", Icon: Activity },
  { id: "calendario", label: "Calendário", Icon: CalendarDays },
  { id: "crm", label: "CRM", Icon: BriefcaseBusiness },
  { id: "planos", label: "Planos", Icon: CreditCard },
];

function selectedTab(): Tab {
  if (typeof window === "undefined") return "visao-geral";
  return new URLSearchParams(window.location.search).get("tab") === "planos" ? "planos" : "visao-geral";
}

function validUrl(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch { return null; }
}

function intentKey() {
  return `recovery-${crypto.randomUUID()}`;
}

function recoveryAttemptStorageKey(organizationId: string) { return `ceruti_recovery_attempt:${organizationId}`; }

function readStoredAttemptId(organizationId: string) {
  try { return typeof window === "undefined" ? null : window.sessionStorage.getItem(recoveryAttemptStorageKey(organizationId)); }
  catch { return null; }
}

function recoveryIntentStorageKey(organizationId: string) { return `ceruti_recovery_intent:${organizationId}`; }

function readStoredIntent(organizationId: string) {
  try {
    if (typeof window === "undefined") return null;
    const parsed = JSON.parse(window.sessionStorage.getItem(recoveryIntentStorageKey(organizationId)) ?? "null") as { signature?: unknown; key?: unknown } | null;
    return typeof parsed?.signature === "string" && typeof parsed.key === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{7,199}$/u.test(parsed.key)
      ? { signature: parsed.signature, key: parsed.key }
      : null;
  } catch { return null; }
}

function RecoveryPlanSelector({ accessToken, organizationId, organizationName, onRefreshSession }: {
  accessToken: string; organizationId: string; organizationName: string; onRefreshSession: () => Promise<DashboardSession>;
}) {
  const [options, setOptions] = useState<DashboardRecoveryOptions | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<DashboardRecoveryPaymentMethod>("PIX");
  const [purchaseKind, setPurchaseKind] = useState<"renew" | "change">("change");
  const [comparing, setComparing] = useState(false);
  const [modalMode, setModalMode] = useState<"checkout" | "attempt" | null>(null);
  const [planKey, setPlanKey] = useState("");
  const [card, setCard] = useState<Record<string, string>>({});
  const [attempt, setAttempt] = useState<DashboardRecoveryAttempt | null>(null);
  const [knownAttemptId, setKnownAttemptId] = useState(() => readStoredAttemptId(organizationId));
  const intentRef = useRef<{ signature: string; key: string } | null>(readStoredIntent(organizationId));
  const restorationRefreshRef = useRef(0);

  const loadOptions = async () => {
    setLoading(true); setError("");
    try {
      const result = await getDashboardRecoveryOptions(accessToken, organizationId);
      if (result.organizationId !== organizationId) throw new Error("A API retornou opções de outra organização.");
      setOptions(result);
      if (result.paymentMethods.length > 0) setPaymentMethod(result.paymentMethods[0]!);
      else setError("A Billing API não disponibilizou um meio de pagamento para recuperação.");
      setPlanKey((currentKey) => {
        const [frequency, seatText] = currentKey.split(":");
        const seats = Number(seatText);
        const existingChoice = result.plans.find((plan) => plan.frequency === frequency
          && plan.contractedSeats === seats && plan.contractedSeats >= result.currentContract.occupiedSeats);
        const defaultChoice = existingChoice ?? result.plans.find((plan) => plan.contractedSeats >= result.currentContract.occupiedSeats);
        return defaultChoice ? `${defaultChoice.frequency}:${defaultChoice.contractedSeats}` : "";
      });
    } catch (requestError) {
      const code = (requestError as { code?: string }).code;
      setOptions(null);
      setError(code === "RECOVERY_PAYMENT_REVIEW_REQUIRED"
        ? "Há cobrança ou autorização anterior que precisa ser reconciliada antes de iniciar outra tentativa."
        : "Não foi possível carregar as opções de recuperação desta organização.");
    } finally { setLoading(false); }
  };

  useEffect(() => { void loadOptions(); }, [accessToken, organizationId]);

  useEffect(() => {
    if (!knownAttemptId || attempt?.id === knownAttemptId) return;
    let cancelled = false;
    let retryTimer: number | undefined;
    const loadStoredAttempt = async () => {
      try {
        const stored = await getDashboardRecoveryAttempt(accessToken, organizationId, knownAttemptId);
        if (cancelled) return;
        setAttempt(stored);
        setError("");
      } catch (requestError) {
        if (cancelled) return;
        if ((requestError as { code?: string }).code === "RECOVERY_ATTEMPT_NOT_FOUND") {
          try { window.sessionStorage.removeItem(recoveryAttemptStorageKey(organizationId)); } catch { /* Storage may be unavailable. */ }
          setKnownAttemptId(null);
          return;
        }
        setError("Não foi possível confirmar a tentativa anterior. Outra cobrança ficará bloqueada até a consulta ser concluída.");
        retryTimer = window.setTimeout(() => { void loadStoredAttempt(); }, 3500);
      }
    };
    void loadStoredAttempt();
    return () => { cancelled = true; if (retryTimer !== undefined) window.clearTimeout(retryTimer); };
  }, [accessToken, attempt?.id, knownAttemptId, organizationId]);

  useEffect(() => {
    if (!attempt) return undefined;
    let stopped = false;
    const poll = async () => {
      try {
        const latest = await getDashboardRecoveryAttempt(accessToken, organizationId, attempt.id);
        if (stopped) return;
        setAttempt(latest);
        if (latest.accessRestored && latest.status === "ACCESS_RESTORED" && latest.projectionStatus === "COMPLETED"
          && Date.now() - restorationRefreshRef.current > 4000) {
          restorationRefreshRef.current = Date.now();
          dashboardDataCache.invalidate(["dashboard", organizationId]);
          const session = await onRefreshSession();
          if (session.organization.id === organizationId && session.organization.operationalAccess === true
            && session.organization.dashboardAccessMode === "FULL") return;
        }
      } catch { /* Preserve the last persisted attempt state and retry on the next interval. */ }
    };
    void poll();
    const timer = window.setInterval(() => { void poll(); }, 3500);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [accessToken, attempt?.id, organizationId, onRefreshSession]);

  const submit = async (kind: "renew" | "change") => {
    if (!options || busy || !canStartRecoveryAttempt({
      paymentMethods: options.paymentMethods,
      paymentGuard: options.paymentGuard.state,
      attemptStatus: attempt?.status ?? (knownAttemptId ? "ATTEMPT_LOOKUP_PENDING" : undefined),
      selectedMethod: paymentMethod,
    })) return;
    if (paymentMethod === "CREDIT_CARD" && ["holderName", "number", "expiryMonth", "expiryYear", "ccv", "name", "email", "cpfCnpj", "postalCode", "addressNumber", "phone"]
      .some((field) => !card[field]?.trim())) {
      setError("Preencha os dados obrigatórios do cartão e do titular para continuar.");
      return;
    }
    const plan = options.plans.find((item) => `${item.frequency}:${item.contractedSeats}` === planKey);
    if (kind === "change" && !plan) return;
    // The API deliberately excludes raw card fields from its durable request hash; keep this key bound to the business intent.
    const signature = JSON.stringify({ kind, planKey: kind === "renew" ? "current" : planKey, paymentMethod });
    if (attempt?.status === "PAYMENT_FAILED") {
      intentRef.current = null;
      try { window.sessionStorage.removeItem(recoveryIntentStorageKey(organizationId)); } catch { /* Continue with a fresh in-memory intent. */ }
      try { window.sessionStorage.removeItem(recoveryAttemptStorageKey(organizationId)); } catch { /* Continue with the new attempt in memory. */ }
      setAttempt(null);
      setKnownAttemptId(null);
    }
    if (!intentRef.current || intentRef.current.signature !== signature) {
      intentRef.current = { signature, key: intentKey() };
      try { window.sessionStorage.setItem(recoveryIntentStorageKey(organizationId), JSON.stringify(intentRef.current)); } catch { /* The current page still retains the same retry key in memory. */ }
    }
    const key = intentRef.current.key;
    setBusy(true); setError("");
    const cardBody = paymentMethod === "CREDIT_CARD" ? {
      creditCard: { holderName: card.holderName ?? "", number: card.number ?? "", expiryMonth: card.expiryMonth ?? "", expiryYear: card.expiryYear ?? "", ccv: card.ccv ?? "" },
      creditCardHolderInfo: { name: card.name ?? "", email: card.email ?? "", cpfCnpj: card.cpfCnpj ?? "", postalCode: card.postalCode ?? "", addressNumber: card.addressNumber ?? "", phone: card.phone ?? "" },
    } : {};
    try {
      const created = kind === "renew"
        ? await renewDashboardRecovery(accessToken, organizationId, key, { paymentMethod, ...cardBody })
        : await changeDashboardRecoveryPlan(accessToken, organizationId, key, { paymentMethod, frequency: plan!.frequency, contractedSeats: plan!.contractedSeats, ...cardBody });
      setAttempt(created);
      setKnownAttemptId(created.id);
      setModalMode("attempt");
      try { window.sessionStorage.setItem(recoveryAttemptStorageKey(organizationId), created.id); } catch { /* The current page still tracks the attempt in memory. */ }
      setCard({});
    } catch (requestError) {
      const apiError = requestError as { code?: string; details?: { occupiedSeats?: number; requestedSeats?: number; attemptId?: string } };
      if (apiError.code === "RECOVERY_CAPACITY_EXCEEDED") {
        setError(`Este plano comporta ${apiError.details?.requestedSeats ?? ""} vagas e a equipe ocupa ${apiError.details?.occupiedSeats ?? "mais"}. Nenhum vendedor foi removido. Atualize as opções e escolha uma capacidade adequada.`);
        void loadOptions();
      } else if (apiError.code === "RECOVERY_ATTEMPT_IN_PROGRESS") {
        setError("Já existe uma tentativa aberta. A situação mais recente foi carregada para acompanhamento.");
        const existingId = apiError.details?.attemptId;
        if (typeof existingId === "string") {
          setKnownAttemptId(existingId);
          try { window.sessionStorage.setItem(recoveryAttemptStorageKey(organizationId), existingId); } catch { /* Keep the attempt in memory if storage is unavailable. */ }
          void getDashboardRecoveryAttempt(accessToken, organizationId, existingId).then(setAttempt).catch(() => undefined);
        }
      } else if (apiError.code === "RECOVERY_PAYMENT_REVIEW_REQUIRED") {
        setError("Há cobrança ou autorização anterior que precisa de confirmação antes de iniciar outra.");
      } else setError("Não foi possível iniciar a recuperação. Você pode tentar novamente; a mesma intenção mantém a chave de idempotência.");
    } finally { setBusy(false); }
  };

  if (loading) return <section aria-busy="true" className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Carregando opções de recuperação…</section>;
  if (error && !options) return <section role="alert" className="rounded-2xl border border-rose-200 bg-white p-6"><p className="text-sm text-rose-800">{error}</p><button onClick={() => void loadOptions()} className="mt-4 min-h-11 rounded-lg bg-emerald-700 px-4 font-semibold text-white">Tentar novamente</button></section>;
  if (!options) return <section role="alert" className="rounded-2xl border border-slate-200 bg-white p-6">A recuperação não está disponível para esta organização.</section>;

  const current = options.currentContract;
  const currentPlan = findRecoveryPlan(options.plans, current.frequency, current.contractedSeats);
  const frequencies = availableRecoveryFrequencies(options.plans);
  const [selectedFrequency, selectedSeatText] = planKey.split(":");
  const selectedSeats = Number(selectedSeatText);
  const seats = availableRecoverySeats(options.plans, selectedFrequency ?? "", current.occupiedSeats);
  const selectedPlan = selectedSeats >= current.occupiedSeats
    ? findRecoveryPlan(options.plans, selectedFrequency ?? "", selectedSeats)
    : null;
  const attemptFeedback = attempt ? recoveryAttemptMessage(attempt) : null;
  const currentAttemptStatus = attempt?.status ?? (knownAttemptId ? "ATTEMPT_LOOKUP_PENDING" : undefined);
  const currentCheckoutUrl = validUrl(attempt?.checkout?.invoiceUrl);
  const pix = attempt?.checkout?.pix;
  const pixImage = typeof pix?.qrCodeImage === "string" && (pix.qrCodeImage.startsWith("data:image/") || validUrl(pix.qrCodeImage)) ? pix.qrCodeImage : null;

  const canStart = canStartRecoveryAttempt({ paymentMethods: options.paymentMethods, paymentGuard: options.paymentGuard.state, attemptStatus: currentAttemptStatus, selectedMethod: paymentMethod });
  const currentMonthly = currentPlan ? formatRecoveryAmount(currentPlan.monthlyAmount) : null;
  const currentTotal = currentPlan ? formatRecoveryAmount(currentPlan.totalAmount) : null;
  const reviewPlan = purchaseKind === "renew" ? currentPlan : selectedPlan;
  const startCheckout = (kind: "renew" | "change") => { setPurchaseKind(kind); setModalMode("checkout"); setError(""); };
  const closeModal = () => {
    if (busy) return;
    if (modalMode === "checkout") setCard({});
    setModalMode(null);
  };
  const selectFrequency = (frequency: string) => {
    const nextPlan = findRecoveryPlanForFrequency(options.plans, frequency, selectedSeats, current.occupiedSeats);
    setPlanKey(`${frequency}:${nextPlan?.contractedSeats ?? selectedSeats}`);
  };
  const seatStep = (direction: -1 | 1) => {
    const index = seats.indexOf(selectedSeats);
    const lowerSeats = seats.filter((seat) => seat < selectedSeats);
    const higherSeats = seats.filter((seat) => seat > selectedSeats);
    const next = index >= 0 ? seats[index + direction] : direction < 0 ? lowerSeats[lowerSeats.length - 1] : higherSeats[0];
    if (next !== undefined) setPlanKey(`${selectedFrequency}:${next}`);
  };
  const selectedSeatIndex = seats.indexOf(selectedSeats);
  const hasLowerSeat = selectedSeatIndex > 0 || (selectedSeatIndex < 0 && seats.some((seat) => seat < selectedSeats));
  const hasHigherSeat = (selectedSeatIndex >= 0 && selectedSeatIndex < seats.length - 1)
    || (selectedSeatIndex < 0 && seats.some((seat) => seat > selectedSeats));

  return <div className="space-y-5">
    <section role="status" className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3" aria-labelledby="recovery-expired-title">
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
      <div><h2 id="recovery-expired-title" className="text-sm font-semibold text-slate-900">Sua assinatura está vencida</h2><p className="mt-0.5 text-sm text-slate-700">Os módulos da equipe estão temporariamente bloqueados. Regularize sua assinatura para recuperar o acesso.</p></div>
    </section>

    <section className="grid overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:grid-cols-[minmax(0,1fr)_290px]" aria-labelledby="current-subscription-title">
      <div className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2"><h2 id="current-subscription-title" className="text-lg font-bold tracking-tight text-slate-900">{billingFrequencyLabel(current.frequency) ?? "Assinatura atual"}</h2><span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700">Vencido</span></div>
        <p className="mt-1 text-sm text-slate-600">Assinatura da organização</p>
        <dl className="mt-5 grid grid-cols-2 gap-x-5 gap-y-4 border-t border-slate-100 pt-4 sm:grid-cols-3">
          <div><dt className="text-xs text-slate-500">Periodicidade</dt><dd className="mt-1 text-sm font-semibold text-slate-900">{billingFrequencyLabel(current.frequency) ?? "Indisponível"}</dd></div>
          <div><dt className="text-xs text-slate-500">Vagas contratadas</dt><dd className="mt-1 text-sm font-semibold text-slate-900">{current.contractedSeats}</dd></div>
          <div><dt className="text-xs text-slate-500">Vagas ocupadas</dt><dd className="mt-1 text-sm font-semibold text-slate-900">{current.occupiedSeats}</dd></div>
        </dl>
      </div>
      <aside className="flex flex-col justify-center border-t border-slate-100 bg-slate-50/70 p-5 sm:p-6 lg:border-l lg:border-t-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total para renovar</p>
        <p className="mt-1 text-3xl font-bold tracking-tight text-slate-950">{currentTotal ?? "Indisponível"}</p>
        <p className="mt-1 text-sm text-slate-500">por ciclo{currentMonthly ? ` · ${currentMonthly} equivalente mensal` : ""}</p>
        <button type="button" disabled={busy || !options.actions.includes("RENEW_CURRENT") || !canStart} onClick={() => startCheckout("renew")}
          className="mt-5 min-h-11 rounded-xl bg-[#00a83e] px-4 text-sm font-semibold text-white hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">Renovar assinatura</button>
      </aside>
    </section>

    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="change-plan-title">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div><h2 id="change-plan-title" className="text-base font-bold text-slate-900">Deseja mudar seu plano?</h2><p className="mt-1 text-sm text-slate-600">Compare periodicidades e ajuste a quantidade de vagas.</p></div>
        <button type="button" aria-expanded={comparing} aria-controls="recovery-plan-comparison" onClick={() => setComparing((value) => !value)} className="min-h-10 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">{comparing ? "Ocultar comparação" : "Comparar planos"}</button>
      </div>

      {comparing && <div id="recovery-plan-comparison" className="mt-5 border-t border-slate-100 pt-5">
        <div className="grid gap-3 md:grid-cols-3">
          {(["monthly", "semiannual", "annual"] as const).map((frequency) => {
            const allowed = frequencies.includes(frequency) && options.plans.some((item) => item.frequency === frequency && item.contractedSeats >= current.occupiedSeats);
            const plan = findRecoveryPlan(options.plans, frequency, selectedSeats);
            const selected = selectedFrequency === frequency;
            const cycle = frequency === "monthly" ? "Cobrança mensal" : frequency === "semiannual" ? "Cobrança a cada 6 meses" : "Cobrança anual";
            return <button type="button" key={frequency} disabled={!allowed} onClick={() => selectFrequency(frequency)} aria-pressed={selected}
              className={`min-h-32 rounded-xl border p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:cursor-not-allowed disabled:opacity-60 ${selected ? "border-emerald-600 bg-emerald-50/60 ring-1 ring-emerald-200" : "border-slate-200 bg-white hover:border-slate-300"}`}>
              <span className="flex items-center justify-between text-sm font-semibold text-slate-900">{billingFrequencyLabel(frequency)}{selected && <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />}</span>
              {plan ? <><span className="mt-3 block text-2xl font-bold tracking-tight text-slate-950">{formatRecoveryAmount(plan.monthlyAmount) ?? "Indisponível"}<span className="ml-1 text-xs font-medium text-slate-500">/ mês equivalente</span></span><span className="mt-1 block text-sm font-semibold text-slate-800">{formatRecoveryAmount(plan.totalAmount) ?? "Indisponível"} total por ciclo</span><span className="mt-0.5 block text-xs text-slate-500">{cycle} · {selectedSeats} vagas</span></> : <span className="mt-3 block text-sm text-slate-600">{allowed ? `Sem combinação para ${selectedSeats} vagas` : "Indisponível para a equipe"}</span>}
            </button>;
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-slate-50 px-4 py-3">
          <div><p className="text-sm font-semibold text-slate-900">Quantidade de vagas</p><p className="text-xs text-slate-500">Mínimo de {current.occupiedSeats}, conforme ocupação atual.</p></div>
          <div className="flex items-center gap-3"><button type="button" aria-label="Diminuir vagas" disabled={!seats.length || !hasLowerSeat} onClick={() => seatStep(-1)} className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 disabled:opacity-40"><Minus className="h-4 w-4" aria-hidden="true" /></button><span aria-live="polite" className="min-w-16 text-center text-sm font-semibold text-slate-900">{Number.isSafeInteger(selectedSeats) ? selectedSeats : "—"} vagas</span><button type="button" aria-label="Aumentar vagas" disabled={!seats.length || !hasHigherSeat} onClick={() => seatStep(1)} className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 disabled:opacity-40"><Plus className="h-4 w-4" aria-hidden="true" /></button></div>
        </div>
        {!selectedPlan && <p role="alert" className="mt-3 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-sm text-amber-900">Esta periodicidade não oferece uma combinação de {Number.isSafeInteger(selectedSeats) ? selectedSeats : ""} vagas no catálogo. Ajuste a quantidade para revisar a alteração.</p>}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-slate-500">A seleção não inicia uma cobrança. O total do ciclo é confirmado no próximo passo.</p><button type="button" disabled={!selectedPlan || !options.actions.includes("CHANGE_PLAN") || !canStart} onClick={() => startCheckout("change")} className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50">Revisar alteração</button></div>
      </div>}
    </section>

    {options.paymentGuard.state === "REVIEW_REQUIRED" && <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Há uma cobrança ou autorização que precisa de análise antes de iniciar outra.</p>}
    {options.paymentMethods.length === 0 && <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Nenhum meio de pagamento está disponível para este contrato.</p>}
    {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</p>}
    {attemptFeedback && <section aria-live="polite" className={`flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${attemptFeedback.kind === "error" ? "border-rose-200 bg-rose-50/70" : attemptFeedback.kind === "attention" ? "border-amber-200 bg-amber-50/70" : "border-slate-200 bg-white"}`}>
      <div><h2 className="text-sm font-semibold text-slate-900">{attemptFeedback.title}</h2><p className="mt-1 text-sm text-slate-600">{attemptFeedback.message}</p></div>
      <button type="button" onClick={() => setModalMode("attempt")} className="min-h-10 shrink-0 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">Acompanhar pagamento</button>
    </section>}
    {!attempt && knownAttemptId && <section role="status" className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm text-slate-700">Consultando a tentativa anterior; novas cobranças ficam bloqueadas até a confirmação.</p><button type="button" disabled className="min-h-10 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-400">Consultando pagamento…</button></section>}

    {modalMode === "checkout" && <DashboardModal titleId="recovery-checkout-title" onClose={closeModal}>
      <div className="space-y-5">
        <header className="flex items-start justify-between gap-4"><div><h2 id="recovery-checkout-title" className="text-xl font-bold tracking-tight text-slate-950">{purchaseKind === "renew" ? "Renovar assinatura" : "Revisar alteração"}</h2><p className="mt-1 text-sm text-slate-600">Confira os dados antes de confirmar a cobrança.</p></div><button type="button" aria-label="Fechar checkout" disabled={busy} onClick={closeModal} className="-mr-2 -mt-2 flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-40"><X className="h-5 w-5" aria-hidden="true" /></button></header>
        <section className="rounded-xl border border-slate-200 p-4" aria-label="Resumo do pedido">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Organização</p><p className="mt-1 text-sm font-semibold text-slate-900">{organizationName}</p>
          <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2"><div><p className="text-xs text-slate-500">Assinatura</p><p className="mt-1 text-sm font-semibold text-slate-900">{purchaseKind === "renew" ? "Renovação da assinatura atual" : "Nova periodicidade e capacidade"}</p></div><div><p className="text-xs text-slate-500">Periodicidade</p><p className="mt-1 text-sm font-semibold text-slate-900">{billingFrequencyLabel(purchaseKind === "renew" ? current.frequency : selectedPlan?.frequency) ?? "Indisponível"}</p></div><div><p className="text-xs text-slate-500">Vagas</p><p className="mt-1 text-sm font-semibold text-slate-900">{purchaseKind === "renew" ? current.contractedSeats : selectedPlan?.contractedSeats ?? "—"} contratadas · {current.occupiedSeats} ocupadas</p></div><div><p className="text-xs text-slate-500">Equivalente mensal</p><p className="mt-1 text-sm font-semibold text-slate-700">{reviewPlan ? formatRecoveryAmount(reviewPlan.monthlyAmount) ?? "Indisponível" : "Indisponível no catálogo"}</p></div></div>
          <div className="mt-4 border-t border-slate-100 pt-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total cobrado por ciclo</p><p className="mt-1 text-3xl font-bold tracking-tight text-slate-950">{reviewPlan ? formatRecoveryAmount(reviewPlan.totalAmount) ?? "Indisponível" : "Indisponível no catálogo"}</p><p className="mt-1 text-xs text-slate-500">O valor mensal equivalente não é o total desta cobrança.</p></div>
        </section>
        {!reviewPlan && <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{purchaseKind === "change" ? "Esta combinação não está disponível no catálogo. Volte à comparação e escolha uma opção disponível." : "O preço da assinatura atual não está disponível no catálogo. Atualize as opções antes de iniciar a renovação."}</p>}
        <label className="grid gap-2 text-sm font-semibold text-slate-800">Meio de pagamento<select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as DashboardRecoveryPaymentMethod)} className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">{options.paymentMethods.map((method) => <option key={method} value={method}>{method === "PIX" ? "PIX" : "Cartão de crédito"}</option>)}</select></label>
        {paymentMethod === "CREDIT_CARD" && <SecureCardForm value={card} onChange={(name, value) => setCard((currentCard) => ({ ...currentCard, [name]: value }))} />}
        <p className="rounded-lg bg-slate-50 px-3 py-2.5 text-sm text-slate-600">A cobrança só será criada quando você confirmar. Abrir este resumo não inicia o pagamento.</p>
        {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
        {options.paymentGuard.state === "REVIEW_REQUIRED" && <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Há uma cobrança ou autorização que precisa de análise antes de iniciar outra.</p>}
        <footer className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end"><button type="button" disabled={busy} onClick={closeModal} className="min-h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 disabled:opacity-50">Cancelar</button><button type="button" disabled={busy || !canStart || !reviewPlan || (purchaseKind === "change" && !selectedPlan) || (purchaseKind === "renew" && !options.actions.includes("RENEW_CURRENT"))} onClick={() => void submit(purchaseKind)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#00a83e] px-5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50">{busy ? "Processando…" : "Confirmar e pagar"}</button></footer>
      </div>
    </DashboardModal>}

    {modalMode === "attempt" && attempt && attemptFeedback && <DashboardModal titleId="recovery-attempt-title" onClose={closeModal}>
      <div className="space-y-5">
        <header className="flex items-start justify-between gap-4"><div><h2 id="recovery-attempt-title" className="text-xl font-bold tracking-tight text-slate-950">Acompanhar pagamento</h2><p className="mt-1 text-sm text-slate-600">A tentativa continuará visível nesta página se você fechar esta janela.</p></div><button type="button" aria-label="Fechar acompanhamento" onClick={closeModal} className="-mr-2 -mt-2 flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" aria-hidden="true" /></button></header>
        <section aria-live="polite" className={`rounded-xl border p-4 ${attemptFeedback.kind === "error" ? "border-rose-200 bg-rose-50/70" : attemptFeedback.kind === "attention" ? "border-amber-200 bg-amber-50/70" : "border-slate-200 bg-slate-50"}`}><h3 className="text-sm font-semibold text-slate-900">{attemptFeedback.title}</h3><p className="mt-1 text-sm text-slate-700">{attemptFeedback.message}</p></section>
        {pixImage && <div><p className="mb-2 text-sm font-semibold text-slate-800">Pague com PIX</p><img src={pixImage} alt="QR Code PIX da tentativa de recuperação" className="h-48 w-48 rounded-lg border border-slate-200 bg-white object-contain p-2" /></div>}
        {pix?.payload && <label className="grid gap-1 text-xs font-semibold text-slate-700">Código PIX copia e cola<input readOnly value={pix.payload} className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 font-normal" /></label>}
        {currentCheckoutUrl && <a href={currentCheckoutUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-emerald-800 underline">Abrir instruções de pagamento</a>}
        <button type="button" onClick={() => void getDashboardRecoveryAttempt(accessToken, organizationId, attempt.id).then(setAttempt).catch(() => setError("Não foi possível atualizar esta tentativa agora."))} className="min-h-10 rounded-lg px-3 text-sm font-semibold text-slate-700 underline">Atualizar status</button>
      </div>
    </DashboardModal>}
  </div>;
}

export function RestrictedDashboardContent({ accessToken, session, activeTab, onNavigateToPlans, onRefreshSession }: RestrictedDashboardContentProps) {
  const isOwner = session.organization.roles.includes("OWNER");
  const recoveryEligible = session.organization.recoveryAvailable === true
    && (session.organization.dashboardAccessMode === "BILLING_ONLY" || session.organization.dashboardAccessMode === "RECOVERY_ONLY");

  if (isOwner && activeTab === "planos") {
    return <div className="mx-auto w-full max-w-6xl">
      <header className="mb-6"><h1 className="text-2xl font-bold tracking-tight text-slate-950">{recoveryEligible ? "Planos e assinatura" : "Planos"}</h1>{recoveryEligible ? <p className="mt-1 text-sm text-slate-600">Gerencie a assinatura e os acessos da sua organização.</p> : <p className="mt-1 text-xs font-bold uppercase tracking-wide text-emerald-800">Dados financeiros</p>}</header>
      {recoveryEligible
        ? <RecoveryPlanSelector key={session.organization.id} accessToken={accessToken} organizationId={session.organization.id} organizationName={session.organization.name} onRefreshSession={onRefreshSession} />
        : <PlansView accessToken={accessToken} organizationId={session.organization.id} />}
    </div>;
  }

  const heading = isOwner
    ? recoveryEligible ? "Seu plano atual venceu." : "Acesso operacional restrito."
    : "O plano da sua equipe venceu.";
  const message = isOwner
    ? recoveryEligible ? "Regularize o pagamento para liberar esta área do Dashboard." : "Consulte os dados financeiros na aba Planos ou fale com o suporte."
    : "Entre em contato com o gestor responsável para regularizar o acesso.";

  return <section role="status" aria-live="polite" className="relative isolate flex min-h-[min(72vh,720px)] items-center justify-center overflow-hidden rounded-3xl border border-slate-200 bg-white p-5 sm:p-10" aria-labelledby="restricted-dashboard-title">
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 select-none blur-[2px] opacity-50">
      <div className="grid h-full grid-cols-1 gap-4 p-6 sm:grid-cols-2"><div className="rounded-2xl bg-slate-100 p-5"><div className="h-5 w-40 rounded bg-slate-300" /><div className="mt-6 h-28 rounded-xl bg-emerald-100" /></div><div className="rounded-2xl bg-slate-100 p-5"><div className="h-5 w-32 rounded bg-slate-300" /><div className="mt-6 h-28 rounded-xl bg-slate-200" /></div></div>
    </div>
    <div className="relative z-10 w-full max-w-lg rounded-3xl border border-slate-200 bg-white/95 p-7 text-center shadow-xl backdrop-blur-sm sm:p-10">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-800"><LockKeyhole className="h-8 w-8" aria-hidden="true" /></div>
      <h1 id="restricted-dashboard-title" className="mt-6 text-2xl font-bold tracking-tight text-slate-900">{heading}</h1>
      <p className="mt-3 text-base leading-7 text-slate-600">{message}</p>
      {isOwner && <button type="button" onClick={onNavigateToPlans} className="mt-7 min-h-12 rounded-xl bg-[#00a83e] px-7 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2">{recoveryEligible ? "PAGAR PLANO" : "VER PLANOS"}</button>}
    </div>
  </section>;
}

export function RestrictedDashboard({ accessToken, session, onLogout, onRefreshSession }: RestrictedDashboardProps) {
  const isOwner = session.organization.roles.includes("OWNER");
  const [activeTab, setActiveTab] = useState<Tab>(selectedTab);
  const recoveryEligible = session.organization.recoveryAvailable === true
    && (session.organization.dashboardAccessMode === "BILLING_ONLY" || session.organization.dashboardAccessMode === "RECOVERY_ONLY");
  const denied = session.organization.dashboardAccessMode === "DENIED";

  useEffect(() => {
    const update = () => setActiveTab(selectedTab());
    window.addEventListener("popstate", update);
    return () => window.removeEventListener("popstate", update);
  }, []);

  const navigate = (tab: Tab) => {
    setActiveTab(tab);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab === "visao-geral" ? "geral" : tab);
    url.searchParams.delete("deal");
    window.history.pushState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  };

  if (!isOwner) return <main className="flex min-h-full items-center justify-center bg-slate-50 px-4 py-10">
    <section role="status" className="w-full max-w-xl rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-sm sm:p-10">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-800"><LockKeyhole className="h-8 w-8" aria-hidden="true" /></div>
      <h1 className="mt-6 text-2xl font-bold tracking-tight text-slate-900">{denied ? "Acesso indisponível" : "O plano da sua equipe venceu."}</h1>
      <p className="mx-auto mt-3 max-w-md text-base leading-7 text-slate-600">{denied ? "Seu acesso não está disponível para esta organização. Entre em contato com o suporte." : "Entre em contato com o gestor responsável para regularizar o acesso."}</p>
      {session.managerContact === null && <p className="mt-5 text-sm text-slate-500">Procure o gestor responsável pela sua equipe.</p>}
      <button type="button" onClick={onLogout} className="mt-8 min-h-11 rounded-xl border border-slate-300 px-5 font-semibold text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">Sair do sistema</button>
    </section>
  </main>;

  const showPlans = activeTab === "planos" && !denied;
  return <div className="flex h-full min-h-0 bg-slate-50 text-slate-900">
    <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
      <div className="border-b border-slate-100 px-5 py-6"><div className="text-xl font-black tracking-tight text-emerald-800">Ceruti</div><p className="mt-1 truncate text-xs text-slate-500">{session.organization.name}</p></div>
      <nav aria-label="Navegação principal" className="flex-1 space-y-1 p-3">
        <p className="px-3 pb-2 pt-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">Módulos</p>
        {tabs.map(({ id, label, Icon }) => {
          const selected = id === "planos" ? showPlans : activeTab === id && !showPlans;
          const available = id === "planos" ? !denied : false;
          return <button key={id} type="button" onClick={() => navigate(id)} aria-label={available ? label : `${label}. Bloqueado`}
            aria-current={selected ? "page" : undefined} className={`flex min-h-11 w-full items-center justify-between rounded-xl px-3 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${selected ? "bg-[#00a83e] font-bold text-white" : "font-medium text-slate-600 hover:bg-slate-50"}`}>
            <span className="flex items-center gap-3"><Icon className="h-4 w-4" aria-hidden="true" />{label}</span>{!available && <LockKeyhole className="h-3.5 w-3.5" aria-hidden="true" />}
          </button>;
        })}
      </nav>
      <div className="border-t border-slate-100 p-4"><button type="button" onClick={onLogout} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-rose-200 px-3 text-xs font-bold text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600"><LogOut className="h-4 w-4" aria-hidden="true" />Sair do sistema</button></div>
    </aside>
    <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <nav aria-label="Navegação principal" className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-white p-2 md:hidden">
        {tabs.map(({ id, label, Icon }) => <button key={id} type="button" onClick={() => navigate(id)} aria-label={id !== "planos" ? `${label}. Bloqueado` : label} aria-current={id === activeTab ? "page" : undefined} className={`min-h-11 shrink-0 rounded-lg px-3 text-xs font-semibold ${id === activeTab ? "bg-emerald-700 text-white" : "text-slate-600"}`}><Icon className="mx-auto h-4 w-4" aria-hidden="true" />{label}</button>)}
      </nav>
      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
        {showPlans ? <div className="mx-auto w-full max-w-6xl"><header className="mb-6"><h1 className="text-2xl font-bold tracking-tight text-slate-950">{recoveryEligible ? "Planos e assinatura" : "Planos"}</h1>{recoveryEligible ? <p className="mt-1 text-sm text-slate-600">Gerencie a assinatura e os acessos da sua organização.</p> : <p className="mt-1 text-xs font-bold uppercase tracking-wide text-emerald-800">Dados financeiros</p>}</header>
          {recoveryEligible ? <RecoveryPlanSelector key={session.organization.id} accessToken={accessToken} organizationId={session.organization.id} organizationName={session.organization.name} onRefreshSession={onRefreshSession} /> : <PlansView accessToken={accessToken} organizationId={session.organization.id} />}</div>
          : <section className="relative isolate flex min-h-[min(72vh,720px)] items-center justify-center overflow-hidden rounded-3xl border border-slate-200 bg-white p-5 sm:p-10" aria-labelledby="expired-plan-title">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 select-none blur-[2px] opacity-50">
              <div className="grid h-full grid-cols-1 gap-4 p-6 sm:grid-cols-2"><div className="rounded-2xl bg-slate-100 p-5"><div className="h-5 w-40 rounded bg-slate-300" /><div className="mt-6 h-28 rounded-xl bg-emerald-100" /></div><div className="rounded-2xl bg-slate-100 p-5"><div className="h-5 w-32 rounded bg-slate-300" /><div className="mt-6 h-28 rounded-xl bg-slate-200" /></div></div>
            </div>
            <div className="relative z-10 w-full max-w-lg rounded-3xl border border-slate-200 bg-white/95 p-7 text-center shadow-xl backdrop-blur-sm sm:p-10">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-800"><LockKeyhole className="h-8 w-8" aria-hidden="true" /></div>
              <h1 id="expired-plan-title" className="mt-6 text-2xl font-bold tracking-tight text-slate-900">{denied ? "Acesso indisponível" : recoveryEligible ? "Seu plano atual venceu." : "Acesso operacional restrito."}</h1>
              <p className="mt-3 text-base leading-7 text-slate-600">{denied ? "A organização não está autorizada a usar a recuperação financeira." : recoveryEligible ? "Regularize o pagamento para liberar esta área do Dashboard." : "Consulte os dados financeiros na aba Planos ou fale com o suporte."}</p>
              {!denied && <button type="button" onClick={() => navigate("planos")} className="mt-7 min-h-12 rounded-xl bg-[#00a83e] px-7 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2">{recoveryEligible ? "PAGAR PLANO" : "VER PLANOS"}</button>}
              {denied && <ShieldAlert className="mx-auto mt-6 h-6 w-6 text-slate-400" aria-label="Recuperação financeira não autorizada" />}
            </div>
          </section>}
      </div>
    </main>
  </div>;
}

