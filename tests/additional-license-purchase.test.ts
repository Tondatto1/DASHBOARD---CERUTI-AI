import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { test } from 'node:test';
import {
  createSubmissionGuard,
  getSeatExpansionIdempotencyKey,
  invalidateAfterAdditionalLicenseExpansionApplied,
  isSeatExpansionFeatureEnabled,
  parseSeatExpansionRecord,
  type AdditionalLicenseQuote,
  type AdditionalLicensePurchaseState,
} from '../src/dashboard/additional-license-purchase.ts';
import { AdditionalLicensePurchaseContent } from '../src/components/AdditionalLicensePurchaseDialog.tsx';
import { additionalLicenseExpansionInvalidationKeys } from '../src/dashboard/additional-license-purchase.ts';
import { ApiError } from '../src/auth/api.ts';
import { subscribeDashboardInvalidation } from '../src/dashboard/events.ts';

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

function render(state: AdditionalLicensePurchaseState) {
  return renderToStaticMarkup(createElement(AdditionalLicensePurchaseContent, {
    state,
    canRequestQuote: false,
  }));
}

test('dialog presents authoritative quote values, capacity, remaining term, due date, and authorized methods', () => {
  const html = render(quoteState);
  for (const value of ['Plano atual', 'Semestral', '5 vagas atuais', 'Capacidade após expansão', '2', '7', '90 de 213 dias', 'R$ 47,00', 'R$ 188,31', 'R$ 94,00', 'Vencimento contratual', 'PIX', 'Cartão de crédito']) {
    assert.ok(html.includes(value), `expected quote field: ${value}`);
  }
  assert.match(html, /Cotação válida/u);
});

test('quote selection has no fabricated financial outcome', () => {
  const html = render({ kind: 'quote_unavailable', quantity: 1 });
  assert.match(html, /Solicite uma cotação para ampliar a equipe/u);
  assert.match(html, /Solicitar cotação/u);
  assert.match(html, /disabled=""/u);
  assert.doesNotMatch(html, /Pagamento aprovado|licenças estão disponíveis/u);
});

test('each quote and payment outcome has a distinct presentation and only applied expansion shows success', () => {
  const states: Array<[AdditionalLicensePurchaseState, string]> = [
    [{ kind: 'quote_loading', quantity: 2 }, 'Calculando cotação'],
    [quoteState, 'Cotação válida'],
    [{ kind: 'quote_expired', quote }, 'Cotação expirada'],
    [{ kind: 'confirmation', quote, selectedPaymentMethod: 'PIX' }, 'Confirme a contratação'],
    [{ kind: 'payment_pending', expansion: { ...expansionFixture, status: 'PAYMENT_PENDING' } }, 'Pagamento pendente'],
    [{ kind: 'payment_unknown', expansion: { ...expansionFixture, status: 'PAYMENT_UNKNOWN' } }, 'Confirmação do pagamento em andamento'],
    [{ kind: 'payment_failed', expansion: { ...expansionFixture, status: 'PAYMENT_FAILED' } }, 'Pagamento não aprovado'],
    [{ kind: 'expansion_processing', expansion: { ...expansionFixture, status: 'CHECKOUT_PENDING' } }, 'Expansão em processamento'],
    [{ kind: 'refund_pending', expansion: { ...expansionFixture, status: 'REFUND_PENDING' } }, 'Pagamento em análise de estorno'],
    [{ kind: 'refunded', expansion: { ...expansionFixture, status: 'REFUNDED' } }, 'Pagamento estornado'],
    [{ kind: 'chargeback', expansion: { ...expansionFixture, status: 'CHARGEBACK' } }, 'Pagamento contestado'],
    [{ kind: 'capacity_review_required', expansion: { ...expansionFixture, status: 'CAPACITY_REVIEW_REQUIRED' } }, 'Capacidade em revisão'],
    [{ kind: 'communication_error', quantity: 2, message: 'Não foi possível atualizar a cotação' }, 'Não foi possível atualizar a cotação'],
  ];
  for (const [state, label] of states) assert.match(render(state), new RegExp(label, 'u'));
  for (const [state] of states) assert.doesNotMatch(render(state), /Suas novas licenças estão disponíveis/u);
  const applied = render({ kind: 'applied', expansion: { ...expansionFixture, status: 'APPLIED' } });
  assert.match(applied, /Suas novas licenças estão disponíveis! Você já pode adicionar novos colaboradores à sua equipe\./u);
  assert.match(applied, /Gerenciar equipe/u);
});

test('quantity control has accessible increment and decrement actions', () => {
  const html = render({ kind: 'quote_unavailable', quantity: 3 });
  assert.match(html, /aria-label="Diminuir licenças adicionais"/u);
  assert.match(html, /aria-label="Aumentar licenças adicionais"/u);
  assert.match(html, /name="additional-license-count"[^>]*value="3"/u);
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

test('expansion launch flag only enables in explicitly configured staging', () => {
  assert.equal(isSeatExpansionFeatureEnabled({ VITE_DEPLOY_ENV: 'staging', VITE_BILLING_SEAT_EXPANSION_ENABLED: 'true' }), true);
  assert.equal(isSeatExpansionFeatureEnabled({ VITE_DEPLOY_ENV: 'production', VITE_BILLING_SEAT_EXPANSION_ENABLED: 'true' }), false);
  assert.equal(isSeatExpansionFeatureEnabled({ VITE_DEPLOY_ENV: 'staging' }), false);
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
