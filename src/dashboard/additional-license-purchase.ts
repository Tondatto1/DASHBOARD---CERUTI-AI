import { dashboardSeatExpansion, type DashboardSeatExpansion, type DashboardSeatExpansionStatus } from '../auth/api';
import { invalidateDashboardQueries } from './events';
import { dashboardKeys } from './keys';

export type AdditionalLicenseQuote = Pick<DashboardSeatExpansion,
  'id' | 'organizationId' | 'plan' | 'currentSeats' | 'additionalSeats' | 'seatsAfterPayment' | 'unitMonthlyPrice'
  | 'remainingDays' | 'periodDays' | 'additionalAmount' | 'additionalMonthlyEquivalent' | 'dueOn' | 'quoteValidUntil' | 'status'>;

export type AdditionalLicensePurchaseState =
  | { kind: 'quote_unavailable'; quantity: number }
  | { kind: 'quote_loading'; quantity: number }
  | { kind: 'quote_valid'; quote: AdditionalLicenseQuote }
  | { kind: 'quote_expired'; quote: AdditionalLicenseQuote }
  | { kind: 'confirmation'; quote: AdditionalLicenseQuote; selectedPaymentMethod: 'PIX' | 'CREDIT_CARD' }
  | { kind: 'checkout_loading'; quote: AdditionalLicenseQuote }
  | { kind: 'payment_pending' | 'payment_unknown' | 'payment_failed' | 'expansion_processing' | 'payment_canceled' | 'applied' | 'refund_pending' | 'refunded' | 'chargeback' | 'capacity_review_required'; expansion: DashboardSeatExpansion }
  | { kind: 'communication_error'; quantity: number; message: string; quote?: AdditionalLicenseQuote; expansion?: DashboardSeatExpansion };

export function parseSeatExpansionRecord(value: unknown) {
  return dashboardSeatExpansion(value);
}

export function isSeatExpansionFeatureEnabled(env: Record<string, string | undefined>) {
  const deployEnvironment = env.VITE_DEPLOY_ENV === undefined
    ? 'production'
    : env.VITE_DEPLOY_ENV.trim().toLowerCase();
  const featureEnabled = env.VITE_BILLING_SEAT_EXPANSION_ENABLED === undefined
    ? true
    : env.VITE_BILLING_SEAT_EXPANSION_ENABLED.trim().toLowerCase() === 'true';

  return (deployEnvironment === 'production' || deployEnvironment === 'staging') && featureEnabled;
}

export function seatExpansionPaymentMethods(expansionEnabled: boolean): Array<'PIX' | 'CREDIT_CARD'> {
  if (!expansionEnabled) return [];
  return ['PIX', 'CREDIT_CARD'];
}

export function canCancelSeatExpansion(expansion: DashboardSeatExpansion) {
  if (expansion.cancellation?.state === 'CANCELED' || expansion.cancellation?.state === 'CANCELLATION_IN_PROGRESS') return false;
  if (expansion.status === 'PAYMENT_UNKNOWN') return true;
  if (expansion.status !== 'PAYMENT_PENDING') return false;
  const paymentStatus = expansion.paymentStatus?.trim().toLowerCase();
  return paymentStatus === undefined || paymentStatus === null || paymentStatus === '' || paymentStatus === 'pending' || paymentStatus === 'overdue';
}

export function seatExpansionCancellationErrorMessage(code: string | undefined, statusCode?: number) {
  const messages: Record<string, string> = {
    SEAT_EXPANSION_PAYMENT_ALREADY_CONFIRMED: 'O pagamento já foi confirmado. Não foi possível cancelar esta cobrança.',
    SEAT_EXPANSION_ALREADY_APPLIED: 'A expansão já foi aplicada. Estamos atualizando a capacidade da equipe.',
    SEAT_EXPANSION_CANCELLATION_IN_PROGRESS: 'Estamos confirmando o cancelamento da cobrança.',
    SEAT_EXPANSION_CANCELLATION_NOT_CONFIRMED: 'A cobrança continua pagável. Você pode tentar cancelar novamente.',
    SEAT_EXPANSION_CANCELLATION_RECONCILIATION_REQUIRED: 'O resultado ainda é incerto. Atualizaremos a situação antes de permitir outra tentativa.',
    SEAT_EXPANSION_PAYMENT_RECONCILIATION_REQUIRED: 'Não foi possível confirmar a cobrança com segurança. Atualize a situação antes de tentar novamente.',
    SEAT_EXPANSION_NOT_CANCELLABLE: 'Esta cobrança não pode ser cancelada neste estado.',
    SEAT_EXPANSION_PROVIDER_STATE_NOT_CANCELLABLE: 'O provedor ainda não confirmou que esta cobrança pode ser cancelada.',
    SEAT_EXPANSION_ENVIRONMENT_MISMATCH: 'A cobrança não pertence ao ambiente financeiro ativo. Fale com a equipe Ceruti.',
    SEAT_EXPANSION_NOT_FOUND: 'Esta expansão não foi encontrada nesta organização. Atualize os dados antes de continuar.',
  };
  if (statusCode === 401) return 'Sua sessão expirou. Atualize a página e confirme a situação da cobrança.';
  if (statusCode === 403) return 'Sua autorização para gerenciar o billing mudou. Atualize a página para conferir o acesso.';
  if (code && messages[code]) return messages[code];
  if (statusCode === 400) return 'Não foi possível validar a solicitação. Atualize a situação e tente novamente.';
  if (statusCode === 404) return 'A expansão não foi encontrada nesta organização. Atualize os dados antes de continuar.';
  if (statusCode === 409) return 'A cobrança mudou de estado e não pôde ser cancelada. Atualize a situação.';
  if (statusCode === 503) return 'O resultado ainda é incerto. Atualize a situação antes de tentar novamente.';
  return 'Não foi possível confirmar o cancelamento. A cobrança continua vinculada à mesma expansão.';
}

