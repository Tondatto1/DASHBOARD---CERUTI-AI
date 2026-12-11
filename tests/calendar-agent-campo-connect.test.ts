import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { login } from '../src/auth/api.ts';
import { ApiError } from '../src/auth/api.ts';
import { AGENT_CAMPO_OAUTH_ATTEMPT_STORAGE_KEY, agentCampoCalendarConnectError, agentCampoWhatsAppUrl, beginAgentCampoCalendarOAuthAttempt, confirmsAgentCampoCalendarConnection, redeemAgentCampoCalendarTicket, safeGoogleAuthorizationUrl, takeAgentCampoCalendarTicket, takeAgentCampoOAuthCallback, verifyAgentCampoCalendarOAuthResult } from '../src/calendar/agent-campo-connect.ts';
import { AgentCampoCalendarConnect } from '../src/components/AgentCampoCalendarConnect.tsx';

const validTicket = 'abcdefghijklmnopqrstuvwxyz123456';
const validResultToken = 'a'.repeat(64);
const authorizationUrl = 'https://accounts.google.com/o/oauth2/v2/auth?client_id=client&state=state';
const originalFetch = globalThis.fetch;
test.afterEach(() => { globalThis.fetch = originalFetch; });

test('captures the one-time ticket in memory and removes it from the route before rendering', () => {
  let replacement: string | URL | null | undefined;
  const ticket = takeAgentCampoCalendarTicket(
    { pathname: '/calendar/connect', search: `?tab=calendario&ticket=${validTicket}`, hash: '' },
    { state: null, replaceState: (_state, _title, url) => { replacement = url; } },
  );
  assert.equal(ticket, validTicket);
  assert.equal(replacement, '/calendar/connect?tab=calendario');
  assert.equal(takeAgentCampoCalendarTicket(
    { pathname: '/calendar/connect', search: '?ticket=short', hash: '' },
    { state: null, replaceState: () => undefined },
  ), null);
  assert.equal(takeAgentCampoCalendarTicket(
    { pathname: '/', search: `?ticket=${validTicket}`, hash: '' },
    { state: null, replaceState: () => undefined },
  ), null);
});

test('the connection page never redeems a ticket during render and requires an explicit click', async () => {
  let calls = 0;
  globalThis.fetch = (async () => { calls += 1; throw new Error('unexpected request'); }) as typeof fetch;
  const html = renderToStaticMarkup(React.createElement(AgentCampoCalendarConnect, { ticket: validTicket, accessToken: 'session-token', organizationId: 'organization-1' }));
  assert.match(html, /Conecte seu Google Calendar/u);
  assert.match(html, /Conectar com Google/u);
  assert.equal(calls, 0);
  const missing = renderToStaticMarkup(React.createElement(AgentCampoCalendarConnect, { ticket: null }));
  assert.match(missing, /Link de conexão indisponível/u);
  assert.doesNotMatch(missing, /Conectar com Google/u);
  assert.equal(calls, 0);
});

test('redeems once with the existing authenticated same-origin client and selected organization', async () => {
  const calls: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];
  globalThis.fetch = (async (input, init) => {
    calls.push({ input, init });
    if (input === '/identity/login') return Response.json({ ok: true, session: { accessToken: 'calendar-session', accessExpiresAt: '' } });
    return Response.json({ ok: true, data: { authorizationUrl, expiresAt: new Date(Date.now() + 600_000).toISOString(), source: 'AGENT_CAMPO' } });
  }) as typeof fetch;
  const access = await login('calendar@example.test', 'offline-test-only');
  const result = await redeemAgentCampoCalendarTicket(access.accessToken, 'organization-1', validTicket);
  assert.equal(result.authorizationUrl, authorizationUrl);
  assert.equal(calls.length, 2);
  const redeem = calls[1];
  assert.equal(redeem.input, '/dashboard/calendar/connection-link/redeem');
  assert.equal(redeem.init?.method, 'POST');
  assert.equal(redeem.init?.credentials, 'include');
  assert.equal(redeem.init?.cache, 'no-store');
  const headers = new Headers(redeem.init?.headers);
  assert.equal(headers.get('authorization'), 'Bearer calendar-session');
  assert.equal(headers.get('x-organization-id'), 'organization-1');
  assert.equal(headers.get('content-type'), 'application/json');
  assert.equal(headers.has('origin'), false, 'the browser controls Origin');
  assert.deepEqual(JSON.parse(String(redeem.init?.body)), { ticket: validTicket });
});

