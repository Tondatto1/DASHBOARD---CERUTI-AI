import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { test } from 'node:test';
import {
  canCancelSeatExpansion,
  createSubmissionGuard,
  changeSeatExpansionQuantity,
  copySeatExpansionPixCode,
  getSeatExpansionIdempotencyKey,
  invalidateAfterAdditionalLicenseExpansionApplied,
  invalidateAfterSeatExpansionCanceled,
  isSeatExpansionFeatureEnabled,
  seatExpansionPaymentMethods,
  parseSeatExpansionRecord,
  seatExpansionCancellationErrorMessage,
  stateForSeatExpansion,
  type AdditionalLicenseQuote,
  type AdditionalLicensePurchaseState,
} from '../src/dashboard/additional-license-purchase.ts';
import { AdditionalLicensePurchaseContent } from '../src/components/AdditionalLicensePurchaseDialog.tsx';
import { additionalLicenseExpansionInvalidationKeys } from '../src/dashboard/additional-license-purchase.ts';
import { ApiError } from '../src/auth/api.ts';
import { subscribeDashboardInvalidation } from '../src/dashboard/events.ts';
import { createLocalApiProxy } from '../src/config/apiProxy.ts';

const expansionFixture = {
  id: '9cbb34bd-1c35-4781-baa9-7062eba443a0', organizationId: 'org-a', contractId: 'contract-a',
  plan: 'semiannual', currentSeats: 5, additionalSeats: 2, seatsAfterPayment: 7,
  unitMonthlyPrice: '47.0000', periodStartsOn: '2026-06-01', periodEndsOn: '2026-12-31',
  remainingDays: 90, periodDays: 213, additionalAmount: '188.31', additionalMonthlyEquivalent: '94.00',
  dueOn: '2026-12-31', quoteValidUntil: '2026-12-04T18:00:00.000Z', contractVersion: 4,
  status: 'QUOTED', paymentMethod: null, paymentStatus: null, orderId: null, paymentId: null,
  invoiceUrl: null, pix: null, appliedAt: null, capacityReviewRequired: false,
} as const;
const quote: AdditionalLicenseQuote = {
  id: expansionFixture.id, organizationId: expansionFixture.organizationId, plan: expansionFixture.plan,
  currentSeats: expansionFixture.currentSeats, additionalSeats: expansionFixture.additionalSeats,
  seatsAfterPayment: expansionFixture.seatsAfterPayment, unitMonthlyPrice: expansionFixture.unitMonthlyPrice,
  remainingDays: expansionFixture.remainingDays, periodDays: expansionFixture.periodDays,
  additionalAmount: expansionFixture.additionalAmount, additionalMonthlyEquivalent: expansionFixture.additionalMonthlyEquivalent,
  dueOn: expansionFixture.dueOn, quoteValidUntil: expansionFixture.quoteValidUntil, status: expansionFixture.status,
};

const quoteState: AdditionalLicensePurchaseState = { kind: 'quote_valid', quote };

function render(state: AdditionalLicensePurchaseState, allowedPaymentMethods?: Array<'PIX' | 'CREDIT_CARD'>, extraProps: Record<string, unknown> = {}) {
  return renderToStaticMarkup(createElement(AdditionalLicensePurchaseContent, {
    state,
    canRequestQuote: false,
    allowedPaymentMethods,
    ...extraProps,
  }));
}

test('dialog presents authoritative quote values, capacity, remaining term, due date, and authorized methods', () => {
  const html = render(quoteState, ['PIX', 'CREDIT_CARD']);
  for (const value of ['Plano atual', 'Semestral', 'Contratadas', '5', 'Após expansão', '7', '90 de 213 dias', 'R$ 47,00', 'R$ 188,31', 'R$ 94,00', 'Vencimento contratual', 'PIX', 'Cartão de crédito']) {
    assert.ok(html.includes(value), `expected quote field: ${value}`);
  }
  assert.match(html, /Cotação válida/u);
});

test('eligible payment methods are displayed as fully visible accessible radio cards', () => {
  const html = render(quoteState, ['PIX', 'CREDIT_CARD']);
  assert.match(html, /role="radiogroup"/u);
  assert.match(html, /type="radio"[^>]*value="PIX"/u);
  assert.match(html, /type="radio"[^>]*value="CREDIT_CARD"/u);
  assert.match(html, /Pagamento à vista/u);
  assert.match(html, /Pagamento com cartão/u);
  assert.doesNotMatch(html, /<select[^>]*additional-license-payment-method/u);
});