export function seatExpansionErrorMessage(code: string | undefined, statusCode?: number, phase: 'quote' | 'checkout' | 'status' = 'checkout') {
  const messages: Record<string, string> = {
    INVALID_ADDITIONAL_SEAT_COUNT: 'A quantidade deve ser um número inteiro válido e respeitar o limite total de 500 licenças.',
    SEAT_EXPANSION_CONTRACT_NOT_ELIGIBLE: 'Este contrato não está ativo ou não possui período pago restante para expansão.',
    SEAT_EXPANSION_CAPACITY_REVIEW_REQUIRED: 'A capacidade atual precisa ser reconciliada antes de contratar novas licenças.',
    SEAT_EXPANSION_PRICE_REVIEW_REQUIRED: 'O preço original deste contrato precisa de validação financeira antes da cotação.',
    SEAT_EXPANSION_AMOUNT_BELOW_MINIMUM: 'O valor proporcional ficou abaixo do mínimo de cobrança. Fale com a equipe Ceruti.',
    SEAT_EXPANSION_QUOTE_NOT_FOUND: 'A cotação não foi encontrada nesta organização. Solicite uma nova cotação.',
    SEAT_EXPANSION_QUOTE_UNAVAILABLE: 'Esta cotação já foi utilizada ou não está mais disponível. Solicite outra cotação.',
    SEAT_EXPANSION_QUOTE_EXPIRED: 'A cotação expirou. Solicite uma nova cotação antes de continuar.',
    SEAT_EXPANSION_CONTRACT_CHANGED: 'O contrato mudou depois da cotação. Atualize a cotação antes de continuar.',
    SEAT_EXPANSION_PAYMENT_OUTCOME_UNCERTAIN: 'O resultado do pagamento ainda é incerto. Consulte o status desta mesma expansão; não pague novamente.',
    SEAT_EXPANSION_CHECKOUT_IN_PROGRESS: 'Este pagamento já está sendo processado. Consulte o status desta mesma expansão.',
    SEAT_EXPANSION_PAYMENT_CONFLICT: 'Já existe outro pagamento associado a esta expansão. Fale com a equipe Ceruti antes de tentar novamente.',
    SEAT_EXPANSION_NOT_FOUND: 'Não foi possível localizar esta expansão nesta organização. Fale com a equipe Ceruti antes de iniciar outra cobrança.',
    PAYMENT_METHOD_NOT_AVAILABLE: 'Este meio de pagamento não está disponível para a expansão. Atualize a cotação e escolha outro.',
    CREDIT_CARD_DATA_REQUIRED: 'Confira os dados obrigatórios do cartão e do titular.',
    IDEMPOTENCY_KEY_REQUIRED: 'Não foi possível validar a identificação desta tentativa. Atualize o status antes de continuar.',
    IDEMPOTENCY_CONFLICT: 'Esta tentativa já está vinculada a outra operação. Não inicie uma nova cobrança.',
    ASAAS_CUSTOMER_DOCUMENT_REQUIRED: 'Os dados de cobrança da organização precisam ser atualizados pela equipe Ceruti.',
    INTERNAL_ERROR: 'O serviço financeiro não conseguiu concluir a operação. Consulte o status antes de tentar novamente.',
  };
  if (statusCode === 401 || statusCode === 403) return 'Sua autorização mudou ou expirou. Atualize a sessão; nenhuma nova cobrança deve ser iniciada sem confirmar o status.';
  if (statusCode === 404 && phase === 'status') return 'Esta expansão não foi encontrada para a organização selecionada. Fale com a equipe Ceruti antes de iniciar outra cobrança.';
  if (code && messages[code]) return messages[code];
  if (phase === 'quote') return 'Não foi possível obter a cotação. Nenhuma cobrança foi iniciada; tente novamente mais tarde.';
  if (phase === 'status') return 'Não foi possível atualizar o status. A operação continua vinculada à mesma expansão; não inicie outro pagamento.';
  return 'Não foi possível iniciar o pagamento. Confira o status desta tentativa antes de continuar.';
}

