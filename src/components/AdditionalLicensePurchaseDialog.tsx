import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AlertCircle, ArrowRight, Check, CheckCircle2, ClipboardCheck, Copy, CreditCard, Minus, Plus, QrCode, RefreshCw, ShieldCheck, Users, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { DashboardBillingSummary, DashboardSeatExpansion, DashboardSeatExpansionHolderBody, DashboardSeatExpansionCardBody, DashboardRecoveryPaymentMethod } from '../auth/api';
import { cancelDashboardSeatExpansion, checkoutDashboardSeatExpansion, getDashboardBillingSummary, getDashboardSeatExpansion, quoteDashboardSeatExpansion } from '../auth/api';
import { billingPlanLabel, billingSeatCount, formatBillingInstant, formatBillingMoney, formatCivilBillingDate } from '../dashboard/billing-presentation';
import { dashboardDataCache } from '../dashboard/cache';
import { dashboardKeys } from '../dashboard/keys';
import { canCancelSeatExpansion, canEditSeatExpansionQuantity, changeSeatExpansionQuantity, copySeatExpansionPixCode, createSubmissionGuard, getSeatExpansionIdempotencyKey, invalidateAfterAdditionalLicenseExpansionApplied, invalidateAfterSeatExpansionCanceled, isSeatExpansionFeatureEnabled, seatExpansionCancellationErrorMessage, seatExpansionErrorMessage, seatExpansionPaymentMethods, stateForSeatExpansion, type AdditionalLicensePurchaseState, type AdditionalLicenseQuote } from '../dashboard/additional-license-purchase';
import { DashboardModal } from './DashboardModal';
import { secureCardPayload, SecureCardForm, type SecureCardFormValues } from './SecureCardForm';

interface AdditionalLicensePurchaseContentProps {
  state: AdditionalLicensePurchaseState;
  summary?: DashboardBillingSummary | null;
  maxAdditionalQuantity?: number;
  canRequestQuote?: boolean;
  onQuantityChange?(quantity: number): void;
  onRequestQuote?(): void;
  onContinueToConfirmation?(paymentMethod: DashboardRecoveryPaymentMethod): void;
  onBackToQuote?(): void;
  onConfirm?(paymentMethod: DashboardRecoveryPaymentMethod, card?: DashboardSeatExpansionCardBody, holder?: DashboardSeatExpansionHolderBody): void;
  onRefreshStatus?(): void;
  canCancelCharge?: boolean;
  cancellationPhase?: 'idle' | 'confirm' | 'submitting' | 'reconciling';
  cancellationFeedback?: string;
  onBeginCancelCharge?(): void;
  onKeepCharge?(): void;
  onConfirmCancelCharge?(): void;
  onRequestNewQuote?(): void;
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
    case 'quote_unavailable': return 'Calcule o valor da expansão';
    case 'quote_loading': return 'Calculando o valor da expansão';
    case 'quote_valid': return 'Cotação válida';
    case 'quote_expired': return 'Cotação expirada';
    case 'confirmation': return 'Confirme a contratação';
    case 'checkout_loading': return 'Iniciando pagamento';
    case 'payment_pending': return 'Pagamento pendente';
    case 'payment_unknown': return 'Confirmação do pagamento em andamento';
    case 'payment_failed': return 'Pagamento não aprovado';
    case 'payment_canceled': return 'Cobrança cancelada';
    case 'expansion_processing': return 'Preparando o pagamento';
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
    case 'quote_unavailable': return 'Calcule o valor proporcional ao período restante do contrato. A consulta não gera cobrança; as novas licenças ficam disponíveis após a confirmação do pagamento.';
    case 'quote_loading': return 'Estamos calculando o valor proporcional. Nenhuma cobrança será realizada nesta etapa.';
    case 'quote_valid': return `Válida até ${formatBillingInstant(state.quote.quoteValidUntil) ?? 'horário não informado'}. A expansão não altera seu plano nem o vencimento original.`;
    case 'quote_expired': return 'Solicite uma nova cotação antes de confirmar.';
    case 'confirmation': return 'Confira quantidade, valor e forma de pagamento. A expansão não altera o plano nem o vencimento original.';
    case 'checkout_loading': return 'Estamos iniciando o pagamento com segurança.';
    case 'payment_pending': return 'Estamos aguardando a confirmação. As licenças só ficam disponíveis após a aplicação do pagamento.';
    case 'payment_unknown': return 'O resultado da cobrança ainda está sendo reconciliado. Estamos consultando a mesma operação; não pague novamente.';
    case 'payment_failed': return 'O pagamento não foi confirmado. As licenças não foram adicionadas.';
    case 'payment_canceled': return 'Cobrança cancelada com sucesso. O plano e as licenças contratadas permanecem iguais.';
    case 'expansion_processing': return 'A cobrança está sendo iniciada. Ainda não há confirmação de pagamento; aguarde e atualize a situação.';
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
  if (state.kind === 'payment_canceled') return 'border-emerald-200 bg-emerald-50 text-emerald-950';
  if (state.kind === 'quote_expired' || state.kind === 'payment_pending' || state.kind === 'payment_unknown' || state.kind === 'checkout_loading' || state.kind === 'expansion_processing' || state.kind === 'refund_pending' || state.kind === 'capacity_review_required') return 'border-amber-200 bg-amber-50 text-amber-950';
  return 'border-slate-200 bg-slate-50 text-slate-800';
}

function QuoteFact({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0"><dt className="text-[13px] font-medium text-slate-500">{label}</dt><dd className="mt-1 break-words text-sm font-semibold tabular-nums text-slate-800">{value}</dd></div>;
}

function CapacityMetric({ label, value, first = false }: { label: string; value: number | null; first?: boolean }) {
  return <div className={`min-w-0 ${first ? '' : 'border-l border-white/15 pl-4 sm:pl-5'}`}><dt className="text-[13px] font-medium text-emerald-100/80">{label}</dt><dd className="mt-1 text-3xl font-bold tabular-nums tracking-tight text-white">{value ?? '—'}</dd></div>;
}

function CancellationControls({ canCancelCharge, phase = 'idle', feedback, onBegin, onKeep, onConfirm }: {
  canCancelCharge: boolean;
  phase?: 'idle' | 'confirm' | 'submitting' | 'reconciling';
  feedback?: string;
  onBegin?(): void;
  onKeep?(): void;
  onConfirm?(): void;
}) {
  if (!canCancelCharge && phase === 'idle' && !feedback) return null;
  return <div className="flex flex-col items-stretch gap-2 sm:items-end">
    {phase === 'confirm' && <div role="group" aria-label="Confirmar cancelamento da cobrança" className="max-w-sm rounded-xl border border-amber-200 bg-amber-50 p-3 text-left text-sm text-amber-950">
      <p className="font-bold">Cancelar cobrança?</p>
      <p className="mt-1 leading-5">A cobrança referente às licenças adicionais será cancelada. Seu plano atual e suas licenças contratadas não serão alterados.</p>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onKeep} className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">Voltar</button>
        <button type="button" onClick={onConfirm} className="min-h-10 rounded-lg bg-rose-700 px-3 text-sm font-bold text-white hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600">Confirmar cancelamento</button>
      </div>
    </div>}
    {phase === 'submitting' && <p role="status" aria-live="polite" className="text-sm font-semibold text-amber-900">Cancelando cobrança...</p>}
    {phase === 'reconciling' && <p role="status" aria-live="polite" className="text-sm font-semibold text-amber-900">{feedback || 'Estamos confirmando o cancelamento da cobrança.'}</p>}
    {phase === 'idle' && feedback && <p role="alert" className="max-w-sm text-sm text-rose-700">{feedback}</p>}
    {phase === 'idle' && canCancelCharge && <button type="button" onClick={onBegin} className="min-h-11 rounded-xl border border-rose-200 px-4 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600">Cancelar cobrança</button>}
  </div>;
}

