import { ApiError, getTeamMembers, request } from '../auth/api';
import { loadAllTeamMembers } from '../dashboard/team';
import { loadMembersForRole } from '../dashboard/role-scope';
import { calendarRangeDayCount } from './ranges';
import type { OAuthCallbackResult } from './oauth-callback';
import type {
  CalendarConnectionDTO, CalendarEventDTO, CalendarEventDateDTO, CalendarProvider, CalendarSyncReason, CalendarSyncStatus, CalendarSyncStatusDTO, CalendarSyncTrackingPhase,
  CalendarCursorPage, GoogleCalendarSourceDTO,
} from './types';

export type {
  CalendarConnectionDTO, CalendarEventDTO, CalendarEventDateDTO, CalendarProvider, CalendarSyncReason, CalendarSyncStatus, CalendarSyncStatusDTO, CalendarSyncTrackingPhase,
} from './types';
export { parseOAuthCallback } from './oauth-callback';
export type { OAuthCallbackResult } from './oauth-callback';
export type CursorPage<T> = CalendarCursorPage<T>;
export type { GoogleCalendarSourceDTO } from './types';

export type OAuthCallbackFeedback = OAuthCallbackResult['feedback'];

function invalidResponse(): never {
  throw new ApiError('Resposta inválida do calendário.', 502, 'INVALID_API_RESPONSE');
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return invalidResponse();
  return value as Record<string, unknown>;
}
function string(value: unknown): string {
  if (typeof value !== 'string' || !value) return invalidResponse();
  return value;
}
function nullableString(value: unknown): string | null {
  if (value === null) return null;
  if (typeof value === 'string') return value;
  return invalidResponse();
}
function provider(value: unknown): CalendarProvider {
  if (value === 'google' || value === 'microsoft') return value;
  return invalidResponse();
}
function syncStatus(value: unknown): CalendarSyncStatus {
  if (['IDLE', 'QUEUED', 'SYNCING', 'SUCCEEDED', 'FAILED', 'REAUTH_REQUIRED'].includes(String(value))) {
    return value as CalendarSyncStatus;
  }
  return invalidResponse();
}

export function parseCalendarConnection(value: unknown): CalendarConnectionDTO {
  const source = object(value);
  if (source.status !== 'CONNECTED' && source.status !== 'REAUTH_REQUIRED') return invalidResponse();
  const connectedAt = string(source.connectedAt);
  const lastSuccessfulSyncAt = nullableString(source.lastSuccessfulSyncAt);
  if (!Number.isFinite(Date.parse(connectedAt)) || (lastSuccessfulSyncAt && !Number.isFinite(Date.parse(lastSuccessfulSyncAt)))) return invalidResponse();
  const lastErrorCode = nullableString(source.lastErrorCode);
  return {
    membershipId: string(source.membershipId), memberName: string(source.memberName), provider: provider(source.provider),
    status: source.status, accountEmail: nullableString(source.accountEmail), connectedAt,
    lastSuccessfulSyncAt, syncStatus: syncStatus(source.syncStatus), lastErrorCode,
  };
}

function parseEventDate(value: unknown): CalendarEventDateDTO {
  const source = object(value);
  if (source.kind === 'dateTime') {
    const dateTime = string(source.dateTime);
    const timeZone = string(source.timeZone);
    if (!Number.isFinite(Date.parse(dateTime))) return invalidResponse();
    return { kind: 'dateTime', dateTime, timeZone };
  }
  if (source.kind === 'date') {
    const date = string(source.date);
    if (source.timeZone !== null) return invalidResponse();
    if (!/^\d{4}-\d{2}-\d{2}$/u.test(date) || !Number.isFinite(Date.parse(`${date}T00:00:00Z`))) return invalidResponse();
    return { kind: 'date', date, timeZone: null };
  }
  return invalidResponse();
}