test('PIX and credit card are enabled by default whenever seat expansion is enabled', () => {
  assert.deepEqual(seatExpansionPaymentMethods(true), ['PIX', 'CREDIT_CARD']);
  assert.deepEqual(seatExpansionPaymentMethods(false), []);
  const dialogSource = readFileSync(new URL('../src/components/AdditionalLicensePurchaseDialog.tsx', import.meta.url), 'utf8');
  const envExample = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
  assert.doesNotMatch(dialogSource, /VITE_BILLING_SEAT_EXPANSION_CARD_ENABLED/u);
  assert.doesNotMatch(envExample, /VITE_BILLING_SEAT_EXPANSION_CARD_ENABLED/u);
});

test('card checkout status never displays PIX-only payment instructions or QR code', () => {
  const html = render({ kind: 'payment_pending', expansion: {
    ...expansionFixture,
    status: 'PAYMENT_PENDING',
    paymentMethod: 'CREDIT_CARD',
    pix: { payload: 'must-not-be-shown', encodedImage: 'data:image/png;base64,cGl4', expiresAt: '2027-12-07T23:59:00.000Z' },
  } });
  assert.match(html, /Pagamento pendente/u);
  assert.doesNotMatch(html, /Pague com PIX|QR Code PIX|Código copia e cola|must-not-be-shown/u);
});

test('quote selection has no fabricated financial outcome', () => {
  const html = render({ kind: 'quote_unavailable', quantity: 1 });
  assert.match(html, /Calcule o valor da expansão/u);
  assert.match(html, /Calcular valor da expansão/u);
  assert.match(html, /não gera cobrança/u);
  assert.match(html, /disabled=""/u);
  assert.doesNotMatch(html, /Billing API/u);
  assert.doesNotMatch(html, /Pagamento aprovado|licenças estão disponíveis/u);
});

test('expansion dialog uses a responsive two-column purchase layout with a sticky financial summary', () => {
  const html = render(quoteState, ['PIX']);
  const dialog = readFileSync(new URL('../src/components/AdditionalLicensePurchaseDialog.tsx', import.meta.url), 'utf8');
  assert.match(html, /lg:grid-cols-\[minmax\(0,1\.5fr\)_minmax\(20rem,1fr\)\]/u);
  assert.match(html, /lg:sticky/u);
  assert.match(html, /text-\[1\.75rem\]/u);
  assert.match(html, /text-\[2\.125rem\]/u);
  assert.match(html, /proporcional ao período restante/u);
  assert.match(html, /p-6/u);
  assert.doesNotMatch(html, /rounded-xl bg-white\/80/u);
  assert.match(dialog, /initialFocusId="additional-license-close"/u);
});

test('each quote and payment outcome has a distinct presentation and only applied expansion shows success', () => {
  const states: Array<[AdditionalLicensePurchaseState, string]> = [
    [{ kind: 'quote_loading', quantity: 2 }, 'Calculando o valor da expansão'],
    [quoteState, 'Cotação válida'],
    [{ kind: 'quote_expired', quote }, 'Cotação expirada'],
    [{ kind: 'confirmation', quote, selectedPaymentMethod: 'PIX' }, 'Confirme a contratação'],
    [{ kind: 'payment_pending', expansion: { ...expansionFixture, status: 'PAYMENT_PENDING' } }, 'Pagamento pendente'],
    [{ kind: 'payment_unknown', expansion: { ...expansionFixture, status: 'PAYMENT_UNKNOWN' } }, 'Confirmação do pagamento em andamento'],
    [{ kind: 'payment_failed', expansion: { ...expansionFixture, status: 'PAYMENT_FAILED' } }, 'Pagamento não aprovado'],
    [{ kind: 'expansion_processing', expansion: { ...expansionFixture, status: 'CHECKOUT_PENDING' } }, 'Preparando o pagamento'],
    [{ kind: 'refund_pending', expansion: { ...expansionFixture, status: 'REFUND_PENDING' } }, 'Pagamento em análise de estorno'],
    [{ kind: 'refunded', expansion: { ...expansionFixture, status: 'REFUNDED' } }, 'Pagamento estornado'],
    [{ kind: 'chargeback', expansion: { ...expansionFixture, status: 'CHARGEBACK' } }, 'Pagamento contestado'],
    [{ kind: 'capacity_review_required', expansion: { ...expansionFixture, status: 'CAPACITY_REVIEW_REQUIRED' } }, 'Capacidade em revisão'],
    [{ kind: 'communication_error', quantity: 2, message: 'Não foi possível atualizar a cotação' }, 'Não foi possível atualizar a cotação'],
  ];
  for (const [state, label] of states) assert.match(render(state), new RegExp(label, 'u'));
  for (const [state] of states) assert.doesNotMatch(render(state), /Suas novas licenças estão disponíveis/u);
  const applied = render({ kind: 'applied', expansion: { ...expansionFixture, status: 'APPLIED' } });
  assert.match(applied, /Suas novas licenças estão disponíveis!/u);
  assert.match(applied, /Você já pode adicionar novos colaboradores à sua equipe\./u);
  assert.match(applied, /Gerenciar equipe/u);
});