test('rejects open redirects, expired responses, and non-Agent Campo redemption responses', async (t) => {
  assert.throws(() => safeGoogleAuthorizationUrl('https://attacker.example/authorize'), (error: unknown) => (error as ApiError).code === 'INVALID_API_RESPONSE');
  assert.throws(() => safeGoogleAuthorizationUrl('http://accounts.google.com/o/oauth2/v2/auth'), (error: unknown) => (error as ApiError).code === 'INVALID_API_RESPONSE');
  assert.throws(() => safeGoogleAuthorizationUrl('https://accounts.google.com.evil.example/o/oauth2/v2/auth'), (error: unknown) => (error as ApiError).code === 'INVALID_API_RESPONSE');
  assert.equal(safeGoogleAuthorizationUrl(authorizationUrl), authorizationUrl);

  globalThis.fetch = (async () => Response.json({ ok: true, session: { accessToken: 'calendar-session', accessExpiresAt: '' } })) as typeof fetch;
  const access = await login('calendar@example.test', 'offline-test-only');
  globalThis.fetch = (async () => Response.json({ ok: true, data: { authorizationUrl, expiresAt: new Date(Date.now() - 1_000).toISOString(), source: 'AGENT_CAMPO' } })) as typeof fetch;
  await assert.rejects(redeemAgentCampoCalendarTicket(access.accessToken, 'organization-1', validTicket), (error: unknown) => (error as ApiError).code === 'INVALID_API_RESPONSE');

  globalThis.fetch = (async () => Response.json({ ok: true, data: { authorizationUrl, expiresAt: new Date(Date.now() + 600_000).toISOString(), source: 'DASHBOARD' } })) as typeof fetch;
  await assert.rejects(redeemAgentCampoCalendarTicket(access.accessToken, 'organization-1', validTicket), (error: unknown) => (error as ApiError).code === 'INVALID_API_RESPONSE');
  t.after(() => { globalThis.fetch = originalFetch; });
});

test('validates callback result by the authenticated organization and keeps the check read-only', async () => {
  const calls: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];
  globalThis.fetch = (async (input, init) => {
    calls.push({ input, init });
    if (input === '/identity/login') return Response.json({ ok: true, session: { accessToken: 'calendar-session', accessExpiresAt: '' } });
    return Response.json({ ok: true, data: { result: 'CONNECTED_NOW', provider: 'google', connectedAt: '2026-12-11T12:00:00.000Z', lastSuccessfulSyncAt: null, syncStatus: 'QUEUED' } });
  }) as typeof fetch;
  const access = await login('calendar@example.test', 'offline-test-only');
  const result = await verifyAgentCampoCalendarOAuthResult(access.accessToken, 'organization-1', validResultToken);
  assert.equal(result.result, 'CONNECTED_NOW');
  assert.equal(calls[1].input, `/dashboard/calendar/oauth/result?resultToken=${validResultToken}`);
  assert.equal(calls[1].init?.method, undefined);
  assert.equal(new Headers(calls[1].init?.headers).get('x-organization-id'), 'organization-1');
  assert.equal(new Headers(calls[1].init?.headers).get('authorization'), 'Bearer calendar-session');
  await assert.rejects(verifyAgentCampoCalendarOAuthResult(access.accessToken, 'organization-1', 'not-a-result-token'), (error: unknown) => (error as ApiError).code === 'CALENDAR_OAUTH_RESULT_NOT_FOUND');
});

