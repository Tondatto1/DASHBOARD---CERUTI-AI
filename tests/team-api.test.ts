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

test('GET team members searches the requested pending phone as text', async () => {
  let request: RequestInfo | URL | undefined;
  installFetch(async (input) => {
    request = input;
    return Response.json({ ok: true, data: { items: [], nextCursor: null } });
  });

  await api.getTeamMembers('at_test', 'org-1', { q: '+55 11 98888-0000', limit: 25 });

  assert.equal(request, '/dashboard/team/members?q=%2B55+11+98888-0000&limit=25');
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

test('billing summary sends the selected organization and parses capacity fields', async () => {
  let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  installFetch(async (input, init) => {
    request = { input, init };
    return Response.json({ ok: true, data: {
      orderId: 'order-1',
      productCode: 'agent_campo',
      contractedSeats: 3,
      occupiedSeats: 2,
      availableSeats: 1,
      financialStatus: 'PAID',
      dashboardAccessMode: 'FULL',
    } });
  });

  assert.equal(typeof api.getDashboardBillingSummary, 'function');
  const result = await (api.getDashboardBillingSummary as (token: string, organizationId: string) => Promise<unknown>)('at_test', 'org-1');

  assert.deepEqual(result, {
    contractedSeats: 3,
    occupiedSeats: 2,
    availableSeats: 1,
  });
  assert.equal(request?.input, '/dashboard/billing/summary');
  assert.equal(new Headers(request?.init?.headers).get('authorization'), 'Bearer at_test');
  assert.equal(new Headers(request?.init?.headers).get('x-organization-id'), 'org-1');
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
