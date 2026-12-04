import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, Minus, Plus, RefreshCw, ShieldCheck, Users, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { DashboardBillingSummary, DashboardSeatExpansion, DashboardSeatExpansionHolderBody, DashboardSeatExpansionCardBody, DashboardRecoveryPaymentMethod } from '../auth/api';
import { checkoutDashboardSeatExpansion, getDashboardBillingSummary, getDashboardSeatExpansion, quoteDashboardSeatExpansion } from '../auth/api';
import { billingPlanLabel, billingSeatCount, formatBillingInstant, formatBillingMoney, formatCivilBillingDate } from '../dashboard/billing-presentation';
import { dashboardDataCache } from '../dashboard/cache';
import { dashboardKeys } from '../dashboard/keys';
import { createSubmissionGuard, getSeatExpansionIdempotencyKey, invalidateAfterAdditionalLicenseExpansionApplied, isSeatExpansionFeatureEnabled, seatExpansionErrorMessage, stateForSeatExpansion, type AdditionalLicensePurchaseState, type AdditionalLicenseQuote } from '../dashboard/additional-license-purchase';
import { DashboardModal } from './DashboardModal';
import { secureCardPayload, SecureCardForm, type SecureCardFormValues } from './SecureCardForm';

interface AdditionalLicensePurchaseContentProps {
  state: AdditionalLicensePurchaseState;
  summary?: DashboardBillingSummary | null;
  canRequestQuote?: boolean;
  onQuantityChange?(quantity: number): void;
  onRequestQuote?(): void;
  onContinueToConfirmation?(paymentMethod: DashboardRecoveryPaymentMethod): void;
  onConfirm?(paymentMethod: DashboardRecoveryPaymentMethod, card?: DashboardSeatExpansionCardBody, holder?: DashboardSeatExpansionHolderBody): void;
  onRefreshStatus?(): void;
  allowedPaymentMethods?: DashboardRecoveryPaymentMethod[];
  statusError?: string;
  onManageTeam?(): void;
  onClose?(): void;
}

function quoteFromState(state: AdditionalLicensePurchaseState): AdditionalLicenseQuote | null {
  if ('quote' in state) return state.quote;
  if ('expansion' in state) return {
    id: state.expansion.id, organizationId: state.expansion.organizationId, plan: state.expansion.plan,
    currentSeats: state.expansion.currentSeats, additionalSeats: state.expansion.additionalSeats,
    seatsAfterPayment: state.expansion.seatsAfterPayment, unitMonthlyPrice: state.expansion.unitMonthlyPrice,
    remainingDays: state.expansion.remainingDays, periodDays: state.expansion.periodDays,
    additionalAmount: state.expansion.additionalAmount, additionalMonthlyEquivalent: state.expansion.additionalMonthlyEquivalent,
    dueOn: state.expansion.dueOn, quoteValidUntil: state.expansion.quoteValidUntil, status: state.expansion.status,
  };
  if (state.kind === 'communication_error') return state.quote ?? null;
  return null;
}

function stateHeading(state: AdditionalLicensePurchaseState) {
  switch (state.kind) {
    case 'quote_unavailable': return 'Solicite uma cotação para ampliar a equipe';
    case 'quote_loading': return 'Calculando cotação';
    case 'quote_valid': return 'Cotação válida';
    case 'quote_expired': return 'Cotação expirada';
    case 'confirmation': return 'Confirme a contratação';
    case 'checkout_loading': return 'Iniciando pagamento';
    case 'payment_pending': return 'Pagamento pendente';
    case 'payment_unknown': return 'Confirmação do pagamento em andamento';
    case 'payment_failed': return 'Pagamento não aprovado';
    case 'expansion_processing': return 'Expansão em processamento';
    case 'applied': return 'Licenças adicionadas';
    case 'refund_pending': return 'Pagamento em análise de estorno';
    case 'refunded': return 'Pagamento estornado';
    case 'chargeback': return 'Pagamento contestado';
    case 'capacity_review_required': return 'Capacidade em revisão';
    case 'communication_error': return 'Não foi possível atualizar a cotação';
  }
}

