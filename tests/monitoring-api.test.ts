import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  ApiError,
  getDashboardMonitoring,
} from '../src/auth/api.ts';
import {
  parseDashboardMonitoring,
  type DashboardMonitoring,
} from '../src/dashboard/monitoring.ts';

const originalFetch = globalThis.fetch;

function installFetch(handler: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>) {
  globalThis.fetch = handler as typeof fetch;
}

const monitoring: DashboardMonitoring = {
  period: { from: '2026-09-19T00:00:00.000Z', to: '2026-09-26T00:00:00.000Z', label: '7 dias' },
  seller: {
    id: 'member/1',
    name: 'Ana Souza',
    phoneE164: '+5511999990000',
    lastUsageAt: '2026-09-25T12:20:00.000Z',
  },
  activity: { activityType: 'FIELD_PLAN_GENERATED', plansGenerated: 3, activeDays: 2, periodDays: 7, averagePlansPerDay: 0.4, averagePlansPerActiveDay: 1.5 },
  objections: [
    { category: 'PRICE_AND_BUDGET', occurrences: 3, lastOccurredAt: null, severity: 'HIGH' },
  ],
};

const realMonitoringResponse = {
  period: {
    from: '2026-09-21T19:42:36.389Z',
    to: '2026-09-28T19:42:36.389Z',
    label: '7d',
  },
  seller: {
    id: 'b14157b4-8aca-4885-b6a5-907a8d41bab1',
    name: 'Vendedor 7002',
    membershipStatus: 'ACTIVE',
    roles: ['SELLER'],
    phoneE164: '+5511999907002',
    lastUsageAt: null,
  },
  activity: { activityType: 'FIELD_PLAN_GENERATED', plansGenerated: 0, activeDays: 0, periodDays: 7, averagePlansPerDay: 0, averagePlansPerActiveDay: 0 },
  objections: [],
};

test.afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('monitoring wrapper sends the encoded membership, period, tenant and bearer headers', async () => {
  let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  installFetch(async (input, init) => {
    request = { input, init };
    return Response.json({ ok: true, data: monitoring });
  });

  const result = await getDashboardMonitoring('at_test', 'org-1', 'member/1', '7d');

  assert.deepEqual(result, monitoring);
  assert.equal(request?.input, '/dashboard/team/members/member%2F1/monitoring?period=7d');
  const headers = new Headers(request?.init?.headers);
  assert.equal(headers.get('authorization'), 'Bearer at_test');
  assert.equal(headers.get('x-organization-id'), 'org-1');
  assert.equal(request?.init?.credentials, 'include');
  assert.equal(request?.init?.cache, 'no-store');
});

test('monitoring wrapper supports published presets and API custom range', async () => {
  const requests: string[] = [];
  installFetch(async (input) => {
    const url = new URL(String(input), 'http://dashboard.test');
    const period = url.searchParams.get('period')!;
    requests.push(String(input));
    const periodDays = period === 'custom' ? 5 : Number(period.replace('d', ''));
    return Response.json({ data: {
      ...monitoring,
      period: { ...monitoring.period, label: period },
      activity: { ...monitoring.activity, periodDays, averagePlansPerDay: periodDays === 15 ? 0.2 : 0.1 },
    } });
  });

  const fifteenDays = await getDashboardMonitoring('at_test', 'org-1', 'member/1', '15d');
  const thirtyDays = await getDashboardMonitoring('at_test', 'org-1', 'member/1', '30d');
  const custom = await getDashboardMonitoring('at_test', 'org-1', 'member/1', { from: '2026-09-01', to: '2026-09-05' });

  assert.equal(fifteenDays.period.label, '15d');
  assert.equal(thirtyDays.period.label, '30d');
  assert.equal(fifteenDays.activity.periodDays, 15);
  assert.equal(fifteenDays.activity.averagePlansPerDay, 0.2);
  assert.equal(thirtyDays.activity.periodDays, 30);
  assert.equal(thirtyDays.activity.averagePlansPerDay, 0.1);
  assert.equal(custom.period.label, 'custom');

  assert.deepEqual(requests, [
    '/dashboard/team/members/member%2F1/monitoring?period=15d',
    '/dashboard/team/members/member%2F1/monitoring?period=30d',
    '/dashboard/team/members/member%2F1/monitoring?period=custom&from=2026-09-01&to=2026-09-05',
  ]);

  await assert.rejects(
    () => getDashboardMonitoring('at_test', 'org-1', 'member-1', { from: '2026-09-05', to: '2026-09-01' }),
    (error: unknown) => error instanceof ApiError
      && error.code === 'INVALID_PERIOD'
      && error.status === 400,
  );
  await assert.rejects(
    () => getDashboardMonitoring('at_test', 'org-1', 'member-1', { from: '2026-02-30', to: '2026-03-01' }),
    (error: unknown) => error instanceof ApiError && error.code === 'INVALID_PERIOD',
  );
  assert.equal(requests.length, 3);
});