test('pending PIX replaces the quote layout with a focused payment screen and uses the PIX expiry field', () => {
  const html = render({ kind: 'payment_pending', expansion: {
    ...expansionFixture,
    status: 'PAYMENT_PENDING',
    paymentMethod: 'PIX',
    pix: { payload: '000201-pix-copy-paste', encodedImage: 'data:image/png;base64,cGl4', expiresAt: '2027-12-07T23:59:00.000Z' },
  } });

  assert.match(html, /Pague com PIX/u);
  assert.match(html, /Escaneie o QR Code ou copie o código PIX para concluir a contratação/u);
  assert.match(html, /QR Code PIX para pagamento das licenças/u);
  assert.match(html, /R\$ 188,31/u);
  assert.match(html, /2 licenças adicionais/u);
  assert.match(html, /Copiar código PIX/u);
  assert.match(html, /Atualizar situação/u);
  assert.match(html, /07\/12\/2027/u);
  assert.match(html, /Vencimento original do contrato/u);
  assert.match(html, /Vigência do contrato/u);
  assert.doesNotMatch(html, /Quantidade de licenças adicionais|Resumo da expansão|Forma de pagamento/u);
  assert.doesNotMatch(html, /Cancelar pedido/u);
});

test('pending PIX shows an animated QR skeleton while the image is not available yet', () => {
  const html = render({ kind: 'payment_pending', expansion: {
    ...expansionFixture, status: 'PAYMENT_PENDING', paymentMethod: 'PIX',
    pix: { payload: 'pix-payload', encodedImage: '', expiresAt: '2027-12-07T23:59:00.000Z' },
  } });
  assert.match(html, /Carregando QR Code/u);
  assert.match(html, /animate-pulse/u);
  assert.doesNotMatch(html, /QR Code indisponível/u);
});

test('checkout creation states never claim that payment was received or confirmed', () => {
  for (const status of ['CHECKOUT_PENDING', 'PAYMENT_CREATING'] as const) {
    const html = render({ kind: 'expansion_processing', expansion: {
      ...expansionFixture,
      status,
      paymentMethod: 'PIX',
      pix: { payload: '000201-pix', encodedImage: 'data:image/png;base64,cGl4', expiresAt: '2027-12-07T23:59:00.000Z' },
    } });
    assert.match(html, /Preparando o pagamento/u);
    assert.match(html, /Aguardando a criação da cobrança/u);
    assert.doesNotMatch(html, /pagamento foi recebido|Pagamento confirmado/u);
  }
});

test('expired PIX QR is not offered for payment and uncertain status does not invite a second payment', () => {
  const pending = render({ kind: 'payment_pending', expansion: {
    ...expansionFixture, status: 'PAYMENT_PENDING', paymentMethod: 'PIX',
    pix: { payload: 'expired-pix', encodedImage: 'data:image/png;base64,cGl4', expiresAt: '2020-12-04T18:30:00.000Z' },
  } });
  assert.match(pending, /Este QR Code expirou/u);
  assert.doesNotMatch(pending, /Copiar código PIX|<img/u);

  const uncertain = render({ kind: 'payment_unknown', expansion: {
    ...expansionFixture, status: 'PAYMENT_UNKNOWN', paymentMethod: 'PIX',
    pix: { payload: 'uncertain-pix', encodedImage: 'data:image/png;base64,cGl4', expiresAt: '2027-12-07T23:59:00.000Z' },
  } });
  assert.match(uncertain, /não pague novamente/u);
  assert.match(uncertain, /Atualizar situação/u);
  assert.doesNotMatch(uncertain, /Copiar código PIX|<img/u);
});

