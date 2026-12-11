import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { login, ApiError } from '../src/auth/api.ts';
import { getGoogleCalendarSources, saveGoogleCalendarSources } from '../src/calendar/api.ts';

const originalFetch = globalThis.fetch;
test.afterEach(() => { globalThis.fetch = originalFetch; });

test('loads every Google source page and preserves Billing selections and permissions', async () => {
  const calls: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];
  globalThis.fetch = (async (input, init) => {
    calls.push({ input, init });
    if (input === '/identity/login') return Response.json({ ok: true, session: { accessToken: 'calendar-session', accessExpiresAt: '' } });
    if (String(input) === '/dashboard/calendar/connections/me/calendars') return Response.json({ ok: true, data: {
      items: [{ calendarId: 'primary', displayName: 'Principal', timeZone: 'America/Sao_Paulo', accessRole: 'owner', canRead: true, canWrite: true, selected: true, defaultForWrites: true }],
      nextPageToken: 'page-2',
    } });
    if (String(input).includes('pageToken=page-2')) return Response.json({ ok: true, data: {
      items: [{ calendarId: 'shared', displayName: 'Compartilhado', timeZone: null, accessRole: 'reader', canRead: true, canWrite: false, selected: false, defaultForWrites: false }],
      nextPageToken: null,
    } });
    return Response.json({ ok: true, data: { selectedCalendarIds: ['primary'], defaultWriteCalendarId: 'primary' } });
  }) as typeof fetch;
  const access = await login('calendar@example.test', 'offline-test-only');
  const sources = await getGoogleCalendarSources(access.accessToken, 'organization-1');
  assert.deepEqual(sources.map(({ calendarId, selected, canWrite }) => ({ calendarId, selected, canWrite })), [
    { calendarId: 'primary', selected: true, canWrite: true },
    { calendarId: 'shared', selected: false, canWrite: false },
  ]);
  assert.equal(calls[1].input, '/dashboard/calendar/connections/me/calendars');
  assert.equal(calls[2].input, '/dashboard/calendar/connections/me/calendars?pageToken=page-2');
  assert.equal(new Headers(calls[2].init?.headers).get('x-organization-id'), 'organization-1');

  await saveGoogleCalendarSources(access.accessToken, 'organization-1', { selectedCalendarIds: ['primary'], defaultWriteCalendarId: 'primary' });
  assert.equal(calls[3].init?.method, 'PUT');
  assert.deepEqual(JSON.parse(String(calls[3].init?.body)), { selectedCalendarIds: ['primary'], defaultWriteCalendarId: 'primary' });
  assert.equal(new Headers(calls[3].init?.headers).get('content-type'), 'application/json');
});

test('propagates the documented missing Calendar List scope error', async () => {
  globalThis.fetch = (async (input) => input === '/identity/login'
    ? Response.json({ ok: true, session: { accessToken: 'calendar-session', accessExpiresAt: '' } })
    : Response.json({ ok: false, error: { code: 'CALENDAR_CALENDAR_LIST_SCOPE_REQUIRED', message: 'private backend detail' } }, { status: 403 })) as typeof fetch;
  const access = await login('calendar@example.test', 'offline-test-only');
  await assert.rejects(getGoogleCalendarSources(access.accessToken, 'organization-1'), (error: unknown) => (error as ApiError).code === 'CALENDAR_CALENDAR_LIST_SCOPE_REQUIRED');
});

test('renders calendar management, write-only default choices, and permission recovery', async () => {
  const view = await readFile(new URL('../src/components/CalendarView.tsx', import.meta.url), 'utf8');
  const actions = await readFile(new URL('../src/components/calendar/CalendarConnectionActions.tsx', import.meta.url), 'utf8');
  assert.match(view, /Gerenciar calendários/u);
  assert.match(view, /Somente leitura/u);
  assert.match(view, /Padrão para novos compromissos/u);
  assert.match(view, /aria-label="Calendário principal para novos compromissos"/u);
  assert.match(view, /source\.canWrite && source\.canRead && selected\.includes\(source\.calendarId\)/u);
  assert.doesNotMatch(view, /\{source\.accessRole\}/u);
  assert.match(view, /Autorize o acesso à lista de calendários do Google para selecionar outras agendas\./u);
  assert.match(view, /Atualizar permissões/u);
  assert.match(view, /startCalendarOAuth\(accessToken, organizationId, 'google'\)/u);
  assert.match(view, /setSelectedGoogleCalendarCount\(sources\.filter\(\(source\) => source\.selected\)\.length\)/u);
  assert.match(actions, /selectedCalendarCount == null \? '—' : selectedCalendarCount/u);
  assert.ok(actions.indexOf('Gerenciar calendários') > actions.indexOf('<span>Sincronizar</span>'), 'calendar management stays directly after primary sync action');
  assert.match(actions, /flex flex-wrap items-center gap-2/u, 'actions wrap on narrow mobile rows');
});
