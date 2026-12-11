import { ApiError, request } from '../auth/api';
import { parseOAuthCallback, type OAuthCallbackResult } from './oauth-callback';

export const AGENT_CAMPO_CALENDAR_TICKET_PATTERN = /^[A-Za-z0-9_-]{32,128}$/u;
export const AGENT_CAMPO_OAUTH_ATTEMPT_STORAGE_KEY = 'ceruti_agent_campo_calendar_oauth_started_at';
const OAUTH_RESULT_VALIDITY_MS = 30 * 60 * 1000;
const GOOGLE_AUTHORIZATION_HOST = 'accounts.google.com';
const GOOGLE_AUTHORIZATION_PATH = '/o/oauth2/v2/auth';

export interface TemporarySessionStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function beginAgentCampoCalendarOAuthAttempt(storage: TemporarySessionStorage | undefined, now = Date.now()) {
  try { storage?.setItem(AGENT_CAMPO_OAUTH_ATTEMPT_STORAGE_KEY, String(now)); }
  catch { /* Storage can be disabled; the Billing callback still carries source and resultToken. */ }
}

export function takeAgentCampoCalendarTicket(
  location: { pathname: string; search: string; hash: string },
  history: { state: unknown; replaceState(state: unknown, title: string, url?: string | URL | null): void },
) {
  if (location.pathname !== '/calendar/connect') return null;
  const url = new URL(`${location.pathname}${location.search}${location.hash}`, 'https://dashboard.ceruti.local');
  const ticket = url.searchParams.get('ticket');
  url.searchParams.delete('ticket');
  history.replaceState(history.state, '', `${url.pathname}${url.search}${url.hash}`);
  return ticket && AGENT_CAMPO_CALENDAR_TICKET_PATTERN.test(ticket) ? ticket : null;
}

export function takeAgentCampoOAuthCallback(
  location: { href: string },
  history: { state: unknown; replaceState(state: unknown, title: string, url?: string | URL | null): void },
  storage?: TemporarySessionStorage,
  now = Date.now(),
): OAuthCallbackResult | null {
  const callback = parseOAuthCallback(location.href);
  let pendingAgentCampoAttempt = false;
  try {
    const storedAt = Number(storage?.getItem(AGENT_CAMPO_OAUTH_ATTEMPT_STORAGE_KEY));
    pendingAgentCampoAttempt = Number.isFinite(storedAt) && storedAt > 0 && now - storedAt >= 0 && now - storedAt <= OAUTH_RESULT_VALIDITY_MS;
    storage?.removeItem(AGENT_CAMPO_OAUTH_ATTEMPT_STORAGE_KEY);
  } catch { /* Storage can be disabled; the callback still carries source and resultToken. */ }
  if (!callback || (callback.source !== 'AGENT_CAMPO' && !pendingAgentCampoAttempt)) return null;
  const cleanUrl = new URL(callback.cleanUrl, location.href);
  cleanUrl.searchParams.delete('source');
  cleanUrl.searchParams.delete('resultToken');
  cleanUrl.searchParams.set('tab', 'calendario');
  history.replaceState(history.state, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
  return { ...callback, source: 'AGENT_CAMPO', resultToken: callback.resultToken ?? null };
}

export function safeGoogleAuthorizationUrl(value: unknown): string {
  if (typeof value !== 'string') throw new ApiError('Resposta inválida do calendário.', 502, 'INVALID_API_RESPONSE');
  let url: URL;
  try { url = new URL(value); }
  catch { throw new ApiError('Resposta inválida do calendário.', 502, 'INVALID_API_RESPONSE'); }
  if (url.protocol !== 'https:' || url.hostname !== GOOGLE_AUTHORIZATION_HOST || url.port || url.username || url.password || url.pathname !== GOOGLE_AUTHORIZATION_PATH) {
    throw new ApiError('Resposta inválida do calendário.', 502, 'INVALID_API_RESPONSE');
  }
  return url.toString();
}

export type AgentCampoCalendarRedemption = { authorizationUrl: string; expiresAt: string; source: 'AGENT_CAMPO' };

export async function redeemAgentCampoCalendarTicket(accessToken: string, organizationId: string, ticket: string): Promise<AgentCampoCalendarRedemption> {
  if (!AGENT_CAMPO_CALENDAR_TICKET_PATTERN.test(ticket)) {
    throw new ApiError('Este link expirou ou já foi utilizado.', 409, 'CALENDAR_CONNECT_TICKET_INVALID');
  }
  if (!organizationId.trim()) throw new ApiError('Organização não selecionada.', 409, 'ORGANIZATION_SELECTION_REQUIRED');
  const response = await request<unknown>('/dashboard/calendar/connection-link/redeem', {
    method: 'POST',
    headers: { 'x-organization-id': organizationId, 'content-type': 'application/json' },
    body: JSON.stringify({ ticket }),
  }, accessToken);
  if (!response || typeof response !== 'object' || Array.isArray(response)) {
    throw new ApiError('Resposta inválida do calendário.', 502, 'INVALID_API_RESPONSE');
  }
  const data = response as Partial<AgentCampoCalendarRedemption>;
  const authorizationUrl = safeGoogleAuthorizationUrl(data.authorizationUrl);
  if (data.source !== 'AGENT_CAMPO' || typeof data.expiresAt !== 'string' || !Number.isFinite(Date.parse(data.expiresAt)) || Date.parse(data.expiresAt) <= Date.now()) {
    throw new ApiError('Resposta inválida do calendário.', 502, 'INVALID_API_RESPONSE');
  }
  return { authorizationUrl, expiresAt: data.expiresAt, source: 'AGENT_CAMPO' };
}

export interface AgentCampoCalendarOAuthResult {
  result: 'CONNECTED_NOW';
  provider: 'google';
  connectedAt: string;
  lastSuccessfulSyncAt: string | null;
  syncStatus: 'IDLE' | 'QUEUED' | 'SYNCING' | 'SUCCEEDED' | 'FAILED' | 'REAUTH_REQUIRED';
  whatsappReturnUrl?: string | null;
}

export function confirmsAgentCampoCalendarConnection(
  result: AgentCampoCalendarOAuthResult | null,
  callbackProvider: string = 'google',
) {
  return Boolean(result
    && callbackProvider === 'google'
    && result.result === 'CONNECTED_NOW'
    && result.provider === 'google');
}

export async function verifyAgentCampoCalendarOAuthResult(accessToken: string, organizationId: string, resultToken: string, signal?: AbortSignal): Promise<AgentCampoCalendarOAuthResult> {
  if (!/^[0-9a-f]{64}$/u.test(resultToken)) throw new ApiError('Resultado de conexão indisponível.', 404, 'CALENDAR_OAUTH_RESULT_NOT_FOUND');
  const params = new URLSearchParams({ resultToken });
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const raw = await request<unknown>(`/dashboard/calendar/oauth/result?${params}`, {
        headers: { 'x-organization-id': organizationId }, signal,
      }, accessToken);
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new ApiError('Resposta inválida do calendário.', 502, 'INVALID_API_RESPONSE');
      const data = raw as Partial<AgentCampoCalendarOAuthResult>;
      const validSyncStatuses = ['IDLE', 'QUEUED', 'SYNCING', 'SUCCEEDED', 'FAILED', 'REAUTH_REQUIRED'];
      if (data.result !== 'CONNECTED_NOW' || data.provider !== 'google' || typeof data.connectedAt !== 'string'
        || !Number.isFinite(Date.parse(data.connectedAt))
        || !(data.lastSuccessfulSyncAt === null || (typeof data.lastSuccessfulSyncAt === 'string' && Number.isFinite(Date.parse(data.lastSuccessfulSyncAt))))
        || (Object.prototype.hasOwnProperty.call(data, 'whatsappReturnUrl') && data.whatsappReturnUrl !== null && typeof data.whatsappReturnUrl !== 'string')
        || !validSyncStatuses.includes(String(data.syncStatus))) {
        throw new ApiError('Resposta inválida do calendário.', 502, 'INVALID_API_RESPONSE');
      }
      return data as AgentCampoCalendarOAuthResult;
    } catch (error) {
      lastError = error;
      const transient = error instanceof TypeError || (error instanceof ApiError && [408, 429, 500, 502, 503, 504].includes(error.status));
      if (!transient || attempt === 2 || signal?.aborted) throw error;
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => { signal?.removeEventListener('abort', abort); resolve(); }, 250 * (attempt + 1));
        const abort = () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); };
        signal?.addEventListener('abort', abort, { once: true });
        if (signal?.aborted) abort();
      });
    }
  }
  throw lastError;
}

