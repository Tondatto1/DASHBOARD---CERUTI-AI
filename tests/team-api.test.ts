import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as api from '../src/auth/api.ts';

const originalFetch = globalThis.fetch;

function installFetch(handler: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>) {
  globalThis.fetch = handler as typeof fetch;
}

test.afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('GET team members sends tenant, search and opaque cursor to the API', async () => {
  let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  installFetch(async (input, init) => {
    request = { input, init };
    return Response.json({ ok: true, data: { items: [], nextCursor: null } });
  });

  const result = await api.getTeamMembers('at_test', 'org-1', { q: 'maria@example.com', limit: 25, cursor: 'opaque' });

  assert.deepEqual(result, { items: [], nextCursor: null });
  assert.equal(request?.input, '/dashboard/team/members?q=maria%40example.com&limit=25&cursor=opaque');
  assert.equal(new Headers(request?.init?.headers).get('authorization'), 'Bearer at_test');
  assert.equal(new Headers(request?.init?.headers).get('x-organization-id'), 'org-1');
});

test('GET team capacity uses the operational team endpoint and sends the selected organization', async () => {
  let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  installFetch(async (input, init) => {
    request = { input, init };
    return Response.json({ ok: true, data: { contractedSeats: 5, occupiedSeats: 3, availableSeats: 2 } });
  });

  const result = await api.getDashboardTeamCapacity('at_test', 'org-1');

  assert.deepEqual(result, { contractedSeats: 5, occupiedSeats: 3, availableSeats: 2 });
  assert.equal(request?.input, '/dashboard/team/capacity');
  assert.equal(new Headers(request?.init?.headers).get('authorization'), 'Bearer at_test');
  assert.equal(new Headers(request?.init?.headers).get('x-organization-id'), 'org-1');
  assert.equal(request?.init?.method ?? 'GET', 'GET');
});

test('GET team capacity preserves nulls and rejects malformed API facts', async () => {
  installFetch(async () => Response.json({ ok: true, data: { contractedSeats: null, occupiedSeats: 3, availableSeats: null } }));
  assert.deepEqual(await api.getDashboardTeamCapacity('at_test', 'org-no-contract'), {
    contractedSeats: null, occupiedSeats: 3, availableSeats: null,
  });

  installFetch(async () => Response.json({ ok: true, data: { contractedSeats: '5', occupiedSeats: 3, availableSeats: 2 } }));
  await assert.rejects(() => api.getDashboardTeamCapacity('at_test', 'org-1'), (error: unknown) => {
    const candidate = error as { status?: number; code?: string };
    return candidate.status === 502 && candidate.code === 'INVALID_API_RESPONSE';
  });
});

test('GET team members searches the requested pending phone as text', async () => {
  let request: RequestInfo | URL | undefined;
  installFetch(async (input) => {
    request = input;
    return Response.json({ ok: true, data: { items: [], nextCursor: null } });
  });

  await api.getTeamMembers('at_test', 'org-1', { q: '+55 11 98888-0000', limit: 25 });

  assert.equal(request, '/dashboard/team/members?q=%2B55+11+98888-0000&limit=25');
});

test('GET team members preserves the API lastUsageAt value without deriving it from plan counts', async () => {
  installFetch(async () => Response.json({ ok: true, data: { items: [{
    membershipId: 'member-1', name: 'Cristian', email: null, roles: ['SELLER'], membershipStatus: 'ACTIVE',
    phone: { activePhoneE164: '+5511999990000', requestedPhoneE164: null, display: '+5511999990000', status: 'ACTIVE' },
    lastUsageAt: '2026-10-04T15:42:00.000Z', plansGenerated: 999,
  }], nextCursor: null } }));
  const result = await api.getTeamMembers('at_test', 'org-1');
  assert.equal(result.items[0].lastUsageAt, '2026-10-04T15:42:00.000Z');
  assert.equal(result.items[0].lastUsedLabel.includes('999'), false);
});