test('confirmation is a separate review step with back and submit actions', () => {
  const html = render({ kind: 'confirmation', quote, selectedPaymentMethod: 'PIX' }, ['PIX']);
  assert.match(html, /Confirme a contratação/u);
  assert.match(html, /Resumo da contratação/u);
  assert.match(html, /Licenças adicionais/u);
  assert.match(html, />2<\/dd>/u);
  assert.match(html, /Capacidade após a expansão/u);
  assert.match(html, /R\$ 188,31/u);
  assert.match(html, /PIX/u);
  assert.match(html, /Vencimento original/u);
  assert.match(html, /Voltar/u);
  assert.match(html, /Confirmar e pagar/u);
  assert.doesNotMatch(html, /Quantidade de licenças adicionais|Resumo da expansão/u);
});

test('applied expansion replaces the payment view with a compact success screen', () => {
  const html = render({ kind: 'applied', expansion: { ...expansionFixture, status: 'APPLIED' } });
  assert.match(html, /Licenças adicionadas com sucesso!/u);
  assert.match(html, /Licenças adicionadas/u);
  assert.match(html, />2<\/dd>/u);
  assert.match(html, /Capacidade contratada/u);
  assert.match(html, /Vencimento original/u);
  assert.match(html, /Fechar/u);
  assert.match(html, /Gerenciar equipe/u);
  assert.doesNotMatch(html, /Quantidade de licenças adicionais|Resumo da expansão|QR Code PIX/u);
});

test('PIX copy reports success only when the browser clipboard accepts the code', async () => {
  let copied = '';
  assert.equal(await copySeatExpansionPixCode('000201-pix', async (value) => { copied = value; }), true);
  assert.equal(copied, '000201-pix');
  assert.equal(await copySeatExpansionPixCode('  ', async () => {}), false);
  assert.equal(await copySeatExpansionPixCode('000201-pix', async () => { throw new Error('clipboard denied'); }), false);
});

test('closing and reopening a pending payment keeps its expansion and rechecks status', () => {
  const dialog = readFileSync(new URL('../src/components/AdditionalLicensePurchaseDialog.tsx', import.meta.url), 'utf8');
  const api = readFileSync(new URL('../src/auth/api.ts', import.meta.url), 'utf8');
  assert.match(dialog, /const reopened = open && !lastOpenRef\.current/u);
  assert.match(dialog, /if \(currentExpansion\?\.organizationId === organizationId\) void refreshStatus\(\)/u);
  assert.match(dialog, /if \(!open\) return undefined/u);
  assert.match(dialog, /Cancelar cobrança/u);
  assert.match(api, /cancelDashboardSeatExpansion/u);
});

test('only pending or unknown charges can be offered for cancellation', () => {
  assert.equal(canCancelSeatExpansion({ ...expansionFixture, status: 'PAYMENT_PENDING', paymentStatus: 'pending' }), true);
  assert.equal(canCancelSeatExpansion({ ...expansionFixture, status: 'PAYMENT_PENDING', paymentStatus: 'CONFIRMED' }), false);
  assert.equal(canCancelSeatExpansion({ ...expansionFixture, status: 'PAYMENT_UNKNOWN', paymentStatus: null }), true);
  assert.equal(canCancelSeatExpansion({ ...expansionFixture, status: 'CHECKOUT_PENDING', paymentStatus: null }), false);
  assert.equal(canCancelSeatExpansion({ ...expansionFixture, status: 'APPLIED', paymentStatus: 'confirmed' }), false);
  assert.equal(canCancelSeatExpansion({ ...expansionFixture, status: 'EXPIRED', paymentStatus: 'canceled', cancellation: { result: 'already_canceled', state: 'CANCELED' } }), false);
});