test('accepts Billing WhatsApp return URLs when present and remains compatible when absent or null', async () => {
  let responseData: Record<string, unknown> = {
    result: 'CONNECTED_NOW', provider: 'google', connectedAt: '2026-12-11T12:00:00.000Z',
    lastSuccessfulSyncAt: null, syncStatus: 'QUEUED',
    whatsappReturnUrl: 'https://wa.me/5511999999999?text=Conectei%20meu%20calend%C3%A1rio',
  };
  globalThis.fetch = (async (input) => input === '/identity/login'
    ? Response.json({ ok: true, session: { accessToken: 'calendar-session', accessExpiresAt: '' } })
    : Response.json({ ok: true, data: responseData })) as typeof fetch;
  const access = await login('calendar@example.test', 'offline-test-only');

  const withUrl = await verifyAgentCampoCalendarOAuthResult(access.accessToken, 'organization-1', validResultToken);
  assert.equal(withUrl.whatsappReturnUrl, 'https://wa.me/5511999999999?text=Conectei%20meu%20calend%C3%A1rio');
  assert.equal(agentCampoWhatsAppUrl(withUrl.whatsappReturnUrl), withUrl.whatsappReturnUrl);

  delete responseData.whatsappReturnUrl;
  const fromOlderBilling = await verifyAgentCampoCalendarOAuthResult(access.accessToken, 'organization-1', validResultToken);
  assert.equal(fromOlderBilling.whatsappReturnUrl, undefined);
  assert.equal(agentCampoWhatsAppUrl(fromOlderBilling.whatsappReturnUrl), null);

  responseData = { ...responseData, whatsappReturnUrl: null };
  const withoutConfiguredLink = await verifyAgentCampoCalendarOAuthResult(access.accessToken, 'organization-1', validResultToken);
  assert.equal(withoutConfiguredLink.whatsappReturnUrl, null);
  assert.equal(agentCampoWhatsAppUrl(withoutConfiguredLink.whatsappReturnUrl), null);

  responseData = { ...responseData, whatsappReturnUrl: 42 };
  await assert.rejects(verifyAgentCampoCalendarOAuthResult(access.accessToken, 'organization-1', validResultToken), (error: unknown) => (error as ApiError).code === 'INVALID_API_RESPONSE');
});

test('absent, expired, and session-incompatible result markers never verify a callback', async () => {
  globalThis.fetch = (async (_input, init) => init?.method === 'POST'
    ? Response.json({ ok: true, session: { accessToken: 'calendar-session', accessExpiresAt: '' } })
    : Response.json({ ok: false, error: { code: 'CALENDAR_OAUTH_RESULT_NOT_FOUND', message: 'private detail' } }, { status: 404 })) as typeof fetch;
  const access = await login('calendar@example.test', 'offline-test-only');
  for (const scenario of ['absent', 'expired', 'other-session'] as const) {
    let observedCode: string | undefined;
    try { await verifyAgentCampoCalendarOAuthResult(access.accessToken, 'organization-1', validResultToken); }
    catch (error) { observedCode = (error as ApiError).code; }
    assert.equal(observedCode, 'CALENDAR_OAUTH_RESULT_NOT_FOUND', scenario);
  }
  assert.equal(confirmsAgentCampoCalendarConnection(null), false);
});

test('only accepts the authenticated Google result for this OAuth attempt', () => {
  const result = { result: 'CONNECTED_NOW' as const, provider: 'google' as const, connectedAt: '2026-12-11T12:00:00.000Z', lastSuccessfulSyncAt: null, syncStatus: 'QUEUED' as const };
  assert.equal(confirmsAgentCampoCalendarConnection(result), true, 'the authenticated Billing result is the confirmation; sync may remain queued');
  assert.equal(confirmsAgentCampoCalendarConnection(result, 'microsoft'), false, 'a manipulated callback provider cannot confirm Google OAuth');
  assert.equal(confirmsAgentCampoCalendarConnection(null), false, 'a preexisting connection is not proof of this attempt');
});

