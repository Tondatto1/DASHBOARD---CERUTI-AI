import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApiError } from '../src/auth/api.ts';
import {
  calendarMemberActions,
  calendarApiErrorMessage,
  calendarRetryAfterAt,
  disconnectCalendar,
  loadCalendarTeam,
  assertCalendarEventsBelongToMembership,
  formatCalendarEventDate,
  formatCalendarEventDay,
  formatCalendarEventTimeRange,
  getCalendarConnections,
  getCalendarEvents,
  getCalendarSyncStatus,
  loadAllCalendarPages,
  parseCalendarConnection,
  parseCalendarEvent,
  parseOAuthCallback,
  requestCalendarSync,
  startCalendarOAuth,
  toggleExpandedMembership,
  type CalendarEventDTO,
} from '../src/calendar/api.ts';

const originalFetch = globalThis.fetch;
test.afterEach(() => { globalThis.fetch = originalFetch; });

const event: CalendarEventDTO = {
  id: 'event-1', ownerMembershipId: 'member-1', ownerName: 'Ana', provider: 'google', status: 'CONFIRMED',
  title: 'Reunião', start: { kind: 'dateTime', dateTime: '2026-10-19T09:30:00-03:00', timeZone: 'America/Sao_Paulo' },
  end: { kind: 'dateTime', dateTime: '2026-10-19T11:00:00-03:00', timeZone: 'America/Sao_Paulo' },
  recurrence: { isOccurrence: true, seriesId: 'series-1', originalStart: '2026-10-12T09:30:00-03:00' }, updatedAt: null,
};

test('event parser accepts documented DTO fields and does not add protected metadata', () => {
  const parsed = parseCalendarEvent({ ...event, description: 'secret', attendees: ['hidden'], originalEventUrl: 'https://private' });
  assert.equal(parsed.ownerMembershipId, 'member-1');
  assert.equal(parsed.title, 'Reunião');
  assert.equal(parsed.recurrence?.isOccurrence, true);
  assert.equal('description' in parsed, false);
  assert.equal('attendees' in parsed, false);
  assert.equal('originalEventUrl' in parsed, false);
});

test('optional source metadata is accepted while older event responses remain compatible', () => {
  const oldContract = parseCalendarEvent(event);
  assert.equal('sourceId' in oldContract, false);
  const withSource = parseCalendarEvent({ ...event, sourceId: 'primary', sourceName: 'Agenda de vendas', sourceColor: '#008f39' });
  assert.equal(withSource.sourceId, 'primary');
  assert.equal(withSource.sourceName, 'Agenda de vendas');
  assert.equal(withSource.sourceColor, '#008f39');
  assert.equal(parseCalendarEvent({ ...event, sourceId: null, sourceName: null, sourceColor: null }).sourceId, null);
});

test('connection parser preserves documented sync and account fields only', () => {
  const parsed = parseCalendarConnection({
    membershipId: 'member-1', memberName: 'Ana', provider: 'microsoft', status: 'REAUTH_REQUIRED',
    accountEmail: 'ana@example.test', connectedAt: '2026-10-01T10:00:00Z', lastSuccessfulSyncAt: null,
    syncStatus: 'REAUTH_REQUIRED', lastErrorCode: 'TOKEN_EXPIRED', oauthToken: 'secret', organizationId: 'other-org',
  });
  assert.equal(parsed.membershipId, 'member-1');
  assert.equal(parsed.provider, 'microsoft');
  assert.equal(parsed.accountEmail, 'ana@example.test');
  assert.equal(parsed.lastSuccessfulSyncAt, null);
  assert.equal(parsed.syncStatus, 'REAUTH_REQUIRED');
  assert.equal('oauthToken' in parsed, false);
  assert.equal('organizationId' in parsed, false);
});

test('all-day event uses its date-only start and treats its end as exclusive', () => {
  const allDay = parseCalendarEvent({
    ...event,
    start: { kind: 'date', date: '2026-10-19', timeZone: null },
    end: { kind: 'date', date: '2026-10-20', timeZone: null },
    recurrence: null,
  });
  assert.match(formatCalendarEventDate(allDay), /19\/out/iu);
  assert.doesNotMatch(formatCalendarEventDate(allDay), /20\/out/u);
});