test('monitoring parser accepts the published aggregate response', () => {
  assert.deepEqual(parseDashboardMonitoring(monitoring), monitoring);
  assert.deepEqual(
    parseDashboardMonitoring(realMonitoringResponse, realMonitoringResponse.seller.id),
    {
      ...realMonitoringResponse,
      seller: {
        id: realMonitoringResponse.seller.id,
        name: realMonitoringResponse.seller.name,
        phoneE164: realMonitoringResponse.seller.phoneE164,
        lastUsageAt: realMonitoringResponse.seller.lastUsageAt,
      },
    },
  );
});

test('accepts empty objections for 7d and 30d and an uncategorized objection for 15d', async () => {
  const responses = new Map([
    ['7d', { ...realMonitoringResponse, period: { ...realMonitoringResponse.period, label: '7d' }, objections: [] }],
    ['15d', {
      ...realMonitoringResponse,
      period: { ...realMonitoringResponse.period, label: '15d' },
      objections: [{
        category: null,
        occurrences: 1,
        lastOccurredAt: '2026-09-18T16:19:34.32115Z',
        severity: 'LOW',
      }],
    }],
    ['30d', { ...realMonitoringResponse, period: { ...realMonitoringResponse.period, label: '30d' }, objections: [] }],
  ]);
  installFetch(async (input) => {
    const period = new URL(String(input), 'http://dashboard.test').searchParams.get('period')!;
    return Response.json({ ok: true, data: responses.get(period) });
  });

  const results = await Promise.all((['7d', '15d', '30d'] as const).map((period) => (
    getDashboardMonitoring('at_test', 'org-1', realMonitoringResponse.seller.id, period)
  )));

  assert.deepEqual(results.map((result) => result.period.label), ['7d', '15d', '30d']);
  assert.deepEqual(results[0].objections, []);
  assert.deepEqual(results[1].objections[0], {
    category: null,
    occurrences: 1,
    lastOccurredAt: '2026-09-18T16:19:34.32115Z',
    severity: 'LOW',
  });
  assert.deepEqual(results[2].objections, []);
});

test('monitoring parser accepts the contract empty-data seller without Campo phone assignment', () => {
  const emptyDataResponse = {
    ...realMonitoringResponse,
    seller: {
      ...realMonitoringResponse.seller,
      id: 'owner-without-phone',
      name: 'Owner',
      membershipStatus: 'ACTIVE',
      roles: ['OWNER'],
      phoneE164: null,
    },
  };

  assert.equal(parseDashboardMonitoring(emptyDataResponse, 'owner-without-phone').seller.phoneE164, null);
});

test('monitoring parser preserves API category metadata and tolerates its temporary absence', () => {
  const objection = {
    category: 'PRICE_AND_BUDGET',
    categoryMetadata: {
      code: 'PRICE_AND_BUDGET',
      label: 'Preço e orçamento',
      description: 'Questões relacionadas a preço e orçamento.',
    },
    occurrences: 38,
    lastOccurredAt: null,
    severity: 'HIGH',
  };
  const withMetadata = parseDashboardMonitoring({
    ...realMonitoringResponse,
    objections: [objection],
  });
  const withoutMetadata = parseDashboardMonitoring({
    ...realMonitoringResponse,
    objections: [{ ...objection, categoryMetadata: undefined }],
  });

  assert.deepEqual(withMetadata.objections[0].categoryMetadata, objection.categoryMetadata);
  assert.equal(withoutMetadata.objections[0].categoryMetadata, undefined);
});

test('monitoring parser accepts a historical uncategorized objection with nullable metadata fields', () => {
  const objection = {
    category: null,
    categoryMetadata: { code: null, label: 'Sem categoria', description: null },
    occurrences: 3,
    lastOccurredAt: null,
    severity: 'LOW',
  };

  const result = parseDashboardMonitoring({
    ...realMonitoringResponse,
    objections: [objection],
  });

  assert.deepEqual(result.objections[0], objection);
});

test('monitoring parser rejects missing or malformed new activity fields without legacy fallback', () => {
  for (const invalid of [
    { ...monitoring, activity: { ...monitoring.activity, plansGenerated: '3' } },
    { ...monitoring, objections: [{ category: 'PRICE_AND_BUDGET', occurrences: 1, lastOccurredAt: null, severity: 'UNKNOWN' }] },
    { ...monitoring, activity: { ...monitoring.activity, activityType: 'CONVERSATION' } },
    { ...monitoring, activity: undefined },
    { ...monitoring, seller: { ...monitoring.seller, name: '' } },
    { ...monitoring, seller: { ...monitoring.seller, phoneE164: 123 } },
    { ...monitoring, seller: { ...monitoring.seller, lastUsageAt: 'invalid-date' } },
  ]) {
    assert.throws(() => parseDashboardMonitoring(invalid));
  }
});