test('retries only transient OAuth result verification failures and keeps the token for verification', async () => {
  let calls = 0;
  globalThis.fetch = (async (input) => {
    if (input === '/identity/login') return Response.json({ ok: true, session: { accessToken: 'calendar-session', accessExpiresAt: '' } });
    calls += 1;
    if (calls === 1) return Response.json({ ok: false, error: { code: 'UPSTREAM_UNAVAILABLE', message: 'temporary' } }, { status: 503 });
    return Response.json({ ok: true, data: { result: 'CONNECTED_NOW', provider: 'google', connectedAt: '2026-12-11T12:00:00.000Z', lastSuccessfulSyncAt: null, syncStatus: 'QUEUED' } });
  }) as typeof fetch;
  const access = await login('calendar@example.test', 'offline-test-only');
  const result = await verifyAgentCampoCalendarOAuthResult(access.accessToken, 'organization-1', validResultToken);
  assert.equal(result.result, 'CONNECTED_NOW');
  assert.equal(calls, 2);
});

test('captures Agent Campo callback metadata, removes transient parameters, and preserves other query values', () => {
  let replacement: string | URL | null | undefined;
  const href = `https://dashboard.ceruti.test/?tab=crm&calendarOAuth=success&provider=google&source=agent_campo&resultToken=${validResultToken}`;
  const callback = takeAgentCampoOAuthCallback({ href }, { state: { entry: 1 }, replaceState: (_state, _title, url) => { replacement = url; } });
  assert.equal(callback?.source, 'AGENT_CAMPO');
  assert.equal(callback?.resultToken, validResultToken);
  assert.equal(replacement, `/?tab=calendario`);
  assert.equal(callback?.cleanUrl, '/?tab=crm');
  const invalid = takeAgentCampoOAuthCallback(
    { href: 'https://dashboard.ceruti.test/?calendarOAuth=success&provider=google&source=agent_campo&resultToken=forged' },
    { state: null, replaceState: () => undefined },
  );
  assert.equal(invalid?.resultToken, null);

  const storageValues = new Map<string, string>();
  const storage = {
    getItem: (key: string) => storageValues.get(key) ?? null,
    setItem: (key: string, value: string) => { storageValues.set(key, value); },
    removeItem: (key: string) => { storageValues.delete(key); },
  };
  beginAgentCampoCalendarOAuthAttempt(storage, 1_000);
  assert.equal(storage.getItem(AGENT_CAMPO_OAUTH_ATTEMPT_STORAGE_KEY), '1000');
  const sourceRemovedButResultTokenRetained = takeAgentCampoOAuthCallback(
    { href: `https://dashboard.ceruti.test/?calendarOAuth=success&provider=google&resultToken=${validResultToken}` },
    { state: null, replaceState: (_state, _title, url) => { replacement = url; } },
    storage,
    2_000,
  );
  assert.equal(sourceRemovedButResultTokenRetained?.source, 'AGENT_CAMPO');
  assert.equal(sourceRemovedButResultTokenRetained?.resultToken, validResultToken);
  assert.equal(replacement, `/?tab=calendario`);
  assert.equal(storage.getItem(AGENT_CAMPO_OAUTH_ATTEMPT_STORAGE_KEY), null);

  beginAgentCampoCalendarOAuthAttempt(storage, 1_000);
  const bothMarkersRemoved = takeAgentCampoOAuthCallback(
    { href: 'https://dashboard.ceruti.test/?calendarOAuth=success&provider=google' },
    { state: null, replaceState: (_state, _title, url) => { replacement = url; } },
    storage,
    2_000,
  );
  assert.equal(bothMarkersRemoved?.source, 'AGENT_CAMPO');
  assert.equal(bothMarkersRemoved?.resultToken, null);
  assert.equal(confirmsAgentCampoCalendarConnection(null), false);

  beginAgentCampoCalendarOAuthAttempt(storage, 1_000);
  const expiredAttemptMarker = takeAgentCampoOAuthCallback(
    { href: 'https://dashboard.ceruti.test/?calendarOAuth=success&provider=google' },
    { state: null, replaceState: () => undefined },
    storage,
    1_000 + 30 * 60 * 1000 + 1,
  );
  assert.equal(expiredAttemptMarker, null);
});