export function parseCalendarEvent(value: unknown): CalendarEventDTO {
  const source = object(value);
  if (source.status !== 'CONFIRMED' && source.status !== 'CANCELLED') return invalidResponse();
  const recurrenceSource = source.recurrence === null ? null : object(source.recurrence);
  const recurrence = recurrenceSource === null ? null : {
    isOccurrence: typeof recurrenceSource.isOccurrence === 'boolean' ? recurrenceSource.isOccurrence : invalidResponse(),
    seriesId: string(recurrenceSource.seriesId),
    originalStart: string(recurrenceSource.originalStart),
  };
  const updatedAt = nullableString(source.updatedAt);
  if (updatedAt !== null && !Number.isFinite(Date.parse(updatedAt))) return invalidResponse();
  const event: CalendarEventDTO = {
    id: string(source.id), ownerMembershipId: string(source.ownerMembershipId), ownerName: string(source.ownerName),
    provider: provider(source.provider), status: source.status, title: string(source.title),
    start: parseEventDate(source.start), end: parseEventDate(source.end), recurrence,
    updatedAt,
  };
  if (Object.prototype.hasOwnProperty.call(source, 'sourceId')) event.sourceId = nullableString(source.sourceId);
  if (Object.prototype.hasOwnProperty.call(source, 'sourceName')) event.sourceName = nullableString(source.sourceName);
  if (Object.prototype.hasOwnProperty.call(source, 'sourceColor')) event.sourceColor = nullableString(source.sourceColor);
  return event;
}

export function parseCursorPage<T>(value: unknown, parseItem: (item: unknown) => T): CursorPage<T> {
  const source = object(value);
  if (!Array.isArray(source.items)) return invalidResponse();
  return { items: source.items.map(parseItem), nextCursor: nullableString(source.nextCursor) };
}

export async function loadAllCalendarPages<T>(loadPage: (cursor?: string) => Promise<CursorPage<T>>): Promise<T[]> {
  const items: T[] = [];
  const cursors = new Set<string>();
  let cursor: string | undefined;
  do {
    const page = await loadPage(cursor);
    items.push(...page.items);
    if (!page.nextCursor) return items;
    if (cursors.has(page.nextCursor)) throw new ApiError('A paginação do calendário repetiu um cursor.', 502, 'INVALID_CURSOR_SEQUENCE');
    cursors.add(page.nextCursor);
    cursor = page.nextCursor;
  } while (cursor);
  return items;
}

function tenantHeaders(organizationId: string): HeadersInit {
  if (!organizationId.trim()) throw new ApiError('Organização não selecionada.', 409, 'ORGANIZATION_SELECTION_REQUIRED');
  return { 'x-organization-id': organizationId };
}

export async function getCalendarConnections(accessToken: string, organizationId: string, signal?: AbortSignal): Promise<CalendarConnectionDTO[]> {
  return loadAllCalendarPages(async (cursor) => {
    const params = new URLSearchParams({ limit: '100' });
    if (cursor) params.set('cursor', cursor);
    const raw = await request<unknown>(`/dashboard/calendar/connections?${params}`, { headers: tenantHeaders(organizationId), signal }, accessToken);
    return parseCursorPage(raw, parseCalendarConnection);
  });
}

export async function getCalendarConnectionMe(accessToken: string, organizationId: string, signal?: AbortSignal): Promise<CalendarConnectionDTO | null> {
  const raw = object(await request<unknown>('/dashboard/calendar/connections/me', { headers: tenantHeaders(organizationId), signal }, accessToken));
  return raw.connection === null ? null : parseCalendarConnection(raw.connection);
}