test('GET team members accepts the redacted read-only projection returned to SELLER', async () => {
  installFetch(async () => Response.json({ ok: true, data: { items: [{
    membershipId: 'member-2', name: 'Bruno', roles: ['OWNER'], membershipStatus: 'ACTIVE',
  }], nextCursor: null } }));
  const result = await api.getTeamMembers('at_test', 'org-1');
  assert.equal(result.items[0].name, 'Bruno');
  assert.equal(result.items[0].email, null);
  assert.equal(result.items[0].phone, null);
  assert.equal(result.items[0].lastUsageAt, null);
  assert.equal(result.items[0].emailLabel, '');
  assert.equal(result.items[0].phoneStatusLabel, '');
  assert.equal(result.items[0].lastUsedLabel, '');
});

test('add team member sends null for blank optional email and an idempotency key', async () => {
  let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  installFetch(async (input, init) => {
    request = { input, init };
    return Response.json({ ok: true, data: { membershipId: 'member-1' } });
  });

  await api.addTeamMember('at_test', 'org-1', { name: 'Ana', phone: '+5511999990000', email: '' }, 'team-add-0001');

  assert.equal(request?.input, '/dashboard/team/members');
  assert.deepEqual(JSON.parse(String(request?.init?.body)), {
    name: 'Ana', phone: '+5511999990000', email: null,
  });
  assert.equal(new Headers(request?.init?.headers).get('idempotency-key'), 'team-add-0001');
});

test('add team member preserves an ok-false validation body even when HTTP status is successful', async () => {
  const message = 'Informe um WhatsApp celular brasileiro valido, com DDD e nono digito.';
  installFetch(async () => Response.json({ ok: false, error: { code: 'INVALID_BRAZILIAN_PHONE', message } }));
  await assert.rejects(
    () => api.addTeamMember('at_test', 'org-1', { name: 'Ana', phone: '+55111234', email: 'ana@example.com' }, 'team-add-invalid-phone'),
    (error: unknown) => {
      const candidate = error as { code?: string; message?: string };
      return candidate.code === 'INVALID_BRAZILIAN_PHONE' && candidate.message === message;
    },
  );
});

test('change email sends the scoped membership and idempotency key', async () => {
  let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  installFetch(async (input, init) => {
    request = { input, init };
    return Response.json({ ok: true, data: { membershipId: 'member-1', unchanged: false } });
  });

  await api.changeTeamEmail('at_test', 'org-1', 'member-1', 'novo@example.com', 'team-email-0001');

  assert.equal(request?.input, '/dashboard/team/members/member-1/email');
  assert.deepEqual(JSON.parse(String(request?.init?.body)), { email: 'novo@example.com' });
  assert.equal(new Headers(request?.init?.headers).get('x-organization-id'), 'org-1');
  assert.equal(new Headers(request?.init?.headers).get('idempotency-key'), 'team-email-0001');
});

test('seller requests its own email change through the session-scoped API and accepts pending confirmation', async () => {
  let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  installFetch(async (input, init) => {
    request = { input, init };
    return Response.json({ ok: true, data: { confirmationRequired: true } }, { status: 202 });
  });

  const result = await api.changeMyTeamEmail('at_test', 'org-1', 'novo@example.com', 'seller-email-0001');

  assert.deepEqual(result, { confirmationRequired: true });
  assert.equal(request?.input, '/dashboard/team/me/email');
  assert.equal(request?.init?.method, 'PATCH');
  assert.deepEqual(JSON.parse(String(request?.init?.body)), { email: 'novo@example.com' });
  assert.equal(new Headers(request?.init?.headers).get('authorization'), 'Bearer at_test');
  assert.equal(new Headers(request?.init?.headers).get('x-organization-id'), 'org-1');
  assert.equal(new Headers(request?.init?.headers).get('idempotency-key'), 'seller-email-0001');
});

test('seller confirms its own email with the confirmation token and idempotency key', async () => {
  let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  installFetch(async (input, init) => {
    request = { input, init };
    return Response.json({ ok: true, data: { confirmed: true } });
  });

  await api.confirmMyTeamEmail('at_test', 'org-1', 'email-token', 'seller-confirm-0001');

  assert.equal(request?.input, '/dashboard/team/me/email/confirm');
  assert.equal(request?.init?.method, 'POST');
  assert.deepEqual(JSON.parse(String(request?.init?.body)), { token: 'email-token' });
  assert.equal(new Headers(request?.init?.headers).get('authorization'), 'Bearer at_test');
  assert.equal(new Headers(request?.init?.headers).get('x-organization-id'), 'org-1');
  assert.equal(new Headers(request?.init?.headers).get('idempotency-key'), 'seller-confirm-0001');
});