test('authorized owner sees the cancellation flow for pending card payments and only confirms after review', () => {
  const pendingCard = { kind: 'payment_pending', expansion: { ...expansionFixture, status: 'PAYMENT_PENDING', paymentMethod: 'CREDIT_CARD', paymentStatus: 'pending' } } as const;
  const hidden = render(pendingCard);
  assert.doesNotMatch(hidden, /Cancelar cobrança/u);
  const visible = render(pendingCard, undefined, { canCancelCharge: true, cancellationPhase: 'idle' });
  assert.match(visible, /Cancelar cobrança/u);
  assert.doesNotMatch(visible, /Confirmar cancelamento/u);
  const confirming = render(pendingCard, undefined, { canCancelCharge: true, cancellationPhase: 'confirm' });
  assert.match(confirming, /Cancelar cobrança?/u);
  assert.match(confirming, /A cobrança referente às licenças adicionais será cancelada/u);
  assert.match(confirming, /Seu plano atual e suas licenças contratadas não serão alterados/u);
  assert.match(confirming, /Voltar/u);
  assert.match(confirming, /Confirmar cancelamento/u);
  const submitting = render(pendingCard, undefined, { canCancelCharge: true, cancellationPhase: 'submitting' });
  assert.match(submitting, /Cancelando cobrança\.\.\./u);
  assert.doesNotMatch(submitting, /Confirmar cancelamento/u);
});

test('confirmed cancellation removes the PIX payment artifacts and enables a new quote', () => {
  const expansion = {
    ...expansionFixture,
    status: 'EXPIRED',
    paymentMethod: 'PIX',
    paymentStatus: 'canceled',
    pix: null,
    cancellation: { result: 'canceled', state: 'CANCELED' },
  } as const;
  const html = render({ kind: 'payment_canceled', expansion }, undefined, { onRequestNewQuote() {} });
  assert.match(html, /Cobrança cancelada com sucesso\./u);
  assert.match(html, /A capacidade contratada e o vencimento original não foram alterados/u);
  assert.match(html, /Fazer nova cotação/u);
  assert.doesNotMatch(html, /Código PIX|QR Code PIX|Atualizar situação/u);
});

test('an expired quote is not confused with an expansion whose payment was canceled', () => {
  const expiredQuote = stateForSeatExpansion({ ...expansionFixture, status: 'EXPIRED' }, Date.parse('2026-12-04T12:00:00.000Z'));
  const canceled = stateForSeatExpansion({ ...expansionFixture, status: 'EXPIRED', paymentStatus: 'canceled', cancellation: { result: 'canceled', state: 'CANCELED' } }, Date.parse('2026-12-04T12:00:00.000Z'));
  assert.equal(expiredQuote.kind, 'quote_expired');
  assert.equal(canceled.kind, 'payment_canceled');
});

test('cancellation errors explain races and uncertain provider reconciliation without claiming success', () => {
  assert.equal(seatExpansionCancellationErrorMessage('SEAT_EXPANSION_PAYMENT_ALREADY_CONFIRMED'), 'O pagamento já foi confirmado. Não foi possível cancelar esta cobrança.');
  assert.match(seatExpansionCancellationErrorMessage('SEAT_EXPANSION_ALREADY_APPLIED'), /expansão já foi aplicada/u);
  assert.match(seatExpansionCancellationErrorMessage('SEAT_EXPANSION_CANCELLATION_IN_PROGRESS'), /confirmando o cancelamento/u);
  assert.match(seatExpansionCancellationErrorMessage('SEAT_EXPANSION_CANCELLATION_NOT_CONFIRMED'), /continua pagável/u);
  assert.match(seatExpansionCancellationErrorMessage('SEAT_EXPANSION_CANCELLATION_RECONCILIATION_REQUIRED', 503), /resultado ainda é incerto/u);
  assert.match(seatExpansionCancellationErrorMessage('SEAT_EXPANSION_NOT_CANCELLABLE', 409), /não pode ser cancelada/u);
});

test('confirmed cancellation invalidates only selected organization billing caches', () => {
  const received: unknown[] = [];
  const unsubscribe = subscribeDashboardInvalidation((event) => received.push(event));
  invalidateAfterSeatExpansionCanceled('org-canceled');
  unsubscribe();
  assert.deepEqual(received, [{ organizationId: 'org-canceled', scopes: ['billing'], reason: 'BILLING_PAYMENT_CHANGED' }]);
});