test('datetime presentation uses local date and start/end times', () => {
  assert.match(formatCalendarEventDate(parseCalendarEvent(event)), /09:30–11:00/u);
});

test('date and time presentation honors the event or display timezone and keeps all-day dates stable', () => {
  const utcEvent = parseCalendarEvent({
    ...event,
    start: { kind: 'dateTime', dateTime: '2026-10-19T12:30:00Z', timeZone: 'America/Sao_Paulo' },
    end: { kind: 'dateTime', dateTime: '2026-10-19T14:00:00Z', timeZone: 'America/Sao_Paulo' },
  });
  assert.match(formatCalendarEventTimeRange(utcEvent), /09:30–11:00/u);
  assert.match(formatCalendarEventTimeRange(utcEvent, 'America/New_York') ?? '', /08:30–10:00/u);
  const allDay = parseCalendarEvent({
    ...event,
    start: { kind: 'date', date: '2026-10-19', timeZone: null },
    end: { kind: 'date', date: '2026-10-20', timeZone: null },
  });
  assert.match(formatCalendarEventDay(allDay, 'America/Los_Angeles'), /19\/OUT/u);
  assert.equal(formatCalendarEventTimeRange(allDay), null);
});

test('cursor pagination returns every page and rejects repeated cursors', async () => {
  const calls: Array<string | undefined> = [];
  const items = await loadAllCalendarPages(async (cursor) => {
    calls.push(cursor);
    return cursor === undefined
      ? { items: ['one'], nextCursor: 'next' }
      : { items: ['two'], nextCursor: null };
  });
  assert.deepEqual(items, ['one', 'two']);
  assert.deepEqual(calls, [undefined, 'next']);
  await assert.rejects(loadAllCalendarPages(async () => ({ items: [], nextCursor: 'repeat' })), /repetiu.*cursor/iu);
});

test('only the authenticated membership may manage its connection', () => {
  const own = calendarMemberActions('member-1', 'member-1', null);
  const colleague = calendarMemberActions('member-2', 'member-1', null);
  const sharedConnection = {
    membershipId: 'member-2', memberName: 'Bia', provider: 'google' as const, status: 'CONNECTED' as const,
    accountEmail: null, connectedAt: '2026-10-01T10:00:00Z', lastSuccessfulSyncAt: null, syncStatus: 'IDLE' as const, lastErrorCode: null,
  };
  const colleagueConnection = calendarMemberActions('member-2', 'member-1', sharedConnection);
  assert.equal(own.canConnect, true);
  assert.equal(own.canSync, false);
  assert.equal(own.canDisconnect, false);
  assert.deepEqual(colleague, { canConnect: false, canSync: false, canDisconnect: false, canReconnect: false });
  assert.deepEqual(colleagueConnection, colleague);
  const ownConnection = calendarMemberActions('member-1', 'member-1', { ...sharedConnection, membershipId: 'member-1' });
  assert.equal(ownConnection.canSync, true);
  assert.equal(ownConnection.canDisconnect, true);
});

test('agenda expansion toggles one membership at a time', () => {
  assert.equal(toggleExpandedMembership(null, 'member-1'), 'member-1');
  assert.equal(toggleExpandedMembership('member-1', 'member-1'), null);
  assert.equal(toggleExpandedMembership('member-1', 'member-2'), 'member-2');
});