export async function getGoogleCalendarSources(accessToken: string, organizationId: string, signal?: AbortSignal): Promise<GoogleCalendarSourceDTO[]> {
  const sources: GoogleCalendarSourceDTO[] = [];
  const pageTokens = new Set<string>();
  let pageToken: string | null = null;
  for (let page = 0; page < 20; page += 1) {
    const params = new URLSearchParams();
    if (pageToken) params.set('pageToken', pageToken);
    const queryString = params.toString();
    const query = queryString ? `?${queryString}` : '';
    const raw = object(await request<unknown>(`/dashboard/calendar/connections/me/calendars${query}`, {
      headers: tenantHeaders(organizationId), signal,
    }, accessToken));
    if (!Array.isArray(raw.items)) return invalidResponse();
    for (const value of raw.items) {
      const source = object(value);
      if (typeof source.calendarId !== 'string' || !source.calendarId || typeof source.displayName !== 'string'
        || !(source.timeZone === null || typeof source.timeZone === 'string')
        || typeof source.accessRole !== 'string' || !source.accessRole
        || typeof source.canRead !== 'boolean' || typeof source.canWrite !== 'boolean'
        || typeof source.selected !== 'boolean' || typeof source.defaultForWrites !== 'boolean') return invalidResponse();
      sources.push(source as unknown as GoogleCalendarSourceDTO);
    }
    const nextPageToken = raw.nextPageToken;
    if (nextPageToken === null) return sources;
    if (typeof nextPageToken !== 'string' || !nextPageToken || pageTokens.has(nextPageToken)) {
      throw new ApiError('A paginação do calendário Google retornou um cursor inválido.', 502, 'INVALID_CURSOR_SEQUENCE');
    }
    if (page === 19) throw new ApiError('O limite de páginas do calendário Google foi excedido.', 502, 'CALENDAR_PAGE_LIMIT');
    pageTokens.add(nextPageToken);
    pageToken = nextPageToken;
  }
  return sources;
}

export async function saveGoogleCalendarSources(accessToken: string, organizationId: string, input: {
  selectedCalendarIds: string[];
  defaultWriteCalendarId?: string;
}, signal?: AbortSignal): Promise<void> {
  const body = {
    selectedCalendarIds: input.selectedCalendarIds,
    ...(input.defaultWriteCalendarId ? { defaultWriteCalendarId: input.defaultWriteCalendarId } : {}),
  };
  await request<unknown>('/dashboard/calendar/connections/me/calendars', {
    method: 'PUT', headers: { ...tenantHeaders(organizationId) as Record<string, string>, 'content-type': 'application/json' },
    body: JSON.stringify(body), signal,
  }, accessToken);
}

export async function getCalendarSyncStatus(accessToken: string, organizationId: string, signal?: AbortSignal, jobId?: string | null): Promise<CalendarSyncStatusDTO> {
  const query = jobId ? `?jobId=${encodeURIComponent(jobId)}` : '';
  const raw = object(await request<unknown>(`/dashboard/calendar/sync/me${query}`, { headers: tenantHeaders(organizationId), signal }, accessToken));
  const lastSuccessfulSyncAt = nullableString(raw.lastSuccessfulSyncAt);
  const queuedAt = nullableString(raw.queuedAt);
  const returnedJobId = raw.jobId === undefined ? undefined : nullableString(raw.jobId);
  if ((lastSuccessfulSyncAt && !Number.isFinite(Date.parse(lastSuccessfulSyncAt))) || (queuedAt && !Number.isFinite(Date.parse(queuedAt)))) return invalidResponse();
  return { ...(returnedJobId !== undefined ? { jobId: returnedJobId } : {}), status: syncStatus(raw.status), lastSuccessfulSyncAt, lastErrorCode: nullableString(raw.lastErrorCode), queuedAt };
}