function stateMessage(state: AdditionalLicensePurchaseState) {
  switch (state.kind) {
    case 'quote_unavailable': return 'O valor proporcional e a capacidade final serão calculados pela Billing API para o contrato atual.';
    case 'quote_loading': return 'A cotação oficial será fornecida pela Billing API.';
    case 'quote_valid': return `Válida até ${formatBillingInstant(state.quote.quoteValidUntil) ?? 'horário não informado'}. A expansão não altera seu plano nem o vencimento original.`;
    case 'quote_expired': return 'Solicite uma nova cotação antes de confirmar.';
    case 'confirmation': return 'Confira quantidade, valor e forma de pagamento. A expansão não altera o plano nem o vencimento original.';
    case 'checkout_loading': return 'Estamos iniciando o pagamento com segurança.';
    case 'payment_pending': return 'Estamos aguardando a confirmação. As licenças só ficam disponíveis após a aplicação do pagamento.';
    case 'payment_unknown': return 'O resultado da cobrança ainda está sendo reconciliado. Estamos consultando a mesma operação; não pague novamente.';
    case 'payment_failed': return 'O pagamento não foi confirmado. As licenças não foram adicionadas.';
    case 'expansion_processing': return 'A Billing API está aplicando a expansão ao contrato.';
    case 'applied': return 'Suas novas licenças estão disponíveis! Você já pode adicionar novos colaboradores à sua equipe.';
    case 'refund_pending': return 'O pagamento precisa de análise. A capacidade não será reduzida automaticamente.';
    case 'refunded': return 'O pagamento foi estornado. A equipe existente será preservada.';
    case 'chargeback': return 'O pagamento foi contestado. A capacidade precisa de revisão e a equipe existente será preservada.';
    case 'capacity_review_required': return 'A capacidade do contrato precisa de revisão. Nenhum acesso será removido automaticamente.';
    case 'communication_error': return state.message;
  }
}

function statusTone(state: AdditionalLicensePurchaseState) {
  if (state.kind === 'applied') return 'border-emerald-200 bg-emerald-50 text-emerald-950';
  if (state.kind === 'payment_failed' || state.kind === 'communication_error' || state.kind === 'refunded' || state.kind === 'chargeback') return 'border-rose-200 bg-rose-50 text-rose-950';
  if (state.kind === 'quote_expired' || state.kind === 'payment_pending' || state.kind === 'payment_unknown' || state.kind === 'checkout_loading' || state.kind === 'expansion_processing' || state.kind === 'refund_pending' || state.kind === 'capacity_review_required') return 'border-amber-200 bg-amber-50 text-amber-950';
  return 'border-slate-200 bg-slate-50 text-slate-800';
}

function QuoteFact({ label, value, emphasis = false }: { label: string; value: string; emphasis?: boolean }) {
  return <div className="min-w-0 rounded-xl bg-white/80 px-3.5 py-3 ring-1 ring-slate-200/70"><dt className="text-xs font-medium text-slate-500">{label}</dt><dd className={`mt-1 break-words tabular-nums ${emphasis ? 'text-lg font-bold tracking-tight text-slate-950' : 'text-sm font-semibold text-slate-800'}`}>{value}</dd></div>;
}

