import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dashboardKeys, dashboardKeysForScopes } from '../src/dashboard/keys.ts';
import { dashboardDataCache } from '../src/dashboard/cache.ts';
import {
  createDashboardEventStream,
  dispatchDashboardSseEvent,
  invalidateAfterCapacityChange,
  invalidateAfterTeamMemberMutation,
  invalidateDashboardQueries,
  parseDashboardInvalidation,
  shouldRefreshConversationHistory,
  subscribeDashboardInvalidation,
} from '../src/dashboard/events.ts';

test('a FIELD_PLAN_GENERATED SSE invalidation refreshes only the open history in its organization', () => {
  const refreshes: string[] = [];
  const unsubscribe = subscribeDashboardInvalidation((event) => {
    if (shouldRefreshConversationHistory(event, 'org-history', true)) refreshes.push(event.organizationId);
  });
  dispatchDashboardSseEvent('org-history', { organizationId: 'org-history', scopes: ['monitoring'], reason: 'FIELD_PLAN_GENERATED' });
  dispatchDashboardSseEvent('org-history', { organizationId: 'other-org', scopes: ['monitoring'], reason: 'FIELD_PLAN_GENERATED' });
  unsubscribe();

  assert.deepEqual(refreshes, ['org-history']);
  assert.equal(shouldRefreshConversationHistory({ organizationId: 'org-history', scopes: ['monitoring'], reason: 'FIELD_PLAN_GENERATED' }, 'org-history', false), false);
  assert.equal(shouldRefreshConversationHistory({ organizationId: 'org-history', scopes: ['team'], reason: 'TEAM_CHANGED' }, 'org-history', true), false);
  assert.equal(shouldRefreshConversationHistory({ organizationId: 'org-history', scopes: ['monitoring'], reason: 'RECONNECTED' }, 'org-history', true), true);
});

test('a conversation message invalidation refreshes only the open history in its organization', () => {
  const event = { organizationId: 'org-history', scopes: ['monitoring'] as const, reason: 'CONVERSATION_MESSAGE_CREATED' as const };
  assert.equal(shouldRefreshConversationHistory(event as any, 'org-history', true), true);
  assert.equal(shouldRefreshConversationHistory(event as any, 'org-history', false), false);
  assert.equal(shouldRefreshConversationHistory(event as any, 'other-org', true), false);
});

test('SSE parser accepts a conversation message invalidation from the API', () => {
  assert.deepEqual(parseDashboardInvalidation({ organizationId: 'org-history', scopes: ['monitoring'], reason: 'CONVERSATION_MESSAGE_CREATED' }), {
    organizationId: 'org-history', scopes: ['monitoring'], reason: 'CONVERSATION_MESSAGE_CREATED',
  });
});

test('adding a member invalidates team, overview and monitoring selector only for its organization', () => {
  const received: Array<{ event: unknown; keys: readonly unknown[] }> = [];
  const unsubscribe = subscribeDashboardInvalidation((event, keys) => received.push({ event, keys }));
  invalidateAfterTeamMemberMutation('org-a');
  unsubscribe();

  assert.deepEqual((received[0].event as { scopes: string[] }).scopes, ['team', 'overview', 'monitoring']);
  assert.deepEqual(received[0].keys, dashboardKeysForScopes('org-a', ['team', 'overview', 'monitoring']));
  assert.ok(received[0].keys.every((key) => (key as readonly unknown[])[1] === 'org-a'));
});

test('capacity change invalidates overview, team, monitoring and billing for the tenant', () => {
  const received: Array<{ scopes: string[]; reason: string }> = [];
  const unsubscribe = subscribeDashboardInvalidation((event) => received.push(event));
  invalidateAfterCapacityChange('org-capacity');
  unsubscribe();
  assert.deepEqual(received, [{ organizationId: 'org-capacity', scopes: ['overview', 'team', 'monitoring', 'billing'], reason: 'CAPACITY_CHANGED' }]);
});