function CanceledExpansionStep({ expansion, onClose, onRequestNewQuote }: {
  expansion: DashboardSeatExpansion;
  onClose?(): void;
  onRequestNewQuote?(): void;
}) {
  return <div className="flex h-full min-h-0 flex-col bg-slate-50/70">
    <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 bg-white px-5 py-4 sm:px-7 sm:py-5"><div><p className="text-[13px] font-semibold uppercase tracking-[0.12em] text-emerald-800">Expansão de licenças</p><h2 id="additional-license-title" className="mt-1 text-[1.625rem] font-bold tracking-tight text-slate-950 sm:text-[1.75rem]">Cobrança cancelada</h2><p className="mt-1 text-sm text-slate-600">A capacidade contratada e o vencimento original não foram alterados.</p></div><button id="additional-license-close" type="button" onClick={onClose} aria-label="Fechar" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"><X className="h-5 w-5" aria-hidden="true" /></button></header>
    <main className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-8"><section role="status" aria-live="polite" className="mx-auto w-full max-w-xl rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center"><CheckCircle2 className="mx-auto h-11 w-11 text-emerald-700" aria-hidden="true" /><p className="mt-3 text-lg font-bold text-emerald-950">Cobrança cancelada com sucesso.</p><p className="mt-2 text-sm leading-5 text-emerald-900">Nenhuma licença adicional foi disponibilizada. Você pode solicitar uma nova cotação quando quiser.</p><dl className="mt-5 grid grid-cols-2 gap-4 text-left"><QuoteFact label="Licenças adicionais solicitadas" value={String(expansion.additionalSeats)} /><QuoteFact label="Capacidade contratada preservada" value={String(expansion.currentSeats)} /></dl></section></main>
    <footer className="flex shrink-0 flex-col-reverse justify-end gap-2 border-t border-slate-200 bg-white px-5 py-4 sm:flex-row sm:px-7"><button type="button" onClick={onClose} className="min-h-11 rounded-xl px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">Fechar</button><button type="button" onClick={onRequestNewQuote} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">Fazer nova cotação</button></footer>
  </div>;
}

