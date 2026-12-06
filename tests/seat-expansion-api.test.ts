import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cancelDashboardSeatExpansion, checkoutDashboardSeatExpansion, getDashboardSeatExpansion, quoteDashboardSeatExpansion } from '../src/auth/api.ts';

const record = {
  id: '9cbb34bd-1c35-4781-baa9-7062eba443a0', organizationId: 'org-a', contractId: 'contract-a', plan: 'annual',
  currentSeats: 5, additionalSeats: 2, seatsAfterPayment: 7, unitMonthlyPrice: '37.0000', periodStartsOn: '2026-01-01',
  periodEndsOn: '2027-01-01', remainingDays: 90, periodDays: 365, additionalAmount: '222.61',
  additionalMonthlyEquivalent: '74.00', dueOn: '2027-01-01', quoteValidUntil: '2026-12-04T18:00:00.000Z',
  contractVersion: 4, status: 'QUOTED', paymentMethod: null, paymentStatus: null, orderId: null, paymentId: null,
  invoiceUrl: null, pix: null, appliedAt: null, capacityReviewRequired: false,
};

function withFetch(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const original = globalThis.fetch;
  globalThis.fetch = ((input: RequestInfo | URL, init: RequestInit = {}) => handler(String(input), init)) as typeof fetch;
  return () => { globalThis.fetch = original; };
}

test('quote uses the documented POST route, selected organization, auth and additionalSeats body', async () => {
  let seen: { url?: string; init?: RequestInit } = {};
  const restore = withFetch((url, init) => {
    seen = { url, init };
    return Response.json({ ok: true, data: record });
  });
  try {
    const result = await quoteDashboardSeatExpansion('access-token', 'org-a', 2);
    assert.equal(result.id, record.id);
    assert.equal(seen.url, '/dashboard/billing/seats/quote');
    assert.equal(seen.init?.method, 'POST');
    assert.equal(new Headers(seen.init?.headers).get('x-organization-id'), 'org-a');
    assert.equal(new Headers(seen.init?.headers).get('authorization'), 'Bearer access-token');
    assert.deepEqual(JSON.parse(String(seen.init?.body)), { additionalSeats: 2 });
  } finally { restore(); }
});

test('quote rejects out-of-range quantity before making an HTTP request', async () => {
  let calls = 0;
  const restore = withFetch(() => { calls += 1; return Response.json({ ok: true, data: record }); });
  try {
    await assert.rejects(quoteDashboardSeatExpansion('access-token', 'org-a', 0), (error: any) => error.code === 'INVALID_ADDITIONAL_SEAT_COUNT');
    await assert.rejects(quoteDashboardSeatExpansion('access-token', 'org-a', 501), (error: any) => error.code === 'INVALID_ADDITIONAL_SEAT_COUNT');
    await assert.rejects(quoteDashboardSeatExpansion('access-token', 'org-a', 1.5), (error: any) => error.code === 'INVALID_ADDITIONAL_SEAT_COUNT');
    assert.equal(calls, 0);
  } finally { restore(); }
});

test('checkout sends the contract body and preserves the supplied Idempotency-Key', async () => {
  let seen: { url?: string; init?: RequestInit } = {};
  const restore = withFetch((url, init) => {
    seen = { url, init };
    return Response.json({ ok: true, data: { ...record, status: 'PAYMENT_PENDING', paymentMethod: 'PIX', pix: { payload: 'pix-copy', encodedImage: 'aGVsbG8=', expiresAt: '2026-12-05T00:00:00.000Z' } } });
  });
  try {
    const result = await checkoutDashboardSeatExpansion('access-token', 'org-a', {
      quoteId: record.id, paymentMethod: 'PIX', idempotencyKey: 'seat-expansion-idem-001',
    });
    assert.equal(result.status, 'PAYMENT_PENDING');
    assert.equal(seen.url, '/dashboard/billing/seats/checkout');
    assert.equal(new Headers(seen.init?.headers).get('idempotency-key'), 'seat-expansion-idem-001');
    assert.deepEqual(JSON.parse(String(seen.init?.body)), { quoteId: record.id, paymentMethod: 'PIX' });
  } finally { restore(); }
});