test('calendar connection pagination carries tenant, token, and cursor between pages', async () => {
  const requests: Array<{ url: string; headers: Headers }> = [];
  globalThis.fetch = (async (input, init) => {
    requests.push({ url: String(input), headers: new Headers(init?.headers) });
    const cursor = new URL(String(input), 'https://dashboard.ceruti.test').searchParams.get('cursor');
    const connection = {
      membershipId: cursor ? 'member-2' : 'member-1', memberName: cursor ? 'Bia' : 'Ana', provider: 'google',
      status: 'CONNECTED', accountEmail: null, connectedAt: '2026-10-01T10:00:00Z',
      lastSuccessfulSyncAt: null, syncStatus: 'IDLE', lastErrorCode: null,
    };
    return Response.json({ ok: true, data: { items: [connection], nextCursor: cursor ? null : 'opaque' } });
  }) as typeof fetch;
  const result = await getCalendarConnections('token-1', 'org-1');
  assert.deepEqual(result.map((item) => item.membershipId), ['member-1', 'member-2']);
  assert.equal(requests[0]?.headers.get('authorization'), 'Bearer token-1');
  assert.equal(requests[0]?.headers.get('x-organization-id'), 'org-1');
  assert.match(requests[1]?.url ?? '', /cursor=opaque/u);
});

test('event query uses the membership id and RFC3339 range without mixing user ids', async () => {
  let calledUrl = '';
  globalThis.fetch = (async (input) => {
    calledUrl = String(input);
    return Response.json({ ok: true, data: { items: [{ ...event }], nextCursor: null } });
  }) as typeof fetch;
  const result = await getCalendarEvents('token-1', 'org-1', {
    from: '2026-10-19T00:00:00-03:00', to: '2026-10-26T00:00:00-03:00', membershipId: 'membership-42',
  });
  const params = new URL(calledUrl, 'https://dashboard.ceruti.test').searchParams;
  assert.equal(params.get('membershipId'), 'membership-42');
  assert.equal(params.get('from'), '2026-10-19T00:00:00-03:00');
  assert.equal(params.get('to'), '2026-10-26T00:00:00-03:00');
  assert.equal(params.get('limit'), '100');
  assert.equal(result[0]?.ownerMembershipId, 'member-1');
});

test('successful event response accepts the observed nullable updatedAt, all-day, recurring and zoned events', async () => {
  const items = [
    {
      id: 'event-all-day', ownerMembershipId: 'membership-42', ownerName: 'Ana', provider: 'google', status: 'CONFIRMED', title: 'Dia inteiro',
      start: { kind: 'date', date: '2026-12-04', timeZone: null }, end: { kind: 'date', date: '2026-12-05', timeZone: null }, recurrence: null, updatedAt: null,
    },
    {
      id: 'event-occurrence', ownerMembershipId: 'membership-42', ownerName: 'Ana', provider: 'google', status: 'CONFIRMED', title: 'Série semanal',
      start: { kind: 'dateTime', dateTime: '2026-12-04T09:00:00-03:00', timeZone: 'America/Sao_Paulo' },
      end: { kind: 'dateTime', dateTime: '2026-12-04T10:00:00-03:00', timeZone: 'America/Sao_Paulo' },
      recurrence: { isOccurrence: true, seriesId: 'series-1', originalStart: '2026-11-27T09:00:00-03:00' }, updatedAt: null,
    },
    ...Array.from({ length: 4 }, (_, index) => ({
      id: `event-${index}`, ownerMembershipId: 'membership-42', ownerName: 'Ana', provider: 'google', status: 'CONFIRMED', title: `Compromisso ${index}`,
      start: { kind: 'dateTime', dateTime: `2026-12-04T${String(11 + index).padStart(2, '0')}:00:00-03:00`, timeZone: 'America/Sao_Paulo' },
      end: { kind: 'dateTime', dateTime: `2026-12-04T${String(12 + index).padStart(2, '0')}:00:00-03:00`, timeZone: 'America/Sao_Paulo' },
      recurrence: null, updatedAt: '2026-12-03T18:45:00.000Z',
    })),
  ];
  let httpStatus = 0;
  let httpBody: unknown;
  globalThis.fetch = (async () => {
    const response = Response.json({ ok: true, data: { items, nextCursor: null } }, { status: 200 });
    httpStatus = response.status;
    httpBody = await response.clone().json();
    return response;
  }) as typeof fetch;

  const parsed = await getCalendarEvents('token-1', 'org-1', {
    from: '2026-12-01T00:00:00-03:00', to: '2026-12-08T00:00:00-03:00', membershipId: 'membership-42',
  });

  assert.equal(httpStatus, 200);
  assert.equal((httpBody as { data: { items: unknown[] } }).data.items.length, 6);
  assert.equal(parsed.length, 6);
  assert.equal(parsed[0]?.start.kind, 'date');
  assert.equal(parsed[0]?.updatedAt, null);
  assert.equal(parsed[1]?.recurrence?.isOccurrence, true);
  assert.equal(parsed[1]?.start.kind === 'dateTime' ? parsed[1].start.timeZone : null, 'America/Sao_Paulo');
  assert.equal(parsed[2]?.updatedAt, '2026-12-03T18:45:00.000Z');
});