export function additionalLicenseExpansionInvalidationKeys(organizationId: string): readonly (readonly unknown[])[] {
  const id = organizationId.trim();
  if (!id) return [];
  return [
    ['dashboard', id, 'billing'],
    dashboardKeys.capacity(id),
    dashboardKeys.teamCapacity(id),
    dashboardKeys.team(id),
    dashboardKeys.overview(id),
    dashboardKeys.monitoring(id),
  ];
}

/** Apply only after the status endpoint confirms APPLIED. */
export function invalidateAfterAdditionalLicenseExpansionApplied(organizationId: string) {
  if (!organizationId.trim()) return;
  invalidateDashboardQueries(organizationId, ['overview', 'team', 'monitoring', 'billing'], 'CAPACITY_CHANGED');
}

/** Refresh financial history only after the cancellation endpoint confirms it. */
export function invalidateAfterSeatExpansionCanceled(organizationId: string) {
  if (!organizationId.trim()) return;
  invalidateDashboardQueries(organizationId, ['billing'], 'BILLING_PAYMENT_CHANGED');
}

export function getSeatExpansionIdempotencyKey(
  current: { signature: string; key: string } | null,
  organizationId: string,
  quoteId: string,
  paymentMethod: 'PIX' | 'CREDIT_CARD',
  createKey: () => string = () => `seat-expansion-${crypto.randomUUID()}`,
) {
  const signature = `${organizationId}:${quoteId}:${paymentMethod}`;
  return current?.signature === signature ? current : { signature, key: createKey() };
}

export function stateForSeatExpansion(expansion: DashboardSeatExpansion, now = Date.now()): AdditionalLicensePurchaseState {
  const quote: AdditionalLicenseQuote = {
    id: expansion.id, organizationId: expansion.organizationId, plan: expansion.plan,
    currentSeats: expansion.currentSeats, additionalSeats: expansion.additionalSeats, seatsAfterPayment: expansion.seatsAfterPayment,
    unitMonthlyPrice: expansion.unitMonthlyPrice, remainingDays: expansion.remainingDays, periodDays: expansion.periodDays,
    additionalAmount: expansion.additionalAmount, additionalMonthlyEquivalent: expansion.additionalMonthlyEquivalent,
    dueOn: expansion.dueOn, quoteValidUntil: expansion.quoteValidUntil, status: expansion.status,
  };
  if (expansion.status === 'EXPIRED' && expansion.cancellation?.state === 'CANCELED') {
    return { kind: 'payment_canceled', expansion };
  }
  const kindByStatus: Partial<Record<DashboardSeatExpansionStatus, Extract<AdditionalLicensePurchaseState, { expansion: DashboardSeatExpansion }>['kind']>> = {
    CHECKOUT_PENDING: 'expansion_processing', PAYMENT_CREATING: 'expansion_processing', PAYMENT_PENDING: 'payment_pending',
    PAYMENT_UNKNOWN: 'payment_unknown', PAYMENT_FAILED: 'payment_failed', APPLIED: 'applied', REFUND_PENDING: 'refund_pending',
    REFUNDED: 'refunded', CHARGEBACK: 'chargeback', CAPACITY_REVIEW_REQUIRED: 'capacity_review_required',
  };
  const terminalKind = kindByStatus[expansion.status];
  if (terminalKind) return { kind: terminalKind, expansion };
  if (expansion.status === 'EXPIRED' || Date.parse(expansion.quoteValidUntil) <= now) return { kind: 'quote_expired', quote };
  return { kind: 'quote_valid', quote };
}

export function canEditSeatExpansionQuantity(state: AdditionalLicensePurchaseState) {
  return state.kind === 'quote_unavailable'
    || state.kind === 'quote_valid'
    || state.kind === 'quote_expired'
    || state.kind === 'payment_failed'
    || (state.kind === 'communication_error' && !state.quote && !state.expansion);
}

/** A quantity change invalidates any quote without touching pending or uncertain payments. */
export function changeSeatExpansionQuantity(state: AdditionalLicensePurchaseState, quantity: number, maximum: number) {
  if (!canEditSeatExpansionQuantity(state) || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > maximum) return null;
  return { kind: 'quote_unavailable', quantity } as const;
}

export function createSubmissionGuard() {
  let pending = false;
  return async function runOnce<T>(operation: () => Promise<T>): Promise<T | null> {
    if (pending) return null;
    pending = true;
    try { return await operation(); } finally { pending = false; }
  };
}

export async function copySeatExpansionPixCode(payload: string, writeText: (text: string) => Promise<void>) {
  if (!payload.trim()) return false;
  try {
    await writeText(payload);
    return true;
  } catch {
    return false;
  }
}