test('quantity control has accessible increment and decrement actions', () => {
  const html = render({ kind: 'quote_unavailable', quantity: 3 });
  assert.match(html, /aria-label="Diminuir licenças adicionais"/u);
  assert.match(html, /aria-label="Aumentar licenças adicionais"/u);
  assert.match(html, /name="additional-license-count"[^>]*value="3"/u);

  const quoteAction = render(quoteState, ['PIX']).match(/<button type="button" aria-label="Aumentar licenças adicionais"[^>]*>/u)?.[0];
  assert.ok(quoteAction);
  assert.doesNotMatch(quoteAction, /disabled=/u);
  const pendingAction = render({ kind: 'payment_unknown', expansion: { ...expansionFixture, status: 'PAYMENT_UNKNOWN' } })
    .match(/<button type="button" aria-label="Aumentar licenças adicionais"[^>]*>/u)?.[0];
  assert.ok(pendingAction);
  assert.match(pendingAction, /disabled=""/u);
});

test('quote presentation does not guess payment methods when none are authorized', () => {
  const html = render(quoteState);
  assert.match(html, /Nenhuma forma de pagamento está disponível/u);
  assert.doesNotMatch(html, />PIX<|>Cartão de crédito</u);
});

test('confirmed expansion invalidation keys stay scoped to the selected organization', () => {
  const keys = additionalLicenseExpansionInvalidationKeys('org-a');
  assert.ok(keys.some((key) => key[0] === 'dashboard' && key[1] === 'org-a' && key[2] === 'billing'));
  assert.ok(keys.some((key) => key[0] === 'dashboard' && key[1] === 'org-a' && key[2] === 'team'));
  assert.ok(keys.every((key) => key[1] === 'org-a'));
  assert.deepEqual(additionalLicenseExpansionInvalidationKeys('  '), []);
});

test('submission guard rejects overlapping confirmations and releases after the request settles', async () => {
  const guard = createSubmissionGuard();
  let resolveFirst!: () => void;
  const request = new Promise<void>((resolve) => { resolveFirst = resolve; });
  let writes = 0;
  const first = guard(async () => { writes += 1; await request; return 'confirmed'; });
  const second = await guard(async () => { writes += 1; return 'duplicate'; });
  assert.equal(second, null);
  assert.equal(writes, 1);
  resolveFirst();
  assert.equal(await first, 'confirmed');
  assert.equal(await guard(async () => { writes += 1; return 'retry'; }), 'retry');
  assert.equal(writes, 2);
});

test('idempotency key is preserved for the same operation and changes only for a different quote or method', () => {
  let generated = 0;
  const createKey = () => `stable-key-${++generated}`;
  const first = getSeatExpansionIdempotencyKey(null, 'org-a', 'quote-a', 'PIX', createKey);
  const retry = getSeatExpansionIdempotencyKey(first, 'org-a', 'quote-a', 'PIX', createKey);
  const nextQuote = getSeatExpansionIdempotencyKey(retry, 'org-a', 'quote-b', 'PIX', createKey);
  assert.equal(first.key, retry.key);
  assert.notEqual(retry.key, nextQuote.key);
  assert.equal(generated, 2);
});

test('an applied expansion invalidates only its organization with the four API capacity scopes', () => {
  const received: unknown[] = [];
  const unsubscribe = subscribeDashboardInvalidation((event) => received.push(event));
  invalidateAfterAdditionalLicenseExpansionApplied('org-applied');
  unsubscribe();
  assert.deepEqual(received, [{ organizationId: 'org-applied', scopes: ['overview', 'team', 'monitoring', 'billing'], reason: 'CAPACITY_CHANGED' }]);
});

test('API record parser accepts the implemented contract and fails closed on malformed status or amount', () => {
  assert.deepEqual(parseSeatExpansionRecord(expansionFixture), expansionFixture);
  assert.throws(() => parseSeatExpansionRecord({ ...expansionFixture, status: 'SUCCESS' }), (error) => error instanceof ApiError && error.code === 'INVALID_API_RESPONSE');
  assert.throws(() => parseSeatExpansionRecord({ ...expansionFixture, additionalAmount: 222.61 }), (error) => error instanceof ApiError && error.code === 'INVALID_API_RESPONSE');
});