export async function getCalendarEvents(
  accessToken: string,
  organizationId: string,
  input: { from: string; to: string; membershipId: string },
  signal?: AbortSignal,
): Promise<CalendarEventDTO[]> {
  const rfc3339 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/u;
  const from = Date.parse(input.from);
  const to = Date.parse(input.to);
  const dayCount = calendarRangeDayCount(input.from, input.to);
  if (!rfc3339.test(input.from) || !rfc3339.test(input.to) || !Number.isFinite(from) || !Number.isFinite(to) || to <= from || dayCount <= 0 || dayCount > 366) {
    throw new ApiError('Selecione um intervalo válido de até 366 dias.', 400, 'INVALID_CALENDAR_RANGE');
  }
  if (!input.membershipId.trim()) throw new ApiError('Colaborador inválido.', 400, 'INVALID_MEMBERSHIP_ID');
  return loadAllCalendarPages(async (cursor) => {
    const params = new URLSearchParams({ from: input.from, to: input.to, limit: '100', membershipId: input.membershipId });
    if (cursor) params.set('cursor', cursor);
    const raw = await request<unknown>(`/dashboard/calendar/events?${params}`, { headers: tenantHeaders(organizationId), signal }, accessToken);
    return parseCursorPage(raw, parseCalendarEvent);
  });
}

export function assertCalendarEventsBelongToMembership(events: CalendarEventDTO[], membershipId: string): CalendarEventDTO[] {
  if (events.some((event) => event.ownerMembershipId !== membershipId)) {
    throw new ApiError('A agenda retornou compromissos fora da membership solicitada.', 502, 'INVALID_API_RESPONSE');
  }
  return events;
}

export async function startCalendarOAuth(accessToken: string, organizationId: string, selectedProvider: CalendarProvider): Promise<{ authorizationUrl: string; expiresAt: string }> {
  const raw = object(await request<unknown>(`/dashboard/calendar/oauth/${selectedProvider}/start`, {
    method: 'POST', headers: tenantHeaders(organizationId),
  }, accessToken));
  if (provider(raw.provider) !== selectedProvider) return invalidResponse();
  const authorizationUrl = string(raw.authorizationUrl);
  const expiresAt = string(raw.expiresAt);
  if (!Number.isFinite(Date.parse(expiresAt))) return invalidResponse();
  const parsedUrl = new URL(authorizationUrl);
  if (parsedUrl.protocol !== 'https:' && parsedUrl.hostname !== 'localhost') return invalidResponse();
  return { authorizationUrl: parsedUrl.toString(), expiresAt };
}

export async function requestCalendarSync(accessToken: string, organizationId: string, idempotencyKey: string = crypto.randomUUID(), signal?: AbortSignal): Promise<{ jobId: string; status: 'QUEUED' | 'SYNCING' | 'SUCCEEDED' | 'FAILED'; reason?: CalendarSyncReason; reused?: boolean; retryAfterSeconds?: number }> {
  if (idempotencyKey.length < 8 || idempotencyKey.length > 200) throw new ApiError('Chave de operação inválida.', 400, 'INVALID_IDEMPOTENCY_KEY');
  const raw = object(await request<unknown>('/dashboard/calendar/sync/me', {
    method: 'POST', headers: { ...tenantHeaders(organizationId) as Record<string, string>, 'Idempotency-Key': idempotencyKey },
    signal,
  }, accessToken));
  if (raw.status !== 'QUEUED' && raw.status !== 'SYNCING' && raw.status !== 'SUCCEEDED' && raw.status !== 'FAILED') return invalidResponse();
  const rawReason = raw.reason;
  if (rawReason !== undefined && rawReason !== 'JOB_ALREADY_RUNNING' && rawReason !== 'LOCAL_COOLDOWN' && rawReason !== 'PROVIDER_RATE_LIMIT' && rawReason !== 'SYNC_RECENTLY_COMPLETED') return invalidResponse();
  const reason = rawReason as CalendarSyncReason | undefined;
  const rawRetryAfterSeconds = raw.retryAfterSeconds;
  if (rawRetryAfterSeconds !== undefined && (typeof rawRetryAfterSeconds !== 'number' || !Number.isInteger(rawRetryAfterSeconds) || rawRetryAfterSeconds < 0)) return invalidResponse();
  const retryAfterSeconds = rawRetryAfterSeconds as number | undefined;
  if (raw.status === 'SUCCEEDED' && reason !== 'SYNC_RECENTLY_COMPLETED') return invalidResponse();
  if (raw.status === 'QUEUED' && reason === 'SYNC_RECENTLY_COMPLETED') return invalidResponse();
  return { jobId: string(raw.jobId), status: raw.status, ...(reason ? { reason } : {}), ...(typeof raw.reused === 'boolean' ? { reused: raw.reused } : {}), ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}) };
}