test('card fields follow the documented direct checkout body and are sent only to the authenticated route', async () => {
  let seenBody: Record<string, unknown> | null = null;
  const restore = withFetch((_url, init) => {
    seenBody = JSON.parse(String(init.body)) as Record<string, unknown>;
    return Response.json({ ok: true, data: { ...record, status: 'PAYMENT_PENDING', paymentMethod: 'CREDIT_CARD' } });
  });
  try {
    await checkoutDashboardSeatExpansion('access-token', 'org-a', {
      quoteId: record.id, paymentMethod: 'CREDIT_CARD', idempotencyKey: 'seat-expansion-idem-002',
      creditCard: { holderName: 'Ana', number: '4111111111111111', expiryMonth: '12', expiryYear: '2030', ccv: '123' },
      creditCardHolderInfo: { name: 'Ana Silva', email: 'ana@example.com', cpfCnpj: '52998224725', postalCode: '01001000', addressNumber: '10', phone: '11999999999' },
    });
    assert.equal((seenBody?.creditCard as Record<string, string>).ccv, '123');
    assert.equal((seenBody?.creditCardHolderInfo as Record<string, string>).email, 'ana@example.com');
  } finally { restore(); }
});

test('status query encodes the expansion id and scopes it to the selected organization', async () => {
  let seen: { url?: string; init?: RequestInit } = {};
  const restore = withFetch((url, init) => {
    seen = { url, init };
    return Response.json({ ok: true, data: { ...record, status: 'APPLIED' } });
  });
  try {
    const result = await getDashboardSeatExpansion('access-token', 'org-a', record.id);
    assert.equal(result.status, 'APPLIED');
    assert.equal(seen.url, `/dashboard/billing/seats/expansions/${record.id}`);
    assert.equal(new Headers(seen.init?.headers).get('x-organization-id'), 'org-a');
  } finally { restore(); }
});

test('cancel uses the official expansion id route, authenticated organization and empty body', async () => {
  let seen: { url?: string; init?: RequestInit } = {};
  const restore = withFetch((url, init) => {
    seen = { url, init };
    return Response.json({ ok: true, data: {
      id: record.id, status: 'EXPIRED', paymentStatus: 'canceled',
      cancellation: { result: 'canceled', state: 'CANCELED' },
    } });
  });
  try {
    const result = await cancelDashboardSeatExpansion('access-token', 'org-a', record.id);
    assert.deepEqual(result, {
      id: record.id, status: 'EXPIRED', paymentStatus: 'canceled',
      cancellation: { result: 'canceled', state: 'CANCELED' },
    });
    assert.equal(seen.url, `/dashboard/billing/seats/expansions/${record.id}/cancel`);
    assert.equal(seen.init?.method, 'POST');
    assert.equal(new Headers(seen.init?.headers).get('x-organization-id'), 'org-a');
    assert.equal(new Headers(seen.init?.headers).get('authorization'), 'Bearer access-token');
    assert.deepEqual(JSON.parse(String(seen.init?.body)), {});
    assert.equal(new Headers(seen.init?.headers).has('idempotency-key'), false);
  } finally { restore(); }
});

test('cancel accepts the idempotent already-canceled response and rejects another expansion id', async () => {
  const restore = withFetch(() => Response.json({ ok: true, data: {
    id: record.id, status: 'EXPIRED', paymentStatus: 'canceled',
    cancellation: { result: 'already_canceled', state: 'CANCELED' },
  } }));
  try {
    const result = await cancelDashboardSeatExpansion('access-token', 'org-a', record.id);
    assert.equal(result.cancellation.result, 'already_canceled');
    await assert.rejects(cancelDashboardSeatExpansion('access-token', 'org-a', `${record.id}-other`), (error: any) => error.code === 'INVALID_API_RESPONSE');
  } finally { restore(); }
});

test('cancellation conflict preserves backend state and retryAfterSeconds for reconciliation', async () => {
  const restore = withFetch(() => Response.json({ ok: false, error: {
    code: 'SEAT_EXPANSION_CANCELLATION_IN_PROGRESS', message: 'Cancelando',
    state: 'CANCELLATION_IN_PROGRESS', retryAfterSeconds: 3,
  } }, { status: 409 }));
  try {
    await assert.rejects(cancelDashboardSeatExpansion('access-token', 'org-a', record.id), (error: any) => {
      assert.equal(error.code, 'SEAT_EXPANSION_CANCELLATION_IN_PROGRESS');
      assert.deepEqual(error.details, { state: 'CANCELLATION_IN_PROGRESS', retryAfterSeconds: 3 });
      return true;
    });
  } finally { restore(); }
});