test('malformed event data in a successful HTTP response stays an explicit contract error', async () => {
  globalThis.fetch = (async () => Response.json({ ok: true, data: { items: [{
    ...event,
    start: { kind: 'dateTime', dateTime: '2026-10-19T09:30:00-03:00', timeZone: null },
  }], nextCursor: null } }, { status: 200 })) as typeof fetch;
  await assert.rejects(getCalendarEvents('token-1', 'org-1', {
    from: '2026-10-19T00:00:00-03:00', to: '2026-10-20T00:00:00-03:00', membershipId: 'member-1',
  }), (error: unknown) => error instanceof ApiError && error.status === 502 && error.code === 'INVALID_API_RESPONSE');
});

test('event results are rejected when they cross the requested membership boundary', () => {
  assert.deepEqual(assertCalendarEventsBelongToMembership([event], 'member-1'), [event]);
  assert.throws(() => assertCalendarEventsBelongToMembership([event], 'member-2'), /membership solicitada/u);
});

test('calendar API errors use safe user-facing feedback', () => {
  assert.match(calendarApiErrorMessage(new ApiError('rate limited', 429, 'RATE_LIMITED')), /Aguarde/u);
  assert.match(calendarApiErrorMessage(new ApiError('secret token', 503, 'INTERNAL')), /temporariamente indisponível/u);
  assert.doesNotMatch(calendarApiErrorMessage(new ApiError('secret token', 503, 'INTERNAL')), /secret/u);
});

test('calendar retry deadline honors Retry-After seconds and HTTP date', () => {
  const now = Date.parse('2026-10-16T12:00:00Z');
  assert.equal(calendarRetryAfterAt('30', now), now + 30_000);
  assert.equal(calendarRetryAfterAt('Fri, 16 Oct 2026 12:00:45 GMT', now), now + 45_000);
  assert.equal(calendarRetryAfterAt('invalid', now), null);
});

test('calendar rate limits retain Retry-After and do not perform a retry', async () => {
  let calls = 0;
  globalThis.fetch = (async () => {
    calls += 1;
    return Response.json({ ok: false, error: { code: 'RATE_LIMITED', message: 'wait' } }, { status: 429, headers: { 'Retry-After': '30' } });
  }) as typeof fetch;
  await assert.rejects(getCalendarConnections('token-1', 'org-1'), (error: unknown) => {
    return error instanceof ApiError && error.retryAfter === '30'
      && /30 segundos/u.test(calendarApiErrorMessage(error));
  });
  assert.equal(calls, 1);
});

test('sync status reads the authenticated membership state with tenant headers', async () => {
  let call: { url: string; init?: RequestInit } | undefined;
  globalThis.fetch = (async (input, init) => {
    call = { url: String(input), init };
    return Response.json({ ok: true, data: {
      status: 'SUCCEEDED', lastSuccessfulSyncAt: '2026-10-16T12:00:01.000Z', lastErrorCode: null, queuedAt: '2026-10-16T12:00:00.000Z',
    } });
  }) as typeof fetch;
  const result = await getCalendarSyncStatus('token-1', 'org-1');
  assert.equal(call?.url, '/dashboard/calendar/sync/me');
  assert.equal(call?.init?.method, undefined);
  assert.equal(new Headers(call?.init?.headers).get('authorization'), 'Bearer token-1');
  assert.equal(new Headers(call?.init?.headers).get('x-organization-id'), 'org-1');
  assert.deepEqual(result, {
    status: 'SUCCEEDED', lastSuccessfulSyncAt: '2026-10-16T12:00:01.000Z', lastErrorCode: null, queuedAt: '2026-10-16T12:00:00.000Z',
  });
});