function PixPaymentStep({ expansion, stateKind, currency, statusError, onRefreshStatus, onClose, canCancelCharge = false, cancellationPhase, cancellationFeedback, onBeginCancelCharge, onKeepCharge, onConfirmCancelCharge }: {
  expansion: DashboardSeatExpansion;
  stateKind: 'payment_pending' | 'payment_unknown' | 'expansion_processing';
  currency: string;
  statusError?: string;
  onRefreshStatus?(): void;
  onClose?(): void;
  canCancelCharge?: boolean;
  cancellationPhase?: 'idle' | 'confirm' | 'submitting' | 'reconciling';
  cancellationFeedback?: string;
  onBeginCancelCharge?(): void;
  onKeepCharge?(): void;
  onConfirmCancelCharge?(): void;
}) {
  const [copyFeedback, setCopyFeedback] = useState('');
  const [qrLoaded, setQrLoaded] = useState(false);
  const [qrLoadFailed, setQrLoadFailed] = useState(false);
  const [qrLoadTimedOut, setQrLoadTimedOut] = useState(false);
  const pix = expansion.pix;
  const expiry = pix ? Date.parse(pix.expiresAt) : Number.NaN;
  const hasValidExpiry = Number.isFinite(expiry);
  const pixExpired = hasValidExpiry && expiry <= Date.now();
  const canCopy = stateKind === 'payment_pending' && !!pix?.payload && hasValidExpiry && !pixExpired;
  const title = stateKind === 'payment_pending' ? 'Pague com PIX' : stateKind === 'payment_unknown' ? 'Confirmação do PIX em andamento' : 'Preparando o pagamento';
  const subtitle = stateKind === 'payment_pending'
    ? 'Escaneie o QR Code ou copie o código PIX para concluir a contratação.'
    : stateKind === 'payment_unknown'
      ? 'Estamos verificando esta cobrança. Não faça um novo pagamento; atualize a situação da mesma expansão.'
      : 'A cobrança está sendo iniciada. Aguarde a confirmação antes de tentar pagar novamente.';
  const amount = formatBillingMoney(expansion.additionalAmount, currency);

  useEffect(() => {
    setQrLoaded(false);
    setQrLoadFailed(false);
    setQrLoadTimedOut(false);
  }, [expansion.id, pix?.encodedImage]);

  useEffect(() => {
    if (stateKind !== 'payment_pending' || pixExpired || qrLoaded || qrLoadFailed) {
      setQrLoadTimedOut(false);
      return;
    }
    const timeout = window.setTimeout(() => setQrLoadTimedOut(true), 10_000);
    return () => window.clearTimeout(timeout);
  }, [stateKind, expansion.id, pix?.encodedImage, pixExpired, qrLoaded, qrLoadFailed]);

  const copyPixCode = async () => {
    if (!canCopy || !pix?.payload) return;
    const copied = await copySeatExpansionPixCode(pix.payload, async (value) => {
      if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) throw new Error('Clipboard indisponível');
      await navigator.clipboard.writeText(value);
    });
    setCopyFeedback(copied ? 'Código PIX copiado.' : 'Não foi possível copiar automaticamente. Selecione o código PIX e copie manualmente.');
  };

  return <div className="flex h-full min-h-0 flex-col bg-slate-50/70">
    <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 bg-white px-5 py-4 sm:px-7 sm:py-5">
      <div><p className="text-[13px] font-semibold uppercase tracking-[0.12em] text-emerald-800">Expansão de licenças</p><h2 id="additional-license-title" className="mt-1 text-[1.625rem] font-bold tracking-tight text-slate-950 sm:text-[1.75rem]">{title}</h2><p className="mt-1 max-w-2xl text-sm text-slate-600">{subtitle}</p></div>
      <button id="additional-license-close" type="button" onClick={onClose} aria-label="Fechar" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"><X className="h-5 w-5" aria-hidden="true" /></button>
    </header>
    <main className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-7 sm:py-6">
      <section aria-label="Pagamento por PIX" className="mx-auto flex w-full max-w-xl flex-col items-center text-center">
        {stateKind === 'payment_pending' && !pixExpired && <div className="relative h-48 w-48 sm:h-52 sm:w-52">
          {pix?.encodedImage && !qrLoadFailed && <div className={`h-full w-full rounded-2xl border border-slate-200 bg-white p-3 shadow-sm ${qrLoaded ? '' : 'invisible absolute inset-0'}`}><img src={pix.encodedImage.startsWith('data:image/') ? pix.encodedImage : `data:image/png;base64,${pix.encodedImage}`} alt="QR Code PIX para pagamento das licenças" onLoad={() => setQrLoaded(true)} onError={() => setQrLoadFailed(true)} className="h-full w-full object-contain" /></div>}
          {!qrLoaded && !qrLoadTimedOut && !qrLoadFailed && <div role="status" aria-label="Carregando QR Code" aria-live="polite" className="absolute inset-0 grid place-items-center rounded-2xl border border-slate-200 bg-white p-5 animate-pulse motion-reduce:animate-none"><div aria-hidden="true" className="grid grid-cols-5 gap-1">{Array.from({ length: 25 }, (_, index) => <span key={index} className={`h-5 w-5 rounded-sm ${index % 3 === 0 ? 'bg-emerald-200' : 'bg-slate-100'}`} />)}</div><span className="sr-only">Carregando QR Code…</span></div>}
          {!qrLoaded && (qrLoadTimedOut || qrLoadFailed) && <div role="status" className="absolute inset-0 grid place-items-center rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-sm text-slate-600">Não foi possível carregar o QR Code. Atualize a situação para consultar esta cobrança.</div>}
        </div>}
        {stateKind === 'payment_pending' && pixExpired && <div role="status" className="grid h-48 w-48 place-items-center rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-sm text-slate-600">Este QR Code expirou. Atualize a situação para consultar esta cobrança.</div>}
        <p className="mt-4 text-sm font-medium text-slate-500">Valor total da contratação</p>
        <p className="mt-1 text-4xl font-bold tabular-nums tracking-tight text-slate-950">{amount ?? 'Valor indisponível'}</p>
        <p className="mt-1 text-sm font-semibold text-slate-700">{expansion.additionalSeats} {expansion.additionalSeats === 1 ? 'licença adicional' : 'licenças adicionais'}</p>
        {canCopy && <button type="button" onClick={() => { void copyPixCode(); }} className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-bold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2">{copyFeedback === 'Código PIX copiado.' ? <ClipboardCheck className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}{copyFeedback === 'Código PIX copiado.' ? 'Código copiado' : 'Copiar código PIX'}</button>}
        {canCopy && pix?.payload && <label className="mt-3 grid w-full gap-1.5 text-left text-[13px] font-semibold text-slate-600">Código PIX<input readOnly value={pix.payload} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-slate-700" /></label>}
        {copyFeedback && <p role="status" aria-live="polite" className={`mt-2 text-sm ${copyFeedback === 'Código PIX copiado.' ? 'text-emerald-800' : 'text-rose-700'}`}>{copyFeedback}</p>}
        {pix && <p className="mt-3 text-sm text-slate-600">Validade do PIX: <span className="font-semibold tabular-nums">{formatBillingInstant(pix.expiresAt) ?? 'Não informada'}</span></p>}
        <div className="mt-3 grid gap-1 text-sm text-slate-600 sm:grid-cols-2 sm:gap-4">
          <p>Vencimento original do contrato: <span className="font-semibold tabular-nums">{formatCivilBillingDate(expansion.dueOn) ?? 'Não informado'}</span></p>
          <p>Vigência do contrato: <span className="font-semibold tabular-nums">{formatCivilBillingDate(expansion.periodStartsOn) ?? 'Não informada'} – {formatCivilBillingDate(expansion.periodEndsOn) ?? 'Não informada'}</span></p>
        </div>
        <p role="status" aria-live="polite" className="mt-4 flex items-center gap-2 rounded-full bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900"><span className="h-2.5 w-2.5 rounded-full bg-amber-500" aria-hidden="true" />{stateKind === 'payment_pending' ? 'Aguardando confirmação do pagamento' : stateKind === 'payment_unknown' ? 'Resultado em verificação; não pague novamente' : 'Aguardando a criação da cobrança'}</p>
        <p className="mt-3 text-xs text-slate-500">Fechar esta janela não cancela a cobrança. Você pode reabrir e consultar o status.</p>
        {statusError && <p role="alert" className="mt-3 text-sm text-amber-900">{statusError}</p>}
      </section>
    </main>
    <footer className="flex shrink-0 flex-col gap-3 border-t border-slate-200 bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7"><CancellationControls canCancelCharge={canCancelCharge} phase={cancellationPhase} feedback={cancellationFeedback} onBegin={onBeginCancelCharge} onKeep={onKeepCharge} onConfirm={onConfirmCancelCharge} /><div className="flex flex-col-reverse justify-end gap-2 sm:flex-row"><button type="button" onClick={onClose} className="min-h-11 rounded-xl px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">Fechar</button><button type="button" onClick={onRefreshStatus} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"><RefreshCw className="h-4 w-4" aria-hidden="true" />Atualizar situação</button></div></footer>
  </div>;
}

function AppliedExpansionStep({ expansion, summary, onClose, onManageTeam }: {
  expansion: DashboardSeatExpansion;
  summary?: DashboardBillingSummary | null;
  onClose?(): void;
  onManageTeam?(): void;
}) {
  const currentContracted = summary ? billingSeatCount(summary.seats.contracted) : null;
  const available = currentContracted === expansion.seatsAfterPayment && summary
    ? billingSeatCount(summary.seats.available)
    : null;
  return <div className="flex h-full min-h-0 flex-col bg-slate-50/70">
    <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 bg-white px-5 py-4 sm:px-7 sm:py-5"><div><p className="text-[13px] font-semibold uppercase tracking-[0.12em] text-emerald-800">Expansão de licenças</p><h2 id="additional-license-title" className="mt-1 text-[1.625rem] font-bold tracking-tight text-slate-950 sm:text-[1.75rem]">Licenças adicionadas com sucesso!</h2><p className="mt-1 text-sm text-slate-600">A ampliação foi confirmada e já está disponível.</p></div><button id="additional-license-close" type="button" onClick={onClose} aria-label="Fechar" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"><X className="h-5 w-5" aria-hidden="true" /></button></header>
    <main className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-8"><section role="status" aria-live="polite" className="mx-auto w-full max-w-2xl rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center sm:p-8"><CheckCircle2 className="mx-auto h-12 w-12 text-emerald-700" aria-hidden="true" /><p className="mt-3 text-base font-semibold text-emerald-950">Suas novas licenças estão disponíveis!</p><p className="mt-1 text-sm text-emerald-900">Você já pode adicionar novos colaboradores à sua equipe.</p><dl className="mt-6 grid grid-cols-2 gap-4 text-left sm:grid-cols-4"><QuoteFact label="Licenças adicionadas" value={String(expansion.additionalSeats)} /><QuoteFact label="Capacidade contratada" value={String(expansion.seatsAfterPayment)} /><QuoteFact label="Licenças disponíveis" value={available === null ? 'Atualizando…' : String(available)} /><QuoteFact label="Vencimento original" value={formatCivilBillingDate(expansion.dueOn) ?? 'Não informado'} /></dl></section></main>
    <footer className="flex shrink-0 flex-col-reverse justify-end gap-2 border-t border-slate-200 bg-white px-5 py-4 sm:flex-row sm:px-7"><button type="button" onClick={onClose} className="min-h-11 rounded-xl px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">Fechar</button><button type="button" onClick={onManageTeam} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2">Gerenciar equipe<ArrowRight className="h-4 w-4" aria-hidden="true" /></button></footer>
  </div>;
}

function ConfirmationStep({ quote, paymentMethod, currency, secureCard, cardValues, onCardValuesChange, onBack, onConfirm, onClearCardValues, onClose }: {
  quote: AdditionalLicenseQuote;
  paymentMethod: DashboardRecoveryPaymentMethod;
  currency: string;
  secureCard: ReturnType<typeof secureCardPayload>;
  cardValues: SecureCardFormValues;
  onCardValuesChange(name: keyof SecureCardFormValues, value: string): void;
  onBack?(): void;
  onConfirm?(method: DashboardRecoveryPaymentMethod, card?: DashboardSeatExpansionCardBody, holder?: DashboardSeatExpansionHolderBody): void;
  onClearCardValues(): void;
  onClose?(): void;
}) {
  const dueDate = formatCivilBillingDate(quote.dueOn) ?? 'Não informado';
  return <div className="flex h-full min-h-0 flex-col bg-slate-50/70">
    <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 bg-white px-5 py-4 sm:px-7 sm:py-5"><div><p className="text-[13px] font-semibold uppercase tracking-[0.12em] text-emerald-800">Expansão de licenças</p><h2 id="additional-license-title" className="mt-1 text-[1.625rem] font-bold tracking-tight text-slate-950 sm:text-[1.75rem]">Confirme a contratação</h2><p className="mt-1 text-sm text-slate-600">Revise os dados antes de iniciar o pagamento.</p></div><button id="additional-license-close" type="button" onClick={onClose} aria-label="Fechar" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"><X className="h-5 w-5" aria-hidden="true" /></button></header>
    <main className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-7"><section aria-labelledby="additional-license-confirmation" className="mx-auto w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"><h3 id="additional-license-confirmation" className="text-lg font-bold text-slate-950">Resumo da contratação</h3><dl className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2"><QuoteFact label="Licenças adicionais" value={String(quote.additionalSeats)} /><QuoteFact label="Capacidade após a expansão" value={String(quote.seatsAfterPayment)} /><QuoteFact label="Valor total a pagar" value={formatBillingMoney(quote.additionalAmount, currency) ?? 'Não informado'} /><QuoteFact label="Forma de pagamento" value={paymentMethod === 'PIX' ? 'PIX' : 'Cartão de crédito'} /><QuoteFact label="Vencimento original do contrato" value={dueDate} /></dl><p className="mt-5 border-t border-slate-100 pt-4 text-sm leading-5 text-slate-600">A expansão é proporcional ao período restante e não altera seu plano nem o vencimento original.</p>{paymentMethod === 'CREDIT_CARD' && <div className="mt-5 border-t border-slate-100 pt-5"><SecureCardForm value={cardValues} onChange={onCardValuesChange} /></div>}</section></main>
    <footer className="flex shrink-0 flex-col-reverse justify-between gap-2 border-t border-slate-200 bg-white px-5 py-4 sm:flex-row sm:px-7"><button type="button" onClick={() => { onClearCardValues(); onBack?.(); }} className="min-h-11 rounded-xl px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">Voltar</button><div className="flex flex-col-reverse gap-2 sm:flex-row"><button type="button" onClick={onClose} className="min-h-11 rounded-xl px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">Fechar</button><button type="button" disabled={!onConfirm || (paymentMethod === 'CREDIT_CARD' && !secureCard)} onClick={() => { onConfirm?.(paymentMethod, secureCard?.creditCard, secureCard?.creditCardHolderInfo); onClearCardValues(); }} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-emerald-700 px-5 text-sm font-bold text-white hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">Confirmar e pagar</button></div></footer>
  </div>;
}

export function AdditionalLicensePurchaseContent({ state, summary, maxAdditionalQuantity = 500, canRequestQuote = false, onQuantityChange, onRequestQuote, onContinueToConfirmation, onBackToQuote, onConfirm, onRefreshStatus, canCancelCharge = false, cancellationPhase, cancellationFeedback, onBeginCancelCharge, onKeepCharge, onConfirmCancelCharge, onRequestNewQuote, allowedPaymentMethods, statusError, onManageTeam, onClose }: AdditionalLicensePurchaseContentProps) {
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
  const canChooseMethod = state.kind === 'quote_valid';
  const methods: DashboardRecoveryPaymentMethod[] = canChooseMethod ? (allowedPaymentMethods ?? []) : [];
  const initialMethod: DashboardRecoveryPaymentMethod | '' = methods[0] ?? '';
  const [selectedMethod, setSelectedMethod] = useState(initialMethod);
  const [cardValues, setCardValues] = useState<SecureCardFormValues>({});
  useEffect(() => {
    setSelectedMethod(initialMethod);
  }, [initialMethod]);
  const quoteBusy = state.kind === 'quote_loading';
  const confirmationBusy = state.kind === 'checkout_loading' || state.kind === 'payment_pending' || state.kind === 'payment_unknown' || state.kind === 'expansion_processing';
  const quantityDisabled = !canEditSeatExpansionQuantity(state) || quoteBusy || confirmationBusy;
  const canDecrement = quantity > 1 && !quantityDisabled;
  const canIncrement = Number.isSafeInteger(quantity + 1) && quantity < maxAdditionalQuantity && !quantityDisabled;
  const expansion = 'expansion' in state ? state.expansion : null;
  const secureCard = secureCardPayload(cardValues);

  if (state.kind === 'confirmation') {
    return <ConfirmationStep
      quote={state.quote}
      paymentMethod={state.selectedPaymentMethod}
      currency={currency}
      secureCard={secureCard}
      cardValues={cardValues}
      onCardValuesChange={(name, value) => setCardValues((current) => ({ ...current, [name]: value }))}
      onBack={onBackToQuote}
      onConfirm={onConfirm}
      onClearCardValues={() => setCardValues({})}
      onClose={onClose}
    />;
  }

  if (state.kind === 'applied' && expansion) {
    return <AppliedExpansionStep expansion={expansion} summary={summary} onClose={onClose} onManageTeam={onManageTeam} />;
  }

  if (state.kind === 'payment_canceled' && expansion) {
    return <CanceledExpansionStep expansion={expansion} onClose={onClose} onRequestNewQuote={onRequestNewQuote} />;
  }

  if (expansion?.paymentMethod === 'PIX' && ['payment_pending', 'payment_unknown', 'expansion_processing'].includes(state.kind)) {
    return <PixPaymentStep expansion={expansion} stateKind={state.kind as 'payment_pending' | 'payment_unknown' | 'expansion_processing'} currency={currency} statusError={statusError} onRefreshStatus={onRefreshStatus} onClose={onClose} canCancelCharge={canCancelCharge} cancellationPhase={cancellationPhase} cancellationFeedback={cancellationFeedback} onBeginCancelCharge={onBeginCancelCharge} onKeepCharge={onKeepCharge} onConfirmCancelCharge={onConfirmCancelCharge} />;
  }

  return <div className="flex h-full min-h-0 flex-col bg-slate-50/70">
    <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 bg-white px-5 py-4 sm:px-7 sm:py-5">
      <div><p className="text-[13px] font-semibold uppercase tracking-[0.12em] text-emerald-800">Capacidade da equipe</p><h2 id="additional-license-title" className="mt-1 text-[1.625rem] font-bold tracking-tight text-slate-950 sm:text-[1.75rem]">Adicionar licenças</h2><p className="mt-1 text-sm text-slate-600">Amplie a capacidade da organização com transparência sobre o contrato.</p></div>
      <button id="additional-license-close" type="button" onClick={onClose} aria-label="Fechar" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"><X className="h-5 w-5" aria-hidden="true" /></button>
    </header>

    <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6 lg:p-7">
      <div role="status" aria-live="polite" className={`mb-6 flex items-start gap-3 rounded-xl border px-4 py-3.5 ${statusTone(state)}`}>
        <span className="mt-0.5 shrink-0">{state.kind === 'applied' ? <CheckCircle2 className="h-5 w-5" aria-hidden="true" /> : state.kind === 'payment_failed' || state.kind === 'communication_error' ? <AlertCircle className="h-5 w-5" aria-hidden="true" /> : state.kind === 'quote_loading' || confirmationBusy ? <RefreshCw className={`h-5 w-5 ${reduceMotion ? '' : 'animate-spin'}`} aria-hidden="true" /> : <ShieldCheck className="h-5 w-5" aria-hidden="true" />}</span>
        <div><p className="text-base font-bold">{stateHeading(state)}</p><p className="mt-1 text-sm leading-5">{stateMessage(state)}</p></div>
      </div>

      {summary === undefined && !quote && <p role="status" className="mb-4 text-sm text-slate-500">Consultando os dados atuais do contrato…</p>}
      {summary === null && <p role="alert" className="mb-4 rounded-xl bg-rose-50 px-4 py-3.5 text-sm text-rose-900">Não foi possível carregar a assinatura desta organização. Atualize os dados antes de continuar.</p>}

      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(20rem,1fr)]">
        <div className="min-w-0 space-y-6">
          <section aria-labelledby="additional-license-details" className="rounded-2xl bg-gradient-to-br from-emerald-950 via-emerald-900 to-slate-950 p-5 text-white shadow-sm sm:p-6">
            <div className="flex items-center gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-emerald-100"><Users className="h-5 w-5" aria-hidden="true" /></span><div><p className="text-[13px] font-semibold uppercase tracking-wide text-emerald-200">Plano atual</p><h3 id="additional-license-details" className="mt-0.5 text-lg font-bold">{currentPlan ?? 'Não informado'}</h3></div></div>
            <dl className="mt-5 grid grid-cols-3 border-t border-white/15 pt-5">
              <CapacityMetric first label="Contratadas" value={currentCapacity} />
              <CapacityMetric label="Utilizadas" value={occupiedCapacity} />
              <CapacityMetric label="Disponíveis" value={availableCapacity} />
            </dl>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-white/15 pt-4 text-sm">
              <div><p className="text-[13px] text-emerald-100/75">Vencimento contratual</p><p className="mt-1 font-semibold tabular-nums">{dueDate ?? 'Não informado'}</p></div>
              <p className="text-sm text-emerald-100/85">O plano e o vencimento original permanecem iguais.</p>
            </div>
          </section>

          <section aria-label="Quantidade de licenças" className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200/70 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-4"><div><h3 className="text-lg font-bold text-slate-950">Licenças adicionais</h3><p className="mt-1 text-sm text-slate-600">Escolha quantas licenças deseja adicionar.</p></div>
              <div className="flex h-12 items-center gap-2 rounded-xl bg-slate-100 p-1">
                <button type="button" aria-label="Diminuir licenças adicionais" disabled={!canDecrement} onClick={() => onQuantityChange?.(quantity - 1)} className="flex h-10 w-10 items-center justify-center rounded-lg bg-white text-slate-700 shadow-sm transition-colors hover:text-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:cursor-not-allowed disabled:opacity-40"><Minus className="h-4 w-4" aria-hidden="true" /></button>
                <input aria-label="Quantidade de licenças adicionais" name="additional-license-count" type="number" min={1} max={maxAdditionalQuantity} step={1} readOnly value={quantity} className="w-16 border-0 bg-transparent text-center text-2xl font-bold tabular-nums text-slate-950 outline-none" />
                <button type="button" aria-label="Aumentar licenças adicionais" disabled={!canIncrement} onClick={() => onQuantityChange?.(quantity + 1)} className="flex h-10 w-10 items-center justify-center rounded-lg bg-white text-slate-700 shadow-sm transition-colors hover:text-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:cursor-not-allowed disabled:opacity-40"><Plus className="h-4 w-4" aria-hidden="true" /></button>
              </div>
            </div>
            <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-100 pt-4">
              <QuoteFact label="Capacidade atual" value={currentCapacity === null ? 'Não informada' : String(currentCapacity)} />
              <QuoteFact label="Após expansão" value={resultingCapacity === null ? 'Será informada na cotação' : quote ? String(resultingCapacity) : `${resultingCapacity} · projeção`} />
            </dl>
          </section>
        </div>

        <aside aria-label="Resumo financeiro da contratação" className="min-w-0 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200/70 lg:sticky lg:top-0 sm:p-6">
          <h3 className="text-lg font-bold text-slate-950">Resumo da expansão</h3>
          <p className="mt-1 text-sm text-slate-600">Valor proporcional ao período restante do contrato.</p>
          <dl className="mt-5 border-b border-slate-100 pb-5">
            <dt className="text-sm font-medium text-slate-500">Valor adicional a pagar</dt>
            <dd className="mt-1 text-[2rem] font-bold tabular-nums tracking-tight text-slate-950 sm:text-[2.125rem]">{quote ? amountDue ?? 'Não informado' : 'Após o cálculo'}</dd>
          </dl>
          {quote ? <dl className="grid grid-cols-2 gap-x-5 gap-y-5 py-5">
            <QuoteFact label="Valor unitário mensal" value={unitAmount ?? 'Não informado'} />
            <QuoteFact label="Período restante" value={`${quote.remainingDays} de ${quote.periodDays} dias`} />
            <QuoteFact label="Equivalente mensal adicional" value={monthlyIncrease ?? 'Não informado'} />
            <QuoteFact label="Vencimento original" value={formatCivilBillingDate(quote.dueOn) ?? 'Não informado'} />
          </dl> : <div className="py-5 text-sm text-slate-500">O valor unitário, o período restante e o total serão exibidos após o cálculo oficial.</div>}
          <p className="border-t border-slate-100 pt-4 text-sm leading-5 text-slate-600">Calcular a expansão não gera cobrança. As novas licenças ficam disponíveis após a confirmação do pagamento.</p>

          {canChooseMethod && <div className="mt-5 border-t border-slate-100 pt-5">
            <fieldset role="radiogroup" aria-labelledby="additional-license-payment-method-label" className="grid gap-2.5">
              <legend id="additional-license-payment-method-label" className="mb-2 text-sm font-semibold text-slate-900">Forma de pagamento</legend>
              {methods.map((method) => {
                const isPix = method === 'PIX';
                const title = isPix ? 'PIX' : 'Cartão de crédito';
                const description = isPix ? 'Pagamento à vista' : 'Pagamento com cartão';
                const Icon = isPix ? QrCode : CreditCard;
                return <label key={method} className="relative block cursor-pointer rounded-xl focus-within:outline-none">
                  <input type="radio" name="additional-license-payment-method" value={method} checked={selectedMethod === method} onChange={() => setSelectedMethod(method)} aria-label={`${title}. ${description}.`} className="peer sr-only" />
                  <span className="flex min-h-[76px] items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 pr-12 transition-colors hover:border-emerald-300 peer-checked:border-emerald-600 peer-checked:bg-emerald-50 peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-500 peer-focus-visible:ring-offset-2">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 transition-colors peer-checked:bg-emerald-100 peer-checked:text-emerald-800"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                    <span className="min-w-0"><span className="block text-sm font-bold text-slate-900">{title}</span><span className="mt-0.5 block text-sm text-slate-600">{description}</span></span>
                  </span>
                  <span className="pointer-events-none absolute right-4 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full border border-slate-300 bg-white text-transparent transition-colors peer-checked:border-emerald-700 peer-checked:bg-emerald-700 peer-checked:text-white"><Check className="h-3.5 w-3.5" aria-hidden="true" /></span>
                </label>;
              })}
              {methods.length === 0 && <p className="text-sm text-slate-500">Nenhuma forma de pagamento está disponível para esta contratação.</p>}
            </fieldset>
          </div>}
          {!canChooseMethod && expansion?.paymentMethod && <div className="mt-5 border-t border-slate-100 pt-5"><p className="text-[13px] text-slate-500">Forma de pagamento</p><p className="mt-1 text-sm font-semibold text-slate-800">{expansion.paymentMethod === 'PIX' ? 'PIX' : 'Cartão de crédito'}</p></div>}

          {expansion?.paymentMethod === 'PIX' && expansion.pix && state.kind === 'payment_pending' && <section aria-label="Pagamento por PIX" className="mt-5 border-t border-slate-100 pt-5"><h4 className="text-base font-semibold text-slate-950">Pague com PIX</h4><div className="mt-3 flex flex-wrap items-start gap-4">{expansion.pix.encodedImage && <img src={expansion.pix.encodedImage.startsWith('data:image/') ? expansion.pix.encodedImage : `data:image/png;base64,${expansion.pix.encodedImage}`} alt="QR Code PIX para pagamento das licenças" className="h-36 w-36 rounded-xl border border-slate-200 bg-white p-2 object-contain" />}<div className="min-w-0 flex-1">{expansion.pix.payload && <label className="grid gap-1.5 text-[13px] font-semibold text-slate-600">Código copia e cola<input readOnly value={expansion.pix.payload} className="min-h-11 min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-normal" /></label>}<p className="mt-2 text-sm text-slate-500">Válido até {formatBillingInstant(expansion.pix.expiresAt) ?? 'horário não informado'}.</p></div></div></section>}
          {state.kind === 'payment_unknown' && <p role="status" className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">A consulta está sendo repetida para esta mesma expansão. Não gere outro pagamento.</p>}
          {state.kind === 'communication_error' && (state.expansion || state.quote) && <button type="button" onClick={onRefreshStatus} className="mt-4 min-h-11 rounded-lg px-3 text-sm font-semibold text-slate-700 underline">Atualizar situação</button>}
          {statusError && <p role="status" className="mt-3 text-sm text-amber-900">{statusError}</p>}
        </aside>
      </div>
    </div>

    <footer className="grid shrink-0 gap-3 border-t border-slate-200 bg-white px-5 py-4 sm:px-7 lg:grid-cols-[minmax(0,1.5fr)_minmax(20rem,1fr)] lg:items-center">
      <div className="flex flex-col gap-2 lg:items-start">
        <a href="https://api.whatsapp.com/send?phone=5567998190294&text=Ol%C3%A1%2C%20preciso%20de%20ajuda%20para%20adicionar%20licen%C3%A7as." target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">Falar com a equipe Ceruti</a>
        {(state.kind === 'payment_pending' || state.kind === 'payment_unknown') && <CancellationControls canCancelCharge={canCancelCharge} phase={cancellationPhase} feedback={cancellationFeedback} onBegin={onBeginCancelCharge} onKeep={onKeepCharge} onConfirm={onConfirmCancelCharge} />}
      </div>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
        {state.kind === 'applied' ? <button type="button" onClick={onManageTeam} disabled={!onManageTeam} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-50">Gerenciar equipe<ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
          : state.kind === 'quote_valid' ? <button type="button" disabled={!onContinueToConfirmation || !selectedMethod || methods.length === 0} onClick={() => selectedMethod && onContinueToConfirmation?.(selectedMethod)} className="min-h-11 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">Continuar para confirmação</button>
              : state.kind === 'payment_pending' || state.kind === 'payment_unknown' || state.kind === 'expansion_processing' || state.kind === 'refund_pending' || state.kind === 'chargeback' || state.kind === 'capacity_review_required' ? <button type="button" onClick={onRefreshStatus} className="min-h-11 rounded-xl border border-slate-300 px-4 text-sm font-bold text-slate-700">Atualizar situação</button>
                : state.kind === 'communication_error' && (state.quote || state.expansion) ? <button type="button" onClick={onRefreshStatus} className="min-h-11 rounded-xl border border-slate-300 px-4 text-sm font-bold text-slate-700">Atualizar situação</button>
                  : <button type="button" disabled={!canRequestQuote || quoteBusy || confirmationBusy} onClick={onRequestQuote} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">{quoteBusy && <RefreshCw className={`h-4 w-4 ${reduceMotion ? '' : 'animate-spin'}`} aria-hidden="true" />}Calcular valor da expansão</button>}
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
  const queryKey = dashboardKeys.billingSummary(organizationId);
  const snapshot = useSyncExternalStore(
    dashboardDataCache.subscribe,
    () => dashboardDataCache.getSnapshot<DashboardBillingSummary>(queryKey),
    () => dashboardDataCache.getSnapshot<DashboardBillingSummary>(queryKey),
  );
  const [flowState, setFlowState] = useState<AdditionalLicensePurchaseState>({ kind: 'quote_unavailable', quantity: 1 });
  const flowStateRef = useRef(flowState);
  flowStateRef.current = flowState;
  const [quantity, setQuantity] = useState(1);
  const [statusError, setStatusError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [cancellationPhase, setCancellationPhase] = useState<'idle' | 'confirm' | 'submitting' | 'reconciling'>('idle');
  const [cancellationFeedback, setCancellationFeedback] = useState('');
  const [cancellationForbidden, setCancellationForbidden] = useState(false);
  const idemRef = useRef<{ signature: string; key: string } | null>(null);
  const guardRef = useRef(createSubmissionGuard());
  const pollStartedAtRef = useRef(0);
  const appliedIdRef = useRef<string | null>(null);
  const statusRequestInFlightRef = useRef(false);
  const cancellationInFlightRef = useRef(false);
  const cancellationAbortRef = useRef<AbortController | null>(null);
  const cancellationTimerRef = useRef<number | null>(null);
  const cancellationAttemptsRef = useRef(0);
  const organizationContextRef = useRef(organizationId);
  const lastOpenRef = useRef(false);
  const reducedMotion = useReducedMotion();

  const launchPaymentMethods = seatExpansionPaymentMethods(enabled);
  const currentContractedSeats = snapshot.data ? billingSeatCount(snapshot.data.seats.contracted) : null;
  const maximumAdditionalSeats = currentContractedSeats === null ? 500 : Math.max(0, 500 - currentContractedSeats);

  useEffect(() => {
    if (organizationContextRef.current === organizationId) return;
    organizationContextRef.current = organizationId;
    setFlowState({ kind: 'quote_unavailable', quantity: 1 });
    setQuantity(1);
    setStatusError('');
    setSubmitting(false);
    setCancellationPhase('idle');
    setCancellationFeedback('');
    setCancellationForbidden(false);
    cancellationAbortRef.current?.abort();
    cancellationAbortRef.current = null;
    if (cancellationTimerRef.current !== null) window.clearTimeout(cancellationTimerRef.current);
    cancellationTimerRef.current = null;
    cancellationInFlightRef.current = false;
    cancellationAttemptsRef.current = 0;
    idemRef.current = null;
    appliedIdRef.current = null;
    pollStartedAtRef.current = 0;
  }, [organizationId]);

  useEffect(() => {
    if (open) return undefined;
    cancellationAbortRef.current?.abort();
    if (cancellationTimerRef.current !== null) window.clearTimeout(cancellationTimerRef.current);
    cancellationTimerRef.current = null;
    cancellationInFlightRef.current = false;
    setCancellationPhase('idle');
    return undefined;
  }, [open]);

  useEffect(() => () => {
    cancellationAbortRef.current?.abort();
    if (cancellationTimerRef.current !== null) window.clearTimeout(cancellationTimerRef.current);
  }, []);

  useEffect(() => {
    if (!open || !canManageBilling || !organizationId || !accessToken) return undefined;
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
    if (!quote || quote.organizationId !== organizationId || statusRequestInFlightRef.current) return;
    statusRequestInFlightRef.current = true;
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
    } finally {
      statusRequestInFlightRef.current = false;
    }
  }, [accessToken, flowState, organizationId]);

  const beginCancelCharge = () => {
    const current = flowStateRef.current;
    if (!canManageBilling || cancellationForbidden || cancellationInFlightRef.current || !('expansion' in current) || !canCancelSeatExpansion(current.expansion)) return;
    setCancellationFeedback('');
    setCancellationPhase('confirm');
  };

  const keepCharge = () => {
    if (cancellationInFlightRef.current) return;
    setCancellationPhase('idle');
    setCancellationFeedback('');
  };

  const confirmCancelCharge = async () => {
    const current = flowStateRef.current;
    if (cancellationInFlightRef.current || cancellationPhase !== 'confirm' || !canManageBilling || !('expansion' in current)) return;
    const target = current.expansion;
    if (target.organizationId !== organizationId || !canCancelSeatExpansion(target)) return;
    cancellationInFlightRef.current = true;
    cancellationAttemptsRef.current = 0;
    const controller = new AbortController();
    cancellationAbortRef.current = controller;
    const stillCurrent = () => open && organizationContextRef.current === target.organizationId
      && 'expansion' in flowStateRef.current && flowStateRef.current.expansion.id === target.id
      && flowStateRef.current.expansion.organizationId === target.organizationId;
    const applyCanceled = (canceled: DashboardSeatExpansion) => {
      if (!stillCurrent()) return;
      setFlowState(stateForSeatExpansion(canceled));
      setCancellationPhase('idle');
      setCancellationFeedback('');
      invalidateAfterSeatExpansionCanceled(target.organizationId);
    };
    const scheduleReconciliation = (delaySeconds: number) => {
      if (!stillCurrent() || cancellationAttemptsRef.current >= 4) {
        if (stillCurrent()) {
          setCancellationPhase('idle');
          setCancellationFeedback('Ainda não foi possível confirmar o cancelamento. A cobrança pode continuar pagável; atualize a situação ou tente novamente.');
        }
        return;
      }
      cancellationTimerRef.current = window.setTimeout(() => {
        cancellationTimerRef.current = null;
        if (!stillCurrent() || controller.signal.aborted) return;
        cancellationAttemptsRef.current += 1;
        if (cancellationAttemptsRef.current > 4) {
          setCancellationPhase('idle');
          setCancellationFeedback('Ainda não foi possível confirmar o cancelamento. A cobrança pode continuar pagável; atualize a situação ou tente novamente.');
          return;
        }
        if (statusRequestInFlightRef.current) {
          scheduleReconciliation(3);
          return;
        }
        statusRequestInFlightRef.current = true;
        void getDashboardSeatExpansion(accessToken, target.organizationId, target.id, controller.signal).then((latest) => {
          if (!stillCurrent() || latest.organizationId !== target.organizationId || latest.id !== target.id) return;
          setFlowState(stateForSeatExpansion(latest));
          setStatusError('');
          if (latest.cancellation?.state === 'CANCELED') {
            applyCanceled(latest);
            return;
          }
          if (latest.status === 'APPLIED') {
            if (appliedIdRef.current !== latest.id) {
              appliedIdRef.current = latest.id;
              invalidateAfterAdditionalLicenseExpansionApplied(target.organizationId);
            }
            setCancellationPhase('idle');
            setCancellationFeedback('O pagamento já foi confirmado. Não foi possível cancelar esta cobrança.');
            return;
          }
          if (latest.cancellation?.state === 'CANCELLATION_IN_PROGRESS') {
            setCancellationPhase('reconciling');
            setCancellationFeedback('Estamos confirmando o cancelamento da cobrança.');
            scheduleReconciliation(3);
            return;
          }
          setCancellationPhase('idle');
          setCancellationFeedback('A cobrança continua pagável. Você pode tentar cancelar novamente.');
        }).catch(() => {
          if (stillCurrent() && !controller.signal.aborted) scheduleReconciliation(3);
        }).finally(() => { statusRequestInFlightRef.current = false; });
      }, Math.max(1, Math.min(delaySeconds, 30)) * 1000);
    };

    setCancellationPhase('submitting');
    setCancellationFeedback('');
    try {
      const result = await cancelDashboardSeatExpansion(accessToken, target.organizationId, target.id, controller.signal);
      if (!stillCurrent() || result.id !== target.id) return;
      const canceled: DashboardSeatExpansion = {
        ...target,
        status: 'EXPIRED',
        paymentStatus: 'canceled',
        pix: null,
        cancellation: result.cancellation,
      };
      applyCanceled(canceled);
    } catch (error) {
      if (!stillCurrent() || controller.signal.aborted) return;
      const apiError = error as { code?: string; status?: number; statusCode?: number; details?: unknown };
      const statusCode = apiError.statusCode ?? apiError.status;
      const details = apiError.details && typeof apiError.details === 'object' ? apiError.details as { retryAfterSeconds?: number; state?: string } : undefined;
      const code = apiError.code;
      if (statusCode === 401 || statusCode === 403) setCancellationForbidden(true);
      setCancellationPhase('idle');
      setCancellationFeedback(seatExpansionCancellationErrorMessage(code, statusCode));
      if (code === 'SEAT_EXPANSION_ALREADY_APPLIED' || code === 'SEAT_EXPANSION_PAYMENT_ALREADY_CONFIRMED') {
        void refreshStatus();
      } else if (code === 'SEAT_EXPANSION_CANCELLATION_IN_PROGRESS' || code === 'SEAT_EXPANSION_CANCELLATION_RECONCILIATION_REQUIRED' || code === 'SEAT_EXPANSION_PAYMENT_RECONCILIATION_REQUIRED' || statusCode === 503) {
        setCancellationPhase('reconciling');
        setCancellationFeedback(code === 'SEAT_EXPANSION_CANCELLATION_IN_PROGRESS' ? 'Estamos confirmando o cancelamento da cobrança.' : seatExpansionCancellationErrorMessage(code, statusCode));
        scheduleReconciliation(details?.retryAfterSeconds ?? 3);
      }
    } finally {
      cancellationInFlightRef.current = false;
    }
  };

  const requestNewQuote = () => {
    const current = flowStateRef.current;
    if (current.kind !== 'payment_canceled') return;
    setQuantity(1);
    setFlowState({ kind: 'quote_unavailable', quantity: 1 });
    setCancellationPhase('idle');
    setCancellationFeedback('');
    setCancellationForbidden(false);
    idemRef.current = null;
  };

  useEffect(() => {
    const reopened = open && !lastOpenRef.current;
    lastOpenRef.current = open;
    if (!reopened) return;
    const current = flowStateRef.current;
    const currentExpansion = 'expansion' in current ? current.expansion : null;
    if (currentExpansion?.organizationId === organizationId) void refreshStatus();
  }, [open, accessToken, organizationId, refreshStatus]);

  const confirmCheckout = async (paymentMethod: DashboardRecoveryPaymentMethod, creditCard?: DashboardSeatExpansionCardBody, creditCardHolderInfo?: DashboardSeatExpansionHolderBody) => {
    if (flowState.kind !== 'confirmation' || submitting || !canManageBilling) return;
    const quote = flowState.quote;
    if (quote.organizationId !== organizationId) return;
    if (Date.parse(quote.quoteValidUntil) <= Date.now()) {
      setFlowState({ kind: 'quote_expired', quote });
      return;
    }
    if (paymentMethod === 'CREDIT_CARD' && (!launchPaymentMethods.includes('CREDIT_CARD') || !creditCard || !creditCardHolderInfo)) return;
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
    if (!open) return undefined;
    if (!pollableExpansion || pollableExpansion.organizationId !== organizationId || !['CHECKOUT_PENDING', 'PAYMENT_CREATING', 'PAYMENT_PENDING', 'PAYMENT_UNKNOWN'].includes(status ?? '')) {
      pollStartedAtRef.current = 0;
      return undefined;
    }
    if (!pollStartedAtRef.current) pollStartedAtRef.current = Date.now();
    let stopped = false;
    let inFlight = false;
    const timer = window.setInterval(() => {
      if (stopped || inFlight || statusRequestInFlightRef.current || Date.now() - pollStartedAtRef.current > 30 * 60_000) { if (Date.now() - pollStartedAtRef.current > 30 * 60_000) window.clearInterval(timer); return; }
      inFlight = true;
      statusRequestInFlightRef.current = true;
      void getDashboardSeatExpansion(accessToken, organizationId, pollableExpansion.id).then((latest) => {
        if (stopped || latest.organizationId !== organizationId) return;
        setFlowState(stateForSeatExpansion(latest));
        setStatusError('');
        if (latest.status === 'APPLIED' && appliedIdRef.current !== latest.id) {
          appliedIdRef.current = latest.id;
          invalidateAfterAdditionalLicenseExpansionApplied(organizationId);
        }
      }).catch(() => { if (!stopped) setStatusError('A confirmação está demorando. Continuaremos consultando sem gerar outra cobrança.'); }).finally(() => { inFlight = false; statusRequestInFlightRef.current = false; });
    }, 5000);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [accessToken, open, organizationId, pollableExpansion?.id, pollableExpansion?.organizationId, pollableExpansion?.status]);

  useEffect(() => {
    if (flowState.kind !== 'quote_valid') return undefined;
    const quote = flowState.quote;
    const timer = window.setInterval(() => {
      if (Date.parse(quote.quoteValidUntil) <= Date.now()) setFlowState({ kind: 'quote_expired', quote });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [flowState]);

  if (!open || !canManageBilling || !enabled) return null;

  const stateQuote = quoteFromState(flowState);
  const organizationChanged = !!stateQuote && stateQuote.organizationId !== organizationId;
  const visibleFlowState: AdditionalLicensePurchaseState = organizationChanged
    ? { kind: 'quote_unavailable', quantity: 1 }
    : flowState;
  const quoteState: AdditionalLicensePurchaseState = visibleFlowState.kind === 'quote_unavailable' || visibleFlowState.kind === 'quote_loading' || visibleFlowState.kind === 'communication_error'
    ? { ...visibleFlowState, quantity: organizationChanged ? 1 : quantity }
    : visibleFlowState;
  const expansion = 'expansion' in visibleFlowState ? visibleFlowState.expansion : null;

  if (visibleFlowState.kind === 'applied' && expansion) {
    return <AnimatePresence initial={false}>
      <motion.div key={organizationId} initial={reducedMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={reducedMotion ? undefined : { opacity: 0 }}>
        <DashboardModal titleId="additional-license-title" dialogId="additional-license-dialog" initialFocusId="additional-license-close" onClose={onClose} variant="purchase">
          <AppliedExpansionStep expansion={expansion} summary={snapshot.error ? null : snapshot.data} onClose={onClose} onManageTeam={onManageTeam} />
        </DashboardModal>
      </motion.div>
    </AnimatePresence>;
  }

  if (expansion?.paymentMethod === 'PIX' && ['payment_pending', 'payment_unknown', 'expansion_processing'].includes(visibleFlowState.kind)) {
    return <AnimatePresence initial={false}>
      <motion.div key={organizationId} initial={reducedMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={reducedMotion ? undefined : { opacity: 0 }}>
        <DashboardModal titleId="additional-license-title" dialogId="additional-license-dialog" initialFocusId="additional-license-close" onClose={onClose} variant="purchase">
          <PixPaymentStep expansion={expansion} stateKind={visibleFlowState.kind as 'payment_pending' | 'payment_unknown' | 'expansion_processing'} currency={snapshot.data?.pricing.currency ?? 'BRL'} statusError={statusError} onRefreshStatus={() => { void refreshStatus(); }} onClose={onClose} canCancelCharge={canManageBilling && !cancellationForbidden && canCancelSeatExpansion(expansion)} cancellationPhase={cancellationPhase} cancellationFeedback={cancellationFeedback} onBeginCancelCharge={beginCancelCharge} onKeepCharge={keepCharge} onConfirmCancelCharge={() => { void confirmCancelCharge(); }} />
        </DashboardModal>
      </motion.div>
    </AnimatePresence>;
  }

  return <AnimatePresence initial={false}>
    <motion.div key={organizationId} initial={reducedMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={reducedMotion ? undefined : { opacity: 0 }}>
      <DashboardModal titleId="additional-license-title" dialogId="additional-license-dialog" initialFocusId="additional-license-close" onClose={onClose} variant="purchase">
        <AdditionalLicensePurchaseContent
          state={quoteState}
          summary={snapshot.error ? null : snapshot.data}
          maxAdditionalQuantity={maximumAdditionalSeats}
          canRequestQuote={!submitting && maximumAdditionalSeats > 0 && (flowState.kind === 'quote_unavailable' || flowState.kind === 'quote_expired' || flowState.kind === 'payment_failed' || (flowState.kind === 'communication_error' && !flowState.quote && !flowState.expansion))}
          onQuantityChange={(nextQuantity) => {
            const maximum = maximumAdditionalSeats;
            const nextState = changeSeatExpansionQuantity(flowState, nextQuantity, maximum);
            if (nextState) {
              setQuantity(nextState.quantity);
              setFlowState(nextState);
              setStatusError('');
            }
          }}
          onRequestQuote={() => { void requestQuote(); }}
          onContinueToConfirmation={(method) => {
            const quote = quoteFromState(flowState);
            if (flowState.kind === 'quote_valid' && quote) setFlowState({ kind: 'confirmation', quote, selectedPaymentMethod: method });
          }}
          onBackToQuote={() => {
            if (flowState.kind !== 'confirmation') return;
            setFlowState(Date.parse(flowState.quote.quoteValidUntil) <= Date.now()
              ? { kind: 'quote_expired', quote: flowState.quote }
              : { kind: 'quote_valid', quote: flowState.quote });
          }}
          onConfirm={(method, card, holder) => { void confirmCheckout(method, card, holder); }}
          onRefreshStatus={() => { void refreshStatus(); }}
          canCancelCharge={!!expansion && canManageBilling && !cancellationForbidden && canCancelSeatExpansion(expansion)}
          cancellationPhase={cancellationPhase}
          cancellationFeedback={cancellationFeedback}
          onBeginCancelCharge={beginCancelCharge}
          onKeepCharge={keepCharge}
          onConfirmCancelCharge={() => { void confirmCancelCharge(); }}
          onRequestNewQuote={requestNewQuote}
          allowedPaymentMethods={launchPaymentMethods}
          statusError={statusError}
          onManageTeam={onManageTeam}
          onClose={onClose}
        />
      </DashboardModal>
    </motion.div>
  </AnimatePresence>;
}