test('seller requests its own WhatsApp change through the session-scoped provisioning API', async () => {
  let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  installFetch(async (input, init) => {
    request = { input, init };
    return Response.json({ ok: true, data: { status: 'PROVISIONING' } }, { status: 202 });
  });

  const result = await api.changeMyTeamPhone('at_test', 'org-1', '+55 11 99999-0000', 'seller-phone-0001');

  assert.deepEqual(result, { status: 'PROVISIONING' });
  assert.equal(request?.input, '/dashboard/team/me/phone');
  assert.equal(request?.init?.method, 'PATCH');
  assert.deepEqual(JSON.parse(String(request?.init?.body)), { phone: '+55 11 99999-0000' });
  assert.equal(new Headers(request?.init?.headers).get('x-organization-id'), 'org-1');
  assert.equal(new Headers(request?.init?.headers).get('idempotency-key'), 'seller-phone-0001');
});

test('billing summary sends the selected organization and preserves the API billing projection', async () => {
  let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  const billingSummary = {
    orderId: 'order-1', productCode: 'agent_campo', contractedSeats: 3,
    financialStatus: 'ACTIVE', dashboardAccessMode: 'FULL', graceEndsAt: null,
    delinquencyEndsAt: null, paidUntil: '2027-04-15T10:00:00.000Z', recoveryEndsAt: null,
    frequency: 'semiannual', unitMonthlyAmount: '47.0000', monthlyAmount: '141.0000',
    nextDueDate: '2026-10-15', invoiceUrl: 'https://billing.example/invoice/1',
    occupiedSeats: 2, availableSeats: 1,
    contract: {
      id: 'contract-1', sourceOrderId: 'order-1', productCode: 'agent_campo',
      plan: 'semiannual', planResolution: 'KNOWN', capabilities: {
        overview: true, team: true, monitoring: true, automaticScheduling: true, intelligentCrm: false,
      },
      financialStatus: 'ACTIVE', dashboardAccessMode: 'FULL',
      periodStartsAt: { value: '2026-10-15T10:00:00.000Z', state: 'KNOWN' },
      periodStartsOn: { value: '2026-10-15', state: 'KNOWN' }, periodStartSemantics: 'actual_instant',
      periodEndsAt: { value: '2027-04-15T10:00:00.000Z', state: 'KNOWN' },
      periodEndSemantics: 'EXCLUSIVE_ACCESS_BOUNDARY', periodEndSource: 'orders.access_ends_at',
      renewalMode: 'MANUAL', renewalStatus: 'KNOWN', supportRequired: false,
    },
    seats: { contracted: 3, occupied: 2, available: 1, capacityStatus: 'CONSISTENT', inconsistencies: [] },
    pricing: {
      currency: 'BRL', billingBasis: 'PER_COLLABORATOR_MONTHLY_EQUIVALENT',
      unitMonthlyAmount: { value: '47.0000', state: 'KNOWN' },
      monthlyEquivalentAmount: { value: '141.0000', state: 'KNOWN' },
      cycleTotalAmount: { value: '846.0000', state: 'KNOWN' },
      contractMonths: { value: 6, state: 'KNOWN' },
      catalogVersion: { value: 'ceruti-checkout-2026-08-13', state: 'KNOWN' },
    },
    payment: {
      paymentFlow: 'PIX_UPFRONT', paymentMethod: 'PIX', billingMode: 'PREPAID_SINGLE_PAYMENT',
      paymentStatus: { value: 'received', state: 'KNOWN' },
      paidAt: { value: '2026-10-15T10:00:00.000Z', state: 'KNOWN' },
      paidOn: { value: '2026-10-15', state: 'KNOWN' },
      latestPayment: {
        id: 'payment-1', status: 'received', type: 'initial', amount: '846.0000',
        paymentMethod: 'PIX', dueOn: '2026-10-15', paidAt: '2026-10-15T10:00:00.000Z',
        paidOn: '2026-10-15', invoiceUrl: null,
      },
      payments: { value: [], state: 'KNOWN' }, paymentHistoryTruncated: false,
      nextCharge: { value: null, state: 'NOT_APPLICABLE' },
    },
  };
  installFetch(async (input, init) => {
    request = { input, init };
    return Response.json({ ok: true, data: billingSummary });
  });

  const result = await api.getDashboardBillingSummary('at_test', 'org-1');

  assert.deepEqual(result, billingSummary);
  assert.equal(request?.input, '/dashboard/billing/summary');
  assert.equal(new Headers(request?.init?.headers).get('authorization'), 'Bearer at_test');
  assert.equal(new Headers(request?.init?.headers).get('x-organization-id'), 'org-1');
});