test('each SSE scope resolves to tenant-scoped query key prefixes', () => {
  assert.deepEqual(dashboardKeysForScopes('org-1', ['overview']), [['dashboard', 'org-1', 'overview']]);
  assert.deepEqual(dashboardKeysForScopes('org-1', ['team']), [
    ['dashboard', 'org-1', 'team'],
    ['dashboard', 'org-1', 'monitoring', 'members'],
    ['dashboard', 'org-1', 'team', 'capacity'],
    ['dashboard', 'org-1', 'team', 'operational-capacity'],
  ]);
  assert.deepEqual(dashboardKeysForScopes('org-1', ['monitoring']), [
    ['dashboard', 'org-1', 'monitoring', 'members'],
    ['dashboard', 'org-1', 'monitoring'],
  ]);
  assert.deepEqual(dashboardKeysForScopes('org-1', ['billing']), [['dashboard', 'org-1', 'billing']]);
});

test('CAPACITY_CHANGED SSE accepts all expansion scopes and keeps the billing invalidation organization-scoped', () => {
  const event = parseDashboardInvalidation({ organizationId: 'org-a', scopes: ['overview', 'team', 'monitoring', 'billing'], reason: 'CAPACITY_CHANGED' });
  assert.ok(event);
  assert.equal(dispatchDashboardSseEvent('org-a', event!), true);
  assert.equal(dispatchDashboardSseEvent('org-b', event!), false);
  assert.deepEqual(dashboardKeysForScopes(event!.organizationId, event!.scopes).at(-1), ['dashboard', 'org-a', 'billing']);
});

test('monitoring scope prefix includes every section and period key for the selected organization', () => {
  const prefix = dashboardKeysForScopes('org-1', ['monitoring']).find((key) => key[2] === 'monitoring' && key.length === 3)!;
  const keys = [
    dashboardKeys.plans('org-1', 'member-1', '7d'),
    dashboardKeys.activity('org-1', 'member-1', '30d'),
    dashboardKeys.objections('org-1', 'member-1', { from: '2026-09-01', to: '2026-09-05' }),
  ];
  assert.ok(keys.every((key) => prefix.every((part, index) => key[index] === part)));
  assert.ok(keys.every((key) => key[1] === 'org-1'));
});

test('SSE events invalidate only the scoped key for the currently selected organization', () => {
  const received: Array<{ scopes: string[]; keys: readonly unknown[] }> = [];
  const unsubscribe = subscribeDashboardInvalidation((event, keys) => received.push({ scopes: event.scopes, keys }));
  assert.equal(dispatchDashboardSseEvent('org-1', { organizationId: 'org-1', scopes: ['overview'], reason: 'FIELD_PLAN_GENERATED' }), true);
  assert.equal(dispatchDashboardSseEvent('org-1', { organizationId: 'org-1', scopes: ['team'], reason: 'TEAM_CHANGED' }), true);
  assert.equal(dispatchDashboardSseEvent('org-1', { organizationId: 'org-1', scopes: ['monitoring'], reason: 'FIELD_PLAN_GENERATED' }), true);
  assert.equal(dispatchDashboardSseEvent('org-1', { organizationId: 'org-2', scopes: ['overview'], reason: 'CAPACITY_CHANGED' }), false);
  unsubscribe();

  assert.deepEqual(received.map(({ scopes }) => scopes), [['overview'], ['team'], ['monitoring']]);
  assert.deepEqual(received[0].keys, [['dashboard', 'org-1', 'overview']]);
  assert.deepEqual(received[1].keys, [
    ['dashboard', 'org-1', 'team'], ['dashboard', 'org-1', 'monitoring', 'members'],
    ['dashboard', 'org-1', 'team', 'capacity'], ['dashboard', 'org-1', 'team', 'operational-capacity'],
  ]);
  assert.deepEqual(received[2].keys, [
    ['dashboard', 'org-1', 'monitoring', 'members'], ['dashboard', 'org-1', 'monitoring'],
  ]);
});

test('SSE invalidates cached queries for its scopes and ignores cache entries from another organization', async () => {
  dashboardDataCache.clear();
  const overviewA = dashboardKeys.overviewPlans('org-a', '7d');
  const overviewB = dashboardKeys.overviewUsage('org-b', '7d');
  const teamA = dashboardKeys.teamMembers('org-a');
  await Promise.all([
    dashboardDataCache.fetch(overviewA, async () => 'a'),
    dashboardDataCache.fetch(overviewB, async () => 'b'),
    dashboardDataCache.fetch(teamA, async () => 'team'),
  ]);
  dispatchDashboardSseEvent('org-a', { organizationId: 'org-a', scopes: ['overview'], reason: 'FIELD_PLAN_GENERATED' });
  assert.equal(dashboardDataCache.getSnapshot(overviewA).isInvalidated, true);
  assert.equal(dashboardDataCache.getSnapshot(teamA).isInvalidated, false);
  assert.equal(dashboardDataCache.getSnapshot(overviewB).isInvalidated, false);
  dashboardDataCache.clear();
});