test('maps documented redemption errors without exposing API detail and validates Billing WhatsApp URLs', () => {
  assert.match(agentCampoCalendarConnectError(new ApiError('private', 403, 'CALENDAR_CONNECT_TICKET_SESSION_MISMATCH')).message, /Este link pertence a outro acesso/u);
  assert.match(agentCampoCalendarConnectError(new ApiError('private', 403, 'CALENDAR_ENTITLEMENT_REQUIRED')).message, /não está disponível/u);
  assert.match(agentCampoCalendarConnectError(new ApiError('private', 403, 'CALENDAR_CONNECT_TICKET_CSRF_REJECTED')).message, /solicite um novo link/u);
  assert.match(agentCampoCalendarConnectError(new ApiError('private', 409, 'CALENDAR_CONNECT_TICKET_INVALID')).message, /expirou ou já foi utilizado/u);
  assert.match(agentCampoCalendarConnectError(new ApiError('private', 503, 'CALENDAR_INTEGRATION_UNAVAILABLE')).message, /Não foi possível conectar/u);
  assert.equal(agentCampoWhatsAppUrl(undefined), null);
  assert.equal(agentCampoWhatsAppUrl('https://wa.me/5511999999999?text=Conectei%20meu%20calend%C3%A1rio'), 'https://wa.me/5511999999999?text=Conectei%20meu%20calend%C3%A1rio');
  assert.equal(agentCampoWhatsAppUrl('https://WA.ME/5511999999999'), 'https://wa.me/5511999999999');
  assert.equal(agentCampoWhatsAppUrl('http://wa.me/5511999999999'), null);
  assert.equal(agentCampoWhatsAppUrl('https://wa.me.evil.example/5511999999999'), null);
  assert.equal(agentCampoWhatsAppUrl('https://evil.example/5511999999999'), null);
  assert.equal(agentCampoWhatsAppUrl('https://user@wa.me/5511999999999'), null);
  assert.equal(agentCampoWhatsAppUrl('https://wa.me:8443/5511999999999'), null);
  assert.equal(agentCampoWhatsAppUrl('https://wa.me/not-a-phone'), null);
  assert.equal(agentCampoWhatsAppUrl('https://wa.me/+5511999999999'), null);
});

test('Vercel routes the connection page to the SPA without caching or forwarding its ticket as a referrer', async () => {
  const vercel = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8')) as {
    rewrites?: Array<{ source?: string; destination?: string }>;
    headers?: Array<{ source?: string; headers?: Array<{ key?: string; value?: string }> }>;
  };
  assert.ok(vercel.rewrites?.some((rewrite) => rewrite.source === '/calendar/connect' && rewrite.destination === '/index.html'));
  const headers = vercel.headers?.find((entry) => entry.source === '/calendar/connect')?.headers ?? [];
  assert.ok(headers.some((header) => header.key?.toLowerCase() === 'cache-control' && header.value?.includes('no-store')));
  assert.ok(headers.some((header) => header.key?.toLowerCase() === 'referrer-policy' && header.value === 'no-referrer'));
});

test('login and organization selection resume the in-memory ticket without an automatic redeem', async () => {
  const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const entry = await readFile(new URL('../src/main.tsx', import.meta.url), 'utf8');
  const page = await readFile(new URL('../src/components/AgentCampoCalendarConnect.tsx', import.meta.url), 'utf8');
  assert.match(entry, /takeAgentCampoCalendarTicket\(window\.location, window\.history\)/u);
  assert.match(entry, /initialCalendarConnectTicket=\{initialCalendarConnectTicket\}/u);
  assert.match(app, /isCalendarConnectRoute && authState\.status === "authenticated"[\s\S]*ticket=\{initialCalendarConnectTicket\}[\s\S]*accessToken=\{authState\.accessToken\}[\s\S]*organizationId=\{authState\.session\.organization\.id\}/u);
  assert.match(app, /authState\.status === "organization-selection" && authState\.accessToken/u);
  assert.match(app, /page = <Login onLogin=\{handleLogin\}/u);
  assert.match(page, /if \(!ticket \|\| !accessToken \|\| !organizationId \|\| startedRef\.current\) return/u);
  assert.match(page, /startedRef\.current = true/u);
  assert.match(page, /!missingTicket && !error && <button/u, 'a failed single-use request cannot be retried from the same page');
  assert.match(app, /initialAgentCampoOAuthCallback=\{initialAgentCampoOAuthCallback\}/u);
});