test('OAuth start navigates only with the backend URL and sync uses an idempotency key', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  globalThis.fetch = (async (input, init) => {
    calls.push({ url: String(input), init });
    if (String(input).includes('/oauth/')) return Response.json({ ok: true, data: {
      provider: 'google', authorizationUrl: 'https://accounts.google.com/o/oauth2/auth?state=server-owned', expiresAt: '2026-10-19T12:00:00Z',
    } });
    return Response.json({ ok: true, data: { jobId: 'job-1', status: 'QUEUED' } }, { status: 202 });
  }) as typeof fetch;
  const oauth = await startCalendarOAuth('token-1', 'org-1', 'google');
  assert.equal(oauth.authorizationUrl, 'https://accounts.google.com/o/oauth2/auth?state=server-owned');
  assert.equal(calls[0]?.url, '/dashboard/calendar/oauth/google/start');
  assert.equal(calls[0]?.init?.method, 'POST');
  const queued = await requestCalendarSync('token-1', 'org-1', 'sync-request-01');
  assert.deepEqual(queued, { jobId: 'job-1', status: 'QUEUED' });
  assert.equal(new Headers(calls[1]?.init?.headers).get('idempotency-key'), 'sync-request-01');
});

test('disconnect targets only the authenticated membership endpoint', async () => {
  let call: { url: string; init?: RequestInit } | undefined;
  globalThis.fetch = (async (input, init) => {
    call = { url: String(input), init };
    return Response.json({ ok: true, data: { disconnected: true } });
  }) as typeof fetch;
  await disconnectCalendar('token-1', 'org-1', 'google');
  assert.equal(call?.url, '/dashboard/calendar/connections/me?provider=google');
  assert.equal(call?.init?.method, 'DELETE');
  assert.equal(new Headers(call?.init?.headers).get('x-organization-id'), 'org-1');
});

test('disconnect rejects an API response that did not confirm the connection was disconnected', async () => {
  globalThis.fetch = (async () => Response.json({ ok: true, data: { disconnected: false } })) as typeof fetch;
  await assert.rejects(disconnectCalendar('token-1', 'org-1', 'microsoft'), /desconexão/i);
});

test('calendar SELLER roster uses the active membership without calling the administrative team endpoint', async () => {
  const calls: string[] = [];
  globalThis.fetch = (async (input) => {
    calls.push(String(input));
    return Response.json({ data: { items: [], nextCursor: null } });
  }) as typeof fetch;
  const members = await loadCalendarTeam('token-1', 'org-1', undefined, {
    roles: ['SELLER'], membershipId: 'seller-1', name: 'Vendedora Atual',
  });
  assert.deepEqual(calls, []);
  assert.deepEqual(members.map((member) => member.membershipId), ['seller-1']);
});

test('OAuth callback parser strips only callback parameters and does not return error codes', () => {
  const result = parseOAuthCallback('https://dashboard.ceruti.test/dashboard?tab=calendario&calendarOAuth=error&provider=google&code=SECRET#section');
  assert.deepEqual(result?.feedback, { status: 'error', provider: 'google' });
  assert.equal(result?.cleanUrl, '/dashboard?tab=calendario#section');
  assert.equal(JSON.stringify(result).includes('SECRET'), false);
  assert.equal(parseOAuthCallback('https://dashboard.ceruti.test/?calendarOAuth=success&provider=microsoft')?.cleanUrl, '/');
  assert.equal(parseOAuthCallback(`https://dashboard.ceruti.test${result?.cleanUrl}`), null);
  assert.equal(parseOAuthCallback('https://dashboard.ceruti.test/dashboard?tab=calendario'), null);
});