test('each SSE scope stales only its matching cache namespace and every monitoring period', async () => {
  dashboardDataCache.clear();
  const overview = dashboardKeys.overviewPlans('org-scope', '7d');
  const team = dashboardKeys.teamMembers('org-scope');
  const members = dashboardKeys.monitoringMembers('org-scope');
  const plans = dashboardKeys.plans('org-scope', 'member', '7d');
  const activity = dashboardKeys.activity('org-scope', 'member', '30d');
  const objections = dashboardKeys.objections('org-scope', 'member', { from: '2026-10-01', to: '2026-10-05' });
  for (const key of [overview, team, members, plans, activity, objections]) {
    await dashboardDataCache.fetch(key, async () => 'cached');
  }

  dispatchDashboardSseEvent('org-scope', { organizationId: 'org-scope', scopes: ['team'], reason: 'TEAM_CHANGED' });
  assert.equal(dashboardDataCache.getSnapshot(team).isInvalidated, true);
  assert.equal(dashboardDataCache.getSnapshot(members).isInvalidated, true);
  assert.equal(dashboardDataCache.getSnapshot(overview).isInvalidated, false);
  assert.equal(dashboardDataCache.getSnapshot(plans).isInvalidated, false);

  dashboardDataCache.clear();
  for (const key of [overview, team, members, plans, activity, objections]) {
    await dashboardDataCache.fetch(key, async () => 'cached');
  }
  dispatchDashboardSseEvent('org-scope', { organizationId: 'org-scope', scopes: ['monitoring'], reason: 'FIELD_PLAN_GENERATED' });
  assert.equal(dashboardDataCache.getSnapshot(members).isInvalidated, true);
  assert.equal(dashboardDataCache.getSnapshot(plans).isInvalidated, true);
  assert.equal(dashboardDataCache.getSnapshot(activity).isInvalidated, true);
  assert.equal(dashboardDataCache.getSnapshot(objections).isInvalidated, true);
  assert.equal(dashboardDataCache.getSnapshot(team).isInvalidated, false);
  assert.equal(dashboardDataCache.getSnapshot(overview).isInvalidated, false);
  dashboardDataCache.clear();
});

test('TEAM_CHANGED refreshes every watched team, overview and monitoring key for that organization', async () => {
  dashboardDataCache.clear();
  const keys = [
    dashboardKeys.teamMembers('org-team-refresh', { limit: 25 }),
    dashboardKeys.teamMembers('org-team-refresh', { q: 'guilherme', limit: 25 }),
    dashboardKeys.capacity('org-team-refresh'),
    dashboardKeys.overviewPlans('org-team-refresh', '7d'),
    dashboardKeys.overviewUsage('org-team-refresh', '30d'),
    dashboardKeys.monitoringMembers('org-team-refresh'),
    dashboardKeys.plans('org-team-refresh', 'bcf1', '7d'),
    dashboardKeys.activity('org-team-refresh', 'bcf1', '15d'),
    dashboardKeys.objections('org-team-refresh', 'bcf1', { from: '2026-10-01', to: '2026-10-05' }),
  ] as const;
  const calls = new Map<string, number>();
  for (const key of keys) {
    const id = JSON.stringify(key);
    await dashboardDataCache.fetch(key, async () => {
      calls.set(id, (calls.get(id) ?? 0) + 1);
      return calls.get(id) === 1 ? 'old' : 'fresh';
    });
  }
  const stopWatching = [
    dashboardDataCache.watch(dashboardKeys.team('org-team-refresh')),
    dashboardDataCache.watch(dashboardKeys.overview('org-team-refresh')),
    dashboardDataCache.watch(dashboardKeys.monitoring('org-team-refresh')),
  ];
  const event = { organizationId: 'org-team-refresh', scopes: ['team', 'overview', 'monitoring'] as ('team' | 'overview' | 'monitoring')[], reason: 'TEAM_CHANGED' as const };
  assert.equal(dispatchDashboardSseEvent('org-team-refresh', event), true);
  assert.equal(dispatchDashboardSseEvent('org-team-refresh', event), true);
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(keys.map((key) => calls.get(JSON.stringify(key))), keys.map(() => 2));
  assert.deepEqual(keys.map((key) => dashboardDataCache.getSnapshot<string>(key).data), keys.map(() => 'fresh'));
  for (const stop of stopWatching) stop();
  dashboardDataCache.clear();
});