export function AdditionalLicensePurchaseContent({ state, summary, canRequestQuote = false, onQuantityChange, onRequestQuote, onContinueToConfirmation, onConfirm, onRefreshStatus, allowedPaymentMethods, statusError, onManageTeam, onClose }: AdditionalLicensePurchaseContentProps) {
  const reduceMotion = useReducedMotion();
  const quote = quoteFromState(state);
  const currentCapacity = quote?.currentSeats ?? (summary ? billingSeatCount(summary.seats.contracted) : null);
  const occupiedCapacity = summary ? billingSeatCount(summary.seats.occupied) : null;
  const availableCapacity = summary ? billingSeatCount(summary.seats.available) : null;
  const quantity = quote?.additionalSeats ?? ('quantity' in state ? state.quantity : 1);
  const resultingCapacity = quote
    ? quote.seatsAfterPayment
    : currentCapacity !== null && Number.isSafeInteger(currentCapacity + quantity) ? currentCapacity + quantity : null;
  const currentPlan = quote ? billingPlanLabel(quote.plan) : summary?.contract.plan ? billingPlanLabel(summary.contract.plan) : null;
  const currency = summary?.pricing.currency ?? 'BRL';
  const dueDate = quote?.dueOn
    ? formatCivilBillingDate(quote.dueOn)
    : summary ? formatBillingInstant(summary.contract.periodEndsAt.value) : null;
  const unitAmount = quote ? formatBillingMoney(quote.unitMonthlyPrice, currency) : null;
  const amountDue = quote ? formatBillingMoney(quote.additionalAmount, currency) : null;
  const monthlyIncrease = quote ? formatBillingMoney(quote.additionalMonthlyEquivalent, currency) : null;
  const methods: DashboardRecoveryPaymentMethod[] = quote ? (allowedPaymentMethods ?? ['PIX', 'CREDIT_CARD']) : [];
  const initialMethod: DashboardRecoveryPaymentMethod | '' = state.kind === 'confirmation' ? state.selectedPaymentMethod : methods[0] ?? '';
  const [selectedMethod, setSelectedMethod] = useState(initialMethod);
  const [cardValues, setCardValues] = useState<SecureCardFormValues>({});
  useEffect(() => {
    setSelectedMethod(initialMethod);
  }, [initialMethod]);
  const quoteBusy = state.kind === 'quote_loading';
  const confirmationBusy = state.kind === 'checkout_loading' || state.kind === 'payment_pending' || state.kind === 'payment_unknown' || state.kind === 'expansion_processing';
  const quantityDisabled = Boolean(quote) || quoteBusy || state.kind === 'confirmation' || confirmationBusy || state.kind === 'applied';
  const canDecrement = quantity > 1 && !quantityDisabled;
  const canIncrement = Number.isSafeInteger(quantity + 1) && !quantityDisabled;
  const quantitySummary = `${quantity} ${quantity === 1 ? 'licença adicional' : 'licenças adicionais'}`;
  const projectedSummary = resultingCapacity === null ? 'capacidade final não informada' : `capacidade final de ${resultingCapacity}`;
  const expansion = 'expansion' in state ? state.expansion : null;
  const secureCard = secureCardPayload(cardValues);

  return <div className="flex h-full min-h-0 flex-col bg-slate-50/70">
    <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 bg-white px-4 py-4 sm:px-6 sm:py-5">
      <div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-800">Capacidade da equipe</p><h2 id="additional-license-title" className="mt-1 text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">Adicionar licenças</h2><p className="mt-1 text-sm text-slate-600">Amplie a capacidade da organização com transparência sobre o contrato.</p></div>
      <button type="button" onClick={onClose} aria-label="Fechar" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"><X className="h-5 w-5" aria-hidden="true" /></button>
    </header>

    <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
      <div role={state.kind === 'quote_loading' ? 'status' : 'status'} aria-live="polite" className={`flex items-start gap-3 rounded-2xl border px-4 py-3.5 ${statusTone(state)}`}>
        <span className="mt-0.5 shrink-0">{state.kind === 'applied' ? <CheckCircle2 className="h-5 w-5" aria-hidden="true" /> : state.kind === 'payment_failed' || state.kind === 'communication_error' ? <AlertCircle className="h-5 w-5" aria-hidden="true" /> : state.kind === 'quote_loading' || confirmationBusy ? <RefreshCw className={`h-5 w-5 ${reduceMotion ? '' : 'animate-spin'}`} aria-hidden="true" /> : <ShieldCheck className="h-5 w-5" aria-hidden="true" />}</span>
        <div><p className="text-sm font-bold">{stateHeading(state)}</p><p className="mt-1 text-sm leading-5">{stateMessage(state)}</p></div>
      </div>

      {summary === undefined && <p role="status" className="mt-4 text-xs text-slate-500">Consultando os dados atuais do contrato…</p>}
      {summary === null && <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-3.5 py-3 text-sm text-rose-900">Não foi possível carregar a assinatura desta organização. Atualize os dados antes de continuar.</p>}

      <section aria-labelledby="additional-license-details" className="mt-5 rounded-2xl bg-emerald-950 p-4 text-white shadow-sm sm:p-5">
        <div className="flex items-start justify-between gap-3"><div className="flex items-center gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-emerald-100"><Users className="h-5 w-5" aria-hidden="true" /></span><div><p className="text-xs font-semibold uppercase tracking-wide text-emerald-200">Plano atual</p><h3 id="additional-license-details" className="mt-0.5 text-lg font-bold">{currentPlan ?? 'Não informado'}</h3></div></div><span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-emerald-50">{currentCapacity === null ? 'Capacidade não informada' : `${currentCapacity} vagas atuais`}</span></div>
        <dl className="mt-4 grid gap-2 border-t border-white/15 pt-4 sm:grid-cols-2">
          <QuoteFact label="Vagas ocupadas" value={occupiedCapacity === null ? 'Não informado' : String(occupiedCapacity)} />
          <QuoteFact label="Vagas disponíveis" value={availableCapacity === null ? 'Não informado' : String(availableCapacity)} />
          <QuoteFact label="Período restante do contrato" value={quote ? `${quote.remainingDays} de ${quote.periodDays} dias` : 'Será informado na cotação'} />
          <QuoteFact label="Vencimento contratual" value={dueDate ?? 'Não informado'} />
        </dl>
      </section>

      <section aria-label="Quantidade de licenças" className="mt-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h3 className="text-sm font-bold text-slate-950">Licenças adicionais</h3><p className="mt-1 text-sm text-slate-500">Escolha quantas licenças deseja adicionar.</p></div>
          <div className="flex items-center gap-2 self-start rounded-xl bg-slate-100 p-1 sm:self-auto">
            <button type="button" aria-label="Diminuir licenças adicionais" disabled={!canDecrement} onClick={() => onQuantityChange?.(quantity - 1)} className="flex h-10 w-10 items-center justify-center rounded-lg bg-white text-slate-700 shadow-sm transition-colors hover:text-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:cursor-not-allowed disabled:opacity-40"><Minus className="h-4 w-4" aria-hidden="true" /></button>
            <input aria-label="Quantidade de licenças adicionais" name="additional-license-count" type="number" min={1} step={1} readOnly value={quantity} className="w-16 border-0 bg-transparent text-center text-lg font-bold tabular-nums text-slate-950 outline-none" />
            <button type="button" aria-label="Aumentar licenças adicionais" disabled={!canIncrement} onClick={() => onQuantityChange?.(quantity + 1)} className="flex h-10 w-10 items-center justify-center rounded-lg bg-white text-slate-700 shadow-sm transition-colors hover:text-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:cursor-not-allowed disabled:opacity-40"><Plus className="h-4 w-4" aria-hidden="true" /></button>
          </div>
        </div>
        <dl className="mt-4 grid gap-2 sm:grid-cols-2">
          <QuoteFact label="Capacidade após expansão" value={resultingCapacity === null ? 'Será informada na cotação' : quote ? String(resultingCapacity) : `${resultingCapacity} · projeção`} />
          <QuoteFact label="Quantidade adicional" value={String(quantity)} />
        </dl>
      </section>

      <section aria-label="Resumo financeiro da contratação" className="mt-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 sm:p-5">
        <h3 className="text-sm font-bold text-slate-950">Resumo da contratação</h3>
        <dl className="mt-3 grid gap-2 sm:grid-cols-3">
          <QuoteFact label="Valor unitário" value={unitAmount ?? 'Aguardando cotação'} />
          <QuoteFact label="Valor adicional a pagar" value={amountDue ?? 'Aguardando cotação'} emphasis />
          <QuoteFact label="Equivalente mensal adicional" value={monthlyIncrease ?? 'Aguardando cotação'} />
        </dl>
        <p className="mt-3 rounded-xl bg-slate-50 px-3.5 py-3 text-sm leading-5 text-slate-700">{quote ? `${quantitySummary} para o plano ${currentPlan ?? 'atual'}, com ${projectedSummary}${amountDue ? ` · total de ${amountDue}` : ''}. O plano e o vencimento original permanecem iguais.` : `${quantitySummary}; ${projectedSummary}. Valores e condições dependem da cotação oficial.`}</p>
      </section>

      <section aria-label="Forma de pagamento" className="mt-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 sm:p-5">
        <label htmlFor="additional-license-payment-method" className="text-sm font-bold text-slate-950">Método de pagamento autorizado</label>
        {methods.length ? <select id="additional-license-payment-method" value={selectedMethod} onChange={(event) => setSelectedMethod(event.target.value as DashboardRecoveryPaymentMethod)} disabled={state.kind === 'confirmation' || confirmationBusy || state.kind === 'applied'} className="mt-2 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50">{methods.map((method) => <option key={method} value={method}>{method === 'PIX' ? 'PIX' : 'Cartão de crédito'}</option>)}</select> : <p className="mt-1 text-sm text-slate-500">As opções autorizadas aparecerão quando houver uma cotação oficial.</p>}
      </section>

      {expansion?.pix && <section aria-label="Pagamento por PIX" className="mt-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 sm:p-5"><h3 className="text-sm font-bold text-slate-950">Pague com PIX</h3>{expansion.pix.encodedImage && <img src={expansion.pix.encodedImage.startsWith('data:image/') ? expansion.pix.encodedImage : `data:image/png;base64,${expansion.pix.encodedImage}`} alt="QR Code PIX para pagamento das licenças" className="mt-3 h-44 w-44 rounded-xl border border-slate-200 bg-white p-2 object-contain" />}{expansion.pix.payload && <label className="mt-3 grid gap-1 text-xs font-semibold text-slate-600">Código copia e cola<input readOnly value={expansion.pix.payload} className="min-h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 font-normal" /></label>}<p className="mt-2 text-xs text-slate-500">Válido até {formatBillingInstant(expansion.pix.expiresAt) ?? 'horário não informado'}.</p></section>}
      {state.kind === 'payment_unknown' && <p role="status" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">A consulta está sendo repetida para esta mesma expansão. Não gere outro pagamento.</p>}
      {state.kind === 'communication_error' && (state.expansion || state.quote) && <button type="button" onClick={onRefreshStatus} className="mt-3 min-h-10 rounded-lg px-3 text-sm font-semibold text-slate-700 underline">Atualizar situação</button>}
      {statusError && <p role="status" className="mt-3 text-sm text-amber-900">{statusError}</p>}
      {state.kind === 'confirmation' && state.selectedPaymentMethod === 'CREDIT_CARD' && <SecureCardForm value={cardValues} onChange={(name, value) => setCardValues((current) => ({ ...current, [name]: value }))} />}
    </div>

    <footer className="flex shrink-0 flex-col gap-2 border-t border-slate-200 bg-white px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
      <a href="https://api.whatsapp.com/send?phone=5567998190294&text=Ol%C3%A1%2C%20preciso%20de%20ajuda%20para%20adicionar%20licen%C3%A7as." target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center justify-center rounded-xl px-3 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">Falar com a equipe Ceruti</a>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
        {state.kind === 'applied' ? <button type="button" onClick={onManageTeam} disabled={!onManageTeam} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-50">Gerenciar equipe<ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
          : state.kind === 'quote_valid' ? <button type="button" disabled={!onContinueToConfirmation || !selectedMethod || methods.length === 0} onClick={() => selectedMethod && onContinueToConfirmation?.(selectedMethod)} className="min-h-11 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">Continuar para confirmação</button>
            : state.kind === 'confirmation' ? <button type="button" disabled={!onConfirm || !selectedMethod || (selectedMethod === 'CREDIT_CARD' && !secureCard)} onClick={() => { onConfirm?.(selectedMethod as DashboardRecoveryPaymentMethod, secureCard?.creditCard, secureCard?.creditCardHolderInfo); setCardValues({}); }} className="min-h-11 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">Confirmar e pagar</button>
              : state.kind === 'payment_pending' || state.kind === 'payment_unknown' || state.kind === 'expansion_processing' || state.kind === 'refund_pending' || state.kind === 'chargeback' || state.kind === 'capacity_review_required' ? <button type="button" onClick={onRefreshStatus} className="min-h-11 rounded-xl border border-slate-300 px-4 text-sm font-bold text-slate-700">Atualizar situação</button>
                : state.kind === 'communication_error' && (state.quote || state.expansion) ? <button type="button" onClick={onRefreshStatus} className="min-h-11 rounded-xl border border-slate-300 px-4 text-sm font-bold text-slate-700">Atualizar situação</button>
                  : <button type="button" disabled={!canRequestQuote || quoteBusy || confirmationBusy} onClick={onRequestQuote} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">{quoteBusy && <RefreshCw className={`h-4 w-4 ${reduceMotion ? '' : 'animate-spin'}`} aria-hidden="true" />}Solicitar cotação</button>}
      </div>
    </footer>
  </div>;
}

interface AdditionalLicensePurchaseDialogProps {
  open: boolean;
  accessToken: string;
  organizationId: string;
  canManageBilling: boolean;
  onClose(): void;
  onManageTeam(): void;
}

export function AdditionalLicensePurchaseDialog({ open, accessToken, organizationId, canManageBilling, onClose, onManageTeam }: AdditionalLicensePurchaseDialogProps) {
  const enabled = isSeatExpansionFeatureEnabled(import.meta.env as Record<string, string | undefined>);
  const cardEnabled = enabled && import.meta.env.VITE_BILLING_SEAT_EXPANSION_CARD_ENABLED === 'true';
  const queryKey = dashboardKeys.billingSummary(organizationId);
  const snapshot = useSyncExternalStore(
    dashboardDataCache.subscribe,
    () => dashboardDataCache.getSnapshot<DashboardBillingSummary>(queryKey),
    () => dashboardDataCache.getSnapshot<DashboardBillingSummary>(queryKey),
  );
  const [flowState, setFlowState] = useState<AdditionalLicensePurchaseState>({ kind: 'quote_unavailable', quantity: 1 });
  const [quantity, setQuantity] = useState(1);
  const [statusError, setStatusError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const idemRef = useRef<{ signature: string; key: string } | null>(null);
  const guardRef = useRef(createSubmissionGuard());
  const pollStartedAtRef = useRef(0);
  const appliedIdRef = useRef<string | null>(null);
  const reducedMotion = useReducedMotion();

  const launchPaymentMethods: DashboardRecoveryPaymentMethod[] = cardEnabled ? ['PIX', 'CREDIT_CARD'] : ['PIX'];
  const currentContractedSeats = snapshot.data ? billingSeatCount(snapshot.data.seats.contracted) : null;
  const maximumAdditionalSeats = currentContractedSeats === null ? 500 : Math.max(0, 500 - currentContractedSeats);

  useEffect(() => {
    if (!open || !canManageBilling || !organizationId || !accessToken) return undefined;
    setFlowState({ kind: 'quote_unavailable', quantity: 1 });
    setQuantity(1);
    setStatusError('');
    setSubmitting(false);
    idemRef.current = null;
    appliedIdRef.current = null;
    pollStartedAtRef.current = 0;
    const stopWatching = dashboardDataCache.watch(['dashboard', organizationId, 'billing']);
    void dashboardDataCache.fetch(queryKey, () => getDashboardBillingSummary(accessToken, organizationId)).catch(() => undefined);
    return stopWatching;
  }, [open, canManageBilling, accessToken, organizationId, queryKey.join(':')]);

  const requestQuote = async (requestedQuantity = quantity) => {
    if (!enabled || !canManageBilling || !Number.isSafeInteger(requestedQuantity) || requestedQuantity < 1 || requestedQuantity > 500) return;
    if (currentContractedSeats !== null && currentContractedSeats + requestedQuantity > 500) {
      setFlowState({ kind: 'communication_error', quantity: requestedQuantity, message: seatExpansionErrorMessage('INVALID_ADDITIONAL_SEAT_COUNT', 400, 'quote') });
      return;
    }
    setQuantity(requestedQuantity);
    setStatusError('');
    setFlowState({ kind: 'quote_loading', quantity: requestedQuantity });
    try {
      const result = await quoteDashboardSeatExpansion(accessToken, organizationId, requestedQuantity);
      if (result.organizationId !== organizationId) throw new Error('A organização da cotação não corresponde à selecionada.');
      idemRef.current = null;
      setFlowState(stateForSeatExpansion(result));
    } catch (error) {
      const apiError = error as { code?: string; statusCode?: number };
      const message = seatExpansionErrorMessage(apiError.code, apiError.statusCode, 'quote');
      setFlowState({ kind: 'communication_error', quantity: requestedQuantity, message });
    }
  };

  const refreshStatus = useCallback(async () => {
    const quote = quoteFromState(flowState);
    if (!quote || quote.organizationId !== organizationId) return;
    setStatusError('');
    try {
      const latest = await getDashboardSeatExpansion(accessToken, organizationId, quote.id);
      if (latest.organizationId !== organizationId) throw new Error('A organização do status não corresponde à selecionada.');
      setFlowState(stateForSeatExpansion(latest));
      if (latest.status === 'APPLIED' && appliedIdRef.current !== latest.id) {
        appliedIdRef.current = latest.id;
        invalidateAfterAdditionalLicenseExpansionApplied(organizationId);
      }
    } catch (error) {
      const apiError = error as { code?: string; statusCode?: number };
      setStatusError(seatExpansionErrorMessage(apiError.code, apiError.statusCode, 'status'));
    }
  }, [accessToken, flowState, organizationId]);

  const confirmCheckout = async (paymentMethod: DashboardRecoveryPaymentMethod, creditCard?: DashboardSeatExpansionCardBody, creditCardHolderInfo?: DashboardSeatExpansionHolderBody) => {
    if (flowState.kind !== 'confirmation' || submitting || !canManageBilling) return;
    const quote = flowState.quote;
    if (quote.organizationId !== organizationId) return;
    if (Date.parse(quote.quoteValidUntil) <= Date.now()) {
      setFlowState({ kind: 'quote_expired', quote });
      return;
    }
    if (paymentMethod === 'CREDIT_CARD' && (!cardEnabled || !creditCard || !creditCardHolderInfo)) return;
    idemRef.current = getSeatExpansionIdempotencyKey(idemRef.current, organizationId, quote.id, paymentMethod);
    const key = idemRef.current.key;
    await guardRef.current(async () => {
      setSubmitting(true);
      setStatusError('');
      setFlowState({ kind: 'checkout_loading', quote });
      try {
        const latest = await checkoutDashboardSeatExpansion(accessToken, organizationId, {
          quoteId: quote.id, paymentMethod, idempotencyKey: key,
          ...(creditCard ? { creditCard } : {}), ...(creditCardHolderInfo ? { creditCardHolderInfo } : {}),
        });
        if (latest.organizationId !== organizationId) throw new Error('A organização da expansão não corresponde à selecionada.');
        setFlowState(stateForSeatExpansion(latest));
        if (latest.status === 'APPLIED' && appliedIdRef.current !== latest.id) {
          appliedIdRef.current = latest.id;
          invalidateAfterAdditionalLicenseExpansionApplied(organizationId);
        }
      } catch (error) {
        const apiError = error as { code?: string; status?: number; statusCode?: number };
        if (['SEAT_EXPANSION_QUOTE_NOT_FOUND', 'SEAT_EXPANSION_QUOTE_UNAVAILABLE', 'SEAT_EXPANSION_QUOTE_EXPIRED', 'SEAT_EXPANSION_CONTRACT_CHANGED'].includes(apiError.code ?? '')) {
          setFlowState({ kind: 'quote_expired', quote });
          setStatusError(seatExpansionErrorMessage(apiError.code, apiError.statusCode, 'checkout'));
        } else if (apiError.code === 'SEAT_EXPANSION_PAYMENT_OUTCOME_UNCERTAIN' || apiError.code === 'SEAT_EXPANSION_CHECKOUT_IN_PROGRESS' || !apiError.code || (apiError.statusCode ?? apiError.status ?? 0) >= 500) {
          setFlowState({ kind: 'communication_error', quantity: quote.additionalSeats, message: 'O resultado do pagamento ainda é incerto. Estamos verificando a mesma operação; não pague novamente.', quote });
          await refreshStatus();
        } else {
          const message = seatExpansionErrorMessage(apiError.code, apiError.statusCode ?? apiError.status, 'checkout');
          setFlowState({ kind: 'communication_error', quantity: quote.additionalSeats, message, quote });
        }
      } finally { setSubmitting(false); }
    });
  };

  const pollableExpansion = 'expansion' in flowState ? flowState.expansion : null;
  useEffect(() => {
    const status = pollableExpansion?.status;
    if (!pollableExpansion || !['CHECKOUT_PENDING', 'PAYMENT_CREATING', 'PAYMENT_PENDING', 'PAYMENT_UNKNOWN'].includes(status ?? '')) {
      pollStartedAtRef.current = 0;
      return undefined;
    }
    if (!pollStartedAtRef.current) pollStartedAtRef.current = Date.now();
    let stopped = false;
    let inFlight = false;
    const timer = window.setInterval(() => {
      if (stopped || inFlight || Date.now() - pollStartedAtRef.current > 30 * 60_000) { if (Date.now() - pollStartedAtRef.current > 30 * 60_000) window.clearInterval(timer); return; }
      inFlight = true;
      void getDashboardSeatExpansion(accessToken, organizationId, pollableExpansion.id).then((latest) => {
        if (stopped || latest.organizationId !== organizationId) return;
        setFlowState(stateForSeatExpansion(latest));
        setStatusError('');
        if (latest.status === 'APPLIED' && appliedIdRef.current !== latest.id) {
          appliedIdRef.current = latest.id;
          invalidateAfterAdditionalLicenseExpansionApplied(organizationId);
        }
      }).catch(() => { if (!stopped) setStatusError('A confirmação está demorando. Continuaremos consultando sem gerar outra cobrança.'); }).finally(() => { inFlight = false; });
    }, 5000);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [accessToken, organizationId, pollableExpansion?.id, pollableExpansion?.status]);

  useEffect(() => {
    if (flowState.kind !== 'quote_valid') return undefined;
    const quote = flowState.quote;
    const timer = window.setInterval(() => {
      if (Date.parse(quote.quoteValidUntil) <= Date.now()) setFlowState({ kind: 'quote_expired', quote });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [flowState]);

  if (!open || !canManageBilling || !enabled) return null;

  const quoteState: AdditionalLicensePurchaseState = flowState.kind === 'quote_unavailable' || flowState.kind === 'quote_loading' || flowState.kind === 'communication_error'
    ? { ...flowState, quantity }
    : flowState;

  return <AnimatePresence initial={false}>
    <motion.div key={organizationId} initial={reducedMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={reducedMotion ? undefined : { opacity: 0 }}>
      <DashboardModal titleId="additional-license-title" dialogId="additional-license-dialog" onClose={onClose} variant="wide">
        <AdditionalLicensePurchaseContent
          state={quoteState}
          summary={snapshot.error ? null : snapshot.data}
          canRequestQuote={!submitting && maximumAdditionalSeats > 0 && (flowState.kind === 'quote_unavailable' || flowState.kind === 'quote_expired' || flowState.kind === 'payment_failed' || (flowState.kind === 'communication_error' && !flowState.quote && !flowState.expansion))}
          onQuantityChange={(nextQuantity) => {
            const maximum = maximumAdditionalSeats;
            if (Number.isSafeInteger(nextQuantity) && nextQuantity >= 1 && nextQuantity <= maximum) {
              setQuantity(nextQuantity);
              setFlowState({ kind: 'quote_unavailable', quantity: nextQuantity });
            }
          }}
          onRequestQuote={() => { void requestQuote(); }}
          onContinueToConfirmation={(method) => {
            const quote = quoteFromState(flowState);
            if (flowState.kind === 'quote_valid' && quote) setFlowState({ kind: 'confirmation', quote, selectedPaymentMethod: method });
          }}
          onConfirm={(method, card, holder) => { void confirmCheckout(method, card, holder); }}
          onRefreshStatus={() => { void refreshStatus(); }}
          allowedPaymentMethods={launchPaymentMethods}
          statusError={statusError}
          onManageTeam={onManageTeam}
          onClose={onClose}
        />
      </DashboardModal>
    </motion.div>
  </AnimatePresence>;
}