export function calendarSyncReason(error: unknown): CalendarSyncReason | null {
  if (!(error instanceof ApiError)) return null;
  const details = error.details && typeof error.details === 'object' ? error.details as Record<string, unknown> : null;
  const reason = error.code === 'CALENDAR_SYNC_RATE_LIMITED' ? 'LOCAL_COOLDOWN'
    : error.code === 'CALENDAR_PROVIDER_RATE_LIMITED' ? 'PROVIDER_RATE_LIMIT'
      : error.code === 'JOB_ALREADY_RUNNING' || error.code === 'LOCAL_COOLDOWN' || error.code === 'PROVIDER_RATE_LIMIT' || error.code === 'SYNC_RECENTLY_COMPLETED'
    ? error.code
    : details?.reason;
  return reason === 'JOB_ALREADY_RUNNING' || reason === 'LOCAL_COOLDOWN' || reason === 'PROVIDER_RATE_LIMIT' || reason === 'SYNC_RECENTLY_COMPLETED'
    ? reason : null;
}

export async function disconnectCalendar(accessToken: string, organizationId: string, provider: CalendarProvider): Promise<void> {
  const query = new URLSearchParams({ provider });
  const result = object(await request<unknown>(`/dashboard/calendar/connections/me?${query}`, { method: 'DELETE', headers: tenantHeaders(organizationId) }, accessToken));
  if (result.disconnected !== true) {
    throw new ApiError('Não foi possível confirmar a desconexão da conta.', 409, 'CALENDAR_DISCONNECT_NOT_CONFIRMED');
  }
}

export async function loadCalendarTeam(
  accessToken: string,
  organizationId: string,
  signal?: AbortSignal,
  identity?: { roles: readonly string[]; membershipId: string; name: string },
) {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const members = identity
    ? await loadMembersForRole({ roles: identity.roles, own: { membershipId: identity.membershipId, name: identity.name, roles: identity.roles } }, () => loadAllTeamMembers((cursor) => getTeamMembers(accessToken, organizationId, { limit: 100, cursor, signal })))
    : await loadAllTeamMembers((cursor) => getTeamMembers(accessToken, organizationId, { limit: 100, cursor, signal }));
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  return members.filter((member) => member.membershipStatus === 'ACTIVE');
}

export function calendarMemberActions(membershipId: string, currentMembershipId: string, connection: CalendarConnectionDTO | null) {
  const own = membershipId === currentMembershipId;
  return {
    canConnect: own && connection === null,
    canSync: own && connection?.status === 'CONNECTED' && connection.syncStatus !== 'REAUTH_REQUIRED',
    canDisconnect: own && connection !== null,
    canReconnect: own && (connection?.status === 'REAUTH_REQUIRED' || connection?.syncStatus === 'REAUTH_REQUIRED'),
  };
}

export function toggleExpandedMembership(currentMembershipId: string | null, selectedMembershipId: string): string | null {
  return currentMembershipId === selectedMembershipId ? null : selectedMembershipId;
}

function calendarDate(value: CalendarEventDateDTO): Date {
  if (value.kind === 'dateTime') return new Date(value.dateTime);
  const [year, month, day] = value.date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}