test('billing summary accepts an organization with no current contract and keeps unknown facts null', async () => {
  const noContract = {
    orderId: null, productCode: null, contractedSeats: null, financialStatus: null,
    dashboardAccessMode: null, graceEndsAt: null, delinquencyEndsAt: null, paidUntil: null,
    recoveryEndsAt: null, frequency: null, unitMonthlyAmount: null, monthlyAmount: null,
    nextDueDate: null, invoiceUrl: null, occupiedSeats: null, availableSeats: null,
    contract: {
      id: null, sourceOrderId: null, productCode: null, plan: null, planResolution: 'UNKNOWN',
      planResolutionReason: 'NO_CURRENT_CONTRACT',
      capabilities: { overview: false, team: false, monitoring: false, automaticScheduling: false, intelligentCrm: false },
      financialStatus: null, dashboardAccessMode: null,
      periodStartsAt: { value: null, state: 'UNKNOWN' }, periodStartsOn: { value: null, state: 'UNKNOWN' },
      periodEndsAt: { value: null, state: 'UNKNOWN' }, periodEndSemantics: 'UNKNOWN',
      renewalMode: 'UNKNOWN', renewalStatus: 'UNKNOWN', supportRequired: true,
    },
    seats: {
      contracted: { value: null, state: 'UNKNOWN' }, occupied: { value: null, state: 'UNKNOWN' },
      available: { value: null, state: 'UNKNOWN' }, capacityStatus: 'UNKNOWN', inconsistencies: [],
    },
    pricing: {
      currency: 'BRL', billingBasis: 'PER_COLLABORATOR_MONTHLY_EQUIVALENT',
      unitMonthlyAmount: { value: null, state: 'UNKNOWN' }, monthlyEquivalentAmount: { value: null, state: 'UNKNOWN' },
      cycleTotalAmount: { value: null, state: 'UNKNOWN' }, contractMonths: { value: null, state: 'UNKNOWN' },
      catalogVersion: { value: null, state: 'UNKNOWN' },
    },
    payment: {
      paymentFlow: null, paymentMethod: null, billingMode: 'UNKNOWN',
      paymentStatus: { value: null, state: 'UNKNOWN' }, paidAt: { value: null, state: 'UNKNOWN' },
      latestPayment: { value: null, state: 'UNKNOWN' }, payments: { value: [], state: 'UNKNOWN' },
      paymentHistoryTruncated: false, nextCharge: { value: null, state: 'UNKNOWN' },
    },
  };
  installFetch(async () => Response.json({ ok: true, data: noContract }));

  const result = await api.getDashboardBillingSummary('at_test', 'org-without-contract');

  assert.deepEqual(result, noContract);
  assert.equal(result.contract.id, null);
  assert.deepEqual(result.seats.available, { value: null, state: 'UNKNOWN' });
  assert.equal(result.pricing.cycleTotalAmount.value, null);
});

test('team conflicts preserve the API 409 codes', async () => {
  for (const code of ['EMAIL_IN_USE', 'PHONE_IN_USE', 'PHONE_CHANGE_IN_PROGRESS', 'NO_AVAILABLE_AGENT_SEAT']) {
    installFetch(async () => Response.json({ ok: false, error: { code, message: code } }, { status: 409 }));

    await assert.rejects(
      () => api.changeTeamPhone('at_test', 'org-1', 'member-1', '+5511988880000', 'team-phone-0001'),
      (error: unknown) => {
        const candidate = error as { status?: number; code?: string };
        return candidate.status === 409 && candidate.code === code;
      },
    );
  }
});
