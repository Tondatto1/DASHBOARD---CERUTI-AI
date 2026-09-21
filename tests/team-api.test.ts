import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addTeamMember,
  changeTeamEmail,
  getTeamMembers,
} from '../src/auth/api.ts';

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

  const result = await getTeamMembers('at_test', 'org-1', { q: 'maria@example.com', limit: 25, cursor: 'opaque' });

  assert.deepEqual(result, { items: [], nextCursor: null });
  assert.equal(request?.input, '/dashboard/team/members?q=maria%40example.com&limit=25&cursor=opaque');
  assert.equal(new Headers(request?.init?.headers).get('authorization'), 'Bearer at_test');
  assert.equal(new Headers(request?.init?.headers).get('x-organization-id'), 'org-1');
});

test('add team member sends null for blank optional email and an idempotency key', async () => {
  let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  installFetch(async (input, init) => {
    request = { input, init };
    return Response.json({ ok: true, data: { membershipId: 'member-1' } });
  });

  await addTeamMember('at_test', 'org-1', { name: 'Ana', phone: '+5511999990000', email: '' }, 'team-add-0001');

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

  await changeTeamEmail('at_test', 'org-1', 'member-1', 'novo@example.com', 'team-email-0001');

  assert.equal(request?.input, '/dashboard/team/members/member-1/email');
  assert.deepEqual(JSON.parse(String(request?.init?.body)), { email: 'novo@example.com' });
  assert.equal(new Headers(request?.init?.headers).get('x-organization-id'), 'org-1');
  assert.equal(new Headers(request?.init?.headers).get('idempotency-key'), 'team-email-0001');
});