function eventDateLabel(value: Date, options: Intl.DateTimeFormatOptions, timeZone?: string) {
  const withTimeZone = timeZone ? { ...options, timeZone } : options;
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('pt-BR', withTimeZone).formatToParts(value);
  } catch {
    parts = new Intl.DateTimeFormat('pt-BR', options).formatToParts(value);
  }
  const weekday = parts.find((part) => part.type === 'weekday')?.value.replace('.', '').toLocaleUpperCase('pt-BR') ?? '';
  const day = parts.find((part) => part.type === 'day')?.value ?? '';
  const month = parts.find((part) => part.type === 'month')?.value.replace('.', '').toLocaleUpperCase('pt-BR') ?? '';
  return `${weekday} ${day}/${month}`;
}
function isAllDayEvent(event: CalendarEventDTO) {
  return event.start.kind === 'date' && event.end.kind === 'date';
}

export function formatCalendarEventDay(event: CalendarEventDTO, displayTimeZone?: string): string {
  const start = calendarDate(event.start);
  const allDay = isAllDayEvent(event);
  const zone = allDay ? 'UTC' : displayTimeZone ?? event.start.timeZone ?? event.end.timeZone ?? undefined;
  let dayLabel = eventDateLabel(start, { weekday: 'short', day: '2-digit', month: 'short' }, zone);
  if (allDay) {
    const exclusiveEnd = calendarDate(event.end);
    const lastDay = new Date(exclusiveEnd.getTime() - 86_400_000);
    if (lastDay.getTime() !== start.getTime()) {
      dayLabel += `–${eventDateLabel(lastDay, { weekday: 'short', day: '2-digit', month: 'short' }, 'UTC')}`;
    }
  }
  return dayLabel;
}

export function formatCalendarEventTimeRange(event: CalendarEventDTO, displayTimeZone?: string): string | null {
  if (isAllDayEvent(event)) return null;
  const zone = displayTimeZone ?? event.start.timeZone ?? event.end.timeZone ?? undefined;
  const time = (value: CalendarEventDateDTO) => {
    const options: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit', hour12: false };
    try {
      return new Intl.DateTimeFormat('pt-BR', zone ? { ...options, timeZone: zone } : options).format(calendarDate(value));
    } catch {
      return new Intl.DateTimeFormat('pt-BR', options).format(calendarDate(value));
    }
  };
  return `${time(event.start)}–${time(event.end)}`;
}

export function formatCalendarEventDate(event: CalendarEventDTO, displayTimeZone?: string): string {
  const day = formatCalendarEventDay(event, displayTimeZone);
  const time = formatCalendarEventTimeRange(event, displayTimeZone);
  return `${day} · ${time ?? 'Dia inteiro'}`;
}

export function calendarApiErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Não foi possível carregar o calendário. Tente novamente.';
  if (error.code === 'OAUTH_NOT_CONFIGURED') return 'A conexão com este provedor ainda não está configurada neste ambiente.';
  if (error.status === 401) return 'Sua sessão expirou. Entre novamente para continuar.';
  if (error.status === 403) return 'Você não tem acesso a esta agenda nesta organização.';
  if (error.status === 409) return 'A conexão mudou. Atualize o calendário para continuar.';
  if (error.status === 429) {
    const retryAt = calendarRetryAfterAt(error.retryAfter);
    const retrySeconds = retryAt === null ? null : Math.max(0, Math.ceil((retryAt - Date.now()) / 1000));
    return retrySeconds === null
      ? 'Muitas solicitações em pouco tempo. Aguarde antes de tentar novamente.'
      : `Muitas solicitações em pouco tempo. Aguarde ${retrySeconds} segundos antes de tentar novamente.`;
  }
  if (error.status >= 500) return 'O serviço de calendário está temporariamente indisponível.';
  return 'Não foi possível concluir a operação. Tente novamente.';
}

export function calendarRetryAfterAt(value: string | null, now = Date.now()): number | null {
  if (!value) return null;
  if (/^\d+$/u.test(value)) return now + Number(value) * 1000;
  const retryAt = Date.parse(value);
  return Number.isFinite(retryAt) ? Math.max(now, retryAt) : null;
}