test('SSE receive, organization check, scope keys, GET refetch and cache write complete as one flow', async () => {
  dashboardDataCache.clear();
  const organizationId = '20edd9a2-c266-4c05-b29e-6b7c4ed4764b';
  const keys = [
    dashboardKeys.teamMembers(organizationId),
    dashboardKeys.overviewPlans(organizationId, '7d'),
    dashboardKeys.overviewUsage(organizationId, '30d'),
    dashboardKeys.monitoringMembers(organizationId),
    dashboardKeys.plans(organizationId, 'bcfb1ced-0cd9-4de5-b392-b816f852eb1d', '7d'),
    dashboardKeys.activity(organizationId, 'bcfb1ced-0cd9-4de5-b392-b816f852eb1d', '15d'),
    dashboardKeys.objections(organizationId, 'bcfb1ced-0cd9-4de5-b392-b816f852eb1d', { from: '2026-10-01', to: '2026-10-05' }),
  ] as const;
  const getCounts = new Map<string, number>();
  for (const key of keys) {
    const id = JSON.stringify(key);
    await dashboardDataCache.fetch(key, async () => {
      getCounts.set(id, (getCounts.get(id) ?? 0) + 1);
      return getCounts.get(id) === 1 ? 'old-cache' : 'updated-cache';
    });
  }
  const stopWatching = [
    dashboardDataCache.watch(dashboardKeys.team(organizationId)),
    dashboardDataCache.watch(dashboardKeys.overview(organizationId)),
    dashboardDataCache.watch(dashboardKeys.monitoring(organizationId)),
  ];
  const trace: Array<{ stage: string; detail: unknown }> = [];
  const unsubscribe = subscribeDashboardInvalidation((event, invalidatedKeys) => {
    trace.push({ stage: 'dispatch-to-keys', detail: { organizationId: event.organizationId, scopes: event.scopes, keys: invalidatedKeys } });
  });
  let resolveReceived!: () => void;
  const received = new Promise<void>((resolve) => { resolveReceived = resolve; });
  const stream = createDashboardEventStream({
    accessToken: 'access-token', organizationId,
    fetchImpl: async () => new Response(
      ': heartbeat\n\nevent: dashboard.invalidate\ndata: {"organizationId":"20edd9a2-c266-4c05-b29e-6b7c4ed4764b","scopes":["overview","team","monitoring"],"reason":"TEAM_CHANGED"}\n\n',
      { headers: { 'content-type': 'text/event-stream' } },
    ),
    onConnected: () => trace.push({ stage: 'connected', detail: organizationId }),
    onInvalidate: (event) => {
      trace.push({ stage: 'received-and-organization-accepted', detail: event });
      assert.equal(dispatchDashboardSseEvent(organizationId, event), true);
      resolveReceived();
    },
  });
  stream.start();
  await received;
  await new Promise((resolve) => setImmediate(resolve));
  stream.close();
  unsubscribe();

  assert.deepEqual(trace.map(({ stage }) => stage), ['connected', 'received-and-organization-accepted', 'dispatch-to-keys']);
  assert.deepEqual(getCounts.size, keys.length);
  assert.deepEqual(keys.map((key) => getCounts.get(JSON.stringify(key))), keys.map(() => 2));
  assert.deepEqual(keys.map((key) => dashboardDataCache.getSnapshot<string>(key).data), keys.map(() => 'updated-cache'));
  for (const stop of stopWatching) stop();
  dashboardDataCache.clear();
});