export function agentCampoCalendarConnectError(error: unknown) {
  const value = error as Partial<ApiError> | null;
  const status = value?.status;
  const code = value?.code;
  if (status === 401 || code === 'INVALID_SESSION') return { kind: 'session' as const, message: 'Sua sessão expirou. Entre novamente para continuar.' };
  if (code === 'CALENDAR_CONNECT_TICKET_SESSION_MISMATCH') return { kind: 'session-mismatch' as const, message: 'Este link pertence a outro acesso. Entre com a conta e a organização vinculadas ao Agent Campo para continuar.' };
  if (code === 'CALENDAR_ENTITLEMENT_REQUIRED') return { kind: 'entitlement' as const, message: 'O calendário não está disponível para este acesso.' };
  if (code === 'CALENDAR_CONNECT_TICKET_CSRF_REJECTED') return { kind: 'csrf' as const, message: 'Não foi possível validar esta solicitação. Volte ao Agent Campo e solicite um novo link.' };
  if (code === 'CALENDAR_CONNECT_TICKET_INVALID' || status === 409) return { kind: 'invalid' as const, message: 'Este link expirou ou já foi utilizado. Volte ao Agent Campo pelo WhatsApp e solicite um novo link de conexão.' };
  if (code === 'CALENDAR_INTEGRATION_UNAVAILABLE' || status === 503) return { kind: 'unavailable' as const, message: 'Não foi possível conectar seu calendário neste momento. Tente novamente mais tarde pelo Agent Campo.' };
  return { kind: 'unknown' as const, message: 'Não foi possível concluir a conexão. Volte ao Agent Campo e solicite um novo link.' };
}

export function agentCampoWhatsAppUrl(value: unknown) {
  if (typeof value !== 'string' || !value.trim()) return null;
  let url: URL;
  try { url = new URL(value); }
  catch { return null; }
  const authority = url.href.match(/^https:\/\/([^/?#]*)/iu)?.[1] ?? '';
  if (url.protocol !== 'https:' || url.hostname !== 'wa.me' || url.port || url.username || url.password
    || authority.includes('@') || !/^\/[1-9][0-9]{7,14}$/u.test(url.pathname)) return null;
  return url.toString();
}