test('expansion defaults to enabled in production and staging and can be explicitly disabled', () => {
  assert.equal(isSeatExpansionFeatureEnabled({}), true);
  assert.equal(isSeatExpansionFeatureEnabled({ VITE_DEPLOY_ENV: 'production' }), true);
  assert.equal(isSeatExpansionFeatureEnabled({ VITE_DEPLOY_ENV: 'staging' }), true);
  assert.equal(isSeatExpansionFeatureEnabled({ VITE_BILLING_SEAT_EXPANSION_ENABLED: 'false' }), false);
  assert.equal(isSeatExpansionFeatureEnabled({ VITE_DEPLOY_ENV: 'staging', VITE_BILLING_SEAT_EXPANSION_ENABLED: 'false' }), false);
  assert.equal(isSeatExpansionFeatureEnabled({ VITE_DEPLOY_ENV: 'preview' }), false);
  assert.equal(isSeatExpansionFeatureEnabled({ VITE_BILLING_SEAT_EXPANSION_ENABLED: 'yes' }), false);
});

test('changing quantity discards prior quotes and keeps the API seat limit and pending-payment protection', () => {
  assert.deepEqual(changeSeatExpansionQuantity(quoteState, 3, 495), { kind: 'quote_unavailable', quantity: 3 });
  assert.deepEqual(changeSeatExpansionQuantity({ kind: 'quote_expired', quote }, 2, 495), { kind: 'quote_unavailable', quantity: 2 });
  assert.equal(changeSeatExpansionQuantity(quoteState, 496, 495), null);
  assert.equal(changeSeatExpansionQuantity(quoteState, 1.5, 495), null);
  assert.equal(changeSeatExpansionQuantity({ kind: 'payment_unknown', expansion: { ...expansionFixture, status: 'PAYMENT_UNKNOWN' } }, 3, 495), null);
});

test('deploy environment does not select or rewrite the API proxy target', () => {
  assert.equal(createLocalApiProxy({ VITE_DEPLOY_ENV: 'production' }).target, 'http://127.0.0.1:3101');
  assert.equal(createLocalApiProxy({ VITE_DEPLOY_ENV: 'staging', VITE_API_PROXY_TARGET: 'https://staging-api.ceruti.ia.br' }).target, 'https://staging-api.ceruti.ia.br');
});

test('only APPLIED maps to success and each reversal/review state remains explicit', async () => {
  const { stateForSeatExpansion } = await import('../src/dashboard/additional-license-purchase.ts');
  for (const [status, kind] of [
    ['QUOTED', 'quote_valid'], ['PAYMENT_PENDING', 'payment_pending'], ['PAYMENT_UNKNOWN', 'payment_unknown'],
    ['PAYMENT_FAILED', 'payment_failed'], ['EXPIRED', 'quote_expired'], ['APPLIED', 'applied'],
    ['REFUND_PENDING', 'refund_pending'], ['REFUNDED', 'refunded'], ['CHARGEBACK', 'chargeback'],
    ['CAPACITY_REVIEW_REQUIRED', 'capacity_review_required'],
  ] as const) {
    const state = stateForSeatExpansion({ ...expansionFixture, status }, Date.parse('2026-12-04T12:00:00.000Z'));
    assert.equal(state.kind, kind);
    assert.equal(state.kind === 'applied', status === 'APPLIED');
  }
});

test('Plans and Team Access wire to the same purchase dialog and OWNER-only action', async () => {
  const { readFile } = await import('node:fs/promises');
  const [plans, dashboard, team] = await Promise.all([
    readFile(new URL('../src/components/PlansView.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/components/Dashboard.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/components/TeamAccessPanel.tsx', import.meta.url), 'utf8'),
  ]);
  assert.match(plans, /onAddLicenses/u);
  assert.match(plans, /Adicionar licenças/u);
  assert.match(dashboard, /if \(!seatExpansionEnabled\) return/u);
  assert.match(dashboard, /<AdditionalLicensePurchaseDialog/u);
  assert.match(team, /onIncreaseSeats/u);
  assert.match(team, /Adicionar licenças/u);
  assert.match(dashboard, /onAddLicenses=\{seatExpansionEnabled \? openAdditionalLicensePurchase : undefined\}/u);
});
