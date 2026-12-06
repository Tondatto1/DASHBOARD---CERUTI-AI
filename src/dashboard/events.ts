import { dashboardKeysForScopes, type DashboardScope } from './keys';
import { dashboardDataCache } from './cache';

export type DashboardInvalidationReason = 'FIELD_PLAN_GENERATED' | 'CONVERSATION_MESSAGE_CREATED' | 'TEAM_CHANGED' | 'CAPACITY_CHANGED' | 'BILLING_PAYMENT_CHANGED' | 'RECONNECTED';
export interface DashboardInvalidationEvent {
  organizationId: string;
  scopes: DashboardScope[];
  reason: DashboardInvalidationReason;
}

export function shouldRefreshConversationHistory(
  event: DashboardInvalidationEvent,
  organizationId: string,
  isOpen: boolean,
): boolean {
  return isOpen
    && event.organizationId === organizationId
    && (event.reason === 'FIELD_PLAN_GENERATED' || event.reason === 'CONVERSATION_MESSAGE_CREATED' || event.reason === 'RECONNECTED')
    && event.scopes.includes('monitoring');
}

const scopes = new Set<DashboardScope>(['overview', 'team', 'monitoring', 'billing']);
const reasons = new Set<DashboardInvalidationReason>(['FIELD_PLAN_GENERATED', 'CONVERSATION_MESSAGE_CREATED', 'TEAM_CHANGED', 'CAPACITY_CHANGED', 'BILLING_PAYMENT_CHANGED']);
const subscribers = new Set<(event: DashboardInvalidationEvent, keys: ReturnType<typeof dashboardKeysForScopes>) => void>();

export function parseDashboardInvalidation(value: unknown): DashboardInvalidationEvent | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const source = value as Record<string, unknown>;
  if (typeof source.organizationId !== 'string' || !source.organizationId.trim()
    || !Array.isArray(source.scopes) || source.scopes.some((scope) => typeof scope !== 'string' || !scopes.has(scope as DashboardScope))
    || !reasons.has(source.reason as DashboardInvalidationReason)) return null;
  return {
    organizationId: source.organizationId,
    scopes: [...new Set(source.scopes as DashboardScope[])],
    reason: source.reason as DashboardInvalidationReason,
  };
}

export function publishDashboardInvalidation(event: DashboardInvalidationEvent) {
  const keys = dashboardKeysForScopes(event.organizationId, event.scopes);
  for (const key of keys) dashboardDataCache.invalidate(key);
  for (const subscriber of subscribers) subscriber(event, keys);
}

export function invalidateDashboardQueries(organizationId: string, queryScopes: DashboardScope[], reason: DashboardInvalidationReason) {
  if (!organizationId.trim() || queryScopes.length === 0) return;
  publishDashboardInvalidation({ organizationId, scopes: [...new Set(queryScopes)], reason });
}

export function invalidateAfterTeamMemberMutation(organizationId: string) {
  invalidateDashboardQueries(organizationId, ['team', 'overview', 'monitoring'], 'TEAM_CHANGED');
}

export function invalidateAfterCapacityChange(organizationId: string) {
  invalidateDashboardQueries(organizationId, ['overview', 'team', 'monitoring', 'billing'], 'CAPACITY_CHANGED');
}

export function dispatchDashboardSseEvent(organizationId: string, event: DashboardInvalidationEvent) {
  if (event.organizationId !== organizationId) return false;
  invalidateDashboardQueries(event.organizationId, event.scopes, event.reason);
  return true;
}

export function subscribeDashboardInvalidation(listener: (event: DashboardInvalidationEvent, keys: ReturnType<typeof dashboardKeysForScopes>) => void) {
  subscribers.add(listener);
  return () => subscribers.delete(listener);
}

export interface DashboardEventStreamOptions {
  accessToken: string;
  organizationId: string;
  onInvalidate(event: DashboardInvalidationEvent): void;
  onConnected(): void;
  fetchImpl?: typeof fetch;
  reconnectDelayMs?: number;
}

function parseSseBlock(block: string): { event: string; data: string } {
  let event = 'message';
  const data: string[] = [];
  for (const line of block.split(/\r?\n/)) {
    if (!line || line.startsWith(':')) continue;
    const separator = line.indexOf(':');
    const field = separator < 0 ? line : line.slice(0, separator);
    const value = separator < 0 ? '' : line.slice(separator + 1).replace(/^ /, '');
    if (field === 'event') event = value;
    if (field === 'data') data.push(value);
  }
  return { event, data: data.join('\n') };
}

function isEventStream(response: Response) {
  return response.ok && response.body !== null
    && (response.headers.get('content-type') ?? '').toLocaleLowerCase('en-US').includes('text/event-stream');
}

export function createDashboardEventStream(options: DashboardEventStreamOptions) {
  const controller = new AbortController();
  const fetchImpl = options.fetchImpl ?? fetch;
  const reconnectDelayMs = options.reconnectDelayMs ?? 1500;
  let started = false;

  async function consume(response: Response) {
    if (!isEventStream(response)) throw new Error('Dashboard event stream unavailable');
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let pending = '';
    while (!controller.signal.aborted) {
      const { value, done } = await reader.read();
      pending += decoder.decode(value, { stream: !done });
      const blocks = pending.split(/\r?\n\r?\n/);
      pending = blocks.pop() ?? '';
      for (const block of blocks) {
        const message = parseSseBlock(block);
        if (message.event !== 'dashboard.invalidate' || !message.data) continue;
        let decoded: unknown;
        try { decoded = JSON.parse(message.data); } catch { continue; }
        const event = parseDashboardInvalidation(decoded);
        if (event && event.organizationId === options.organizationId) options.onInvalidate(event);
      }
      if (done) break;
    }
    if (!controller.signal.aborted) throw new Error('Dashboard event stream closed');
  }

  async function reconnectDelay(delayMs: number) {
    await new Promise<void>((resolve) => {
      const finish = () => {
        clearTimeout(timer);
        controller.signal.removeEventListener('abort', finish);
        resolve();
      };
      const timer = setTimeout(finish, delayMs);
      controller.signal.addEventListener('abort', finish, { once: true });
    });
  }

  async function run() {
    let failures = 0;
    while (!controller.signal.aborted) {
      let connectedAt = 0;
      try {
        const response = await fetchImpl('/dashboard/events', {
          method: 'GET',
          headers: {
            accept: 'text/event-stream',
            authorization: `Bearer ${options.accessToken}`,
            'x-organization-id': options.organizationId,
          },
          credentials: 'include',
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!isEventStream(response)) throw new Error('Dashboard event stream unavailable');
        connectedAt = Date.now();
        options.onConnected();
        await consume(response);
      } catch {
        if (controller.signal.aborted) return;
        if (connectedAt > 0 && Date.now() - connectedAt > 30_000) failures = 0;
        const delay = Math.min(reconnectDelayMs * (2 ** failures), 30_000);
        failures = Math.min(failures + 1, 6);
        await reconnectDelay(delay);
      }
    }
  }

  return {
    start() {
      if (started) return;
      started = true;
      void run();
    },
    close() { controller.abort(); },
  };
}