test('a TEAM_CHANGED event for another organization does not trigger watched requests', async () => {
  dashboardDataCache.clear();
  const key = dashboardKeys.teamMembers('org-current');
  let calls = 0;
  await dashboardDataCache.fetch(key, async () => { calls += 1; return 'cached'; });
  const stopWatching = dashboardDataCache.watch(dashboardKeys.team('org-current'));
  assert.equal(dispatchDashboardSseEvent('org-current', {
    organizationId: 'org-other', scopes: ['team'], reason: 'TEAM_CHANGED',
  }), false);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls, 1);
  assert.equal(dashboardDataCache.getSnapshot<string>(key).isInvalidated, false);
  stopWatching();
  dashboardDataCache.clear();
});

test('SSE authenticates with the current bearer token, ignores other tenants and heartbeat, and reconnects with safety invalidation', async () => {
  const calls: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];
  const received: unknown[] = [];
  let opened = 0;
  const reconnectInvalidations: string[][] = [];
  const unsubscribe = subscribeDashboardInvalidation((event) => {
    if (event.reason === 'RECONNECTED') reconnectInvalidations.push(event.scopes);
  });
  let stream!: ReturnType<typeof createDashboardEventStream>;
  const fetchImpl: typeof fetch = async (input, init) => {
    calls.push({ input, init });
    const body = calls.length === 1
      ? 'event: heartbeat\ndata: {"organizationId":"org-a","scopes":["overview"],"reason":"CAPACITY_CHANGED"}\n\nevent: dashboard.invalidate\ndata: {"organizationId":"other-org","scopes":["overview"],"reason":"CAPACITY_CHANGED"}\n\nevent: dashboard.invalidate\ndata: {"organizationId":"org-a","scopes":["team"],"reason":"TEAM_CHANGED"}\n\n'
      : ': heartbeat\n\n';
    return new Response(body, { headers: { 'content-type': 'text/event-stream' } });
  };
  stream = createDashboardEventStream({
    accessToken: 'access-token-current',
    organizationId: 'org-a',
    fetchImpl,
    reconnectDelayMs: 1,
    onInvalidate: (event) => received.push(event),
    onConnected: () => {
      opened += 1;
      invalidateDashboardQueries('org-a', ['overview', 'team', 'monitoring'], 'RECONNECTED');
      if (opened === 2) stream.close();
    },
  });
  stream.start();
  await new Promise((resolve) => setTimeout(resolve, 20));
  stream.close();
  unsubscribe();

  assert.ok(calls.length >= 2);
  assert.equal(calls[0].input, '/dashboard/events');
  const headers = new Headers(calls[0].init?.headers);
  assert.equal(headers.get('authorization'), 'Bearer access-token-current');
  assert.equal(headers.get('x-organization-id'), 'org-a');
  assert.equal(calls[0].init?.credentials, 'include');
  assert.equal(opened, 2);
  assert.deepEqual(reconnectInvalidations, [
    ['overview', 'team', 'monitoring'],
    ['overview', 'team', 'monitoring'],
  ]);
  assert.deepEqual(received, [{ organizationId: 'org-a', scopes: ['team'], reason: 'TEAM_CHANGED' }]);
});

test('closing the SSE client prevents automatic reconnect', async () => {
  let calls = 0;
  let stream!: ReturnType<typeof createDashboardEventStream>;
  stream = createDashboardEventStream({
    accessToken: 'token', organizationId: 'org', reconnectDelayMs: 1,
    fetchImpl: async () => { calls += 1; return new Response(': heartbeat\n\n', { headers: { 'content-type': 'text/event-stream' } }); },
    onInvalidate: () => {}, onConnected: () => stream.close(),
  });
  stream.start();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(calls, 1);
});

test('starting the SSE client repeatedly keeps one organization subscription', async () => {
  let calls = 0;
  const stream = createDashboardEventStream({
    accessToken: 'access-token',
    organizationId: 'org-history',
    onInvalidate() {},
    onConnected() {},
    fetchImpl: async (_input, init) => {
      calls += 1;
      await new Promise<void>((resolve) => init?.signal?.addEventListener('abort', () => resolve(), { once: true }));
      return new Response(null);
    },
  });

  stream.start();
  stream.start();
  stream.start();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls, 1);
  stream.close();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls, 1);
});
