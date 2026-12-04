import type { TeamMember, TeamMembersPage } from './team';

const pendingPhoneStatuses = new Set<TeamMember['phone']['status']>([
  'RESERVED', 'PROVISIONING', 'CHANGE_PENDING', 'REVOKE_PENDING',
]);

export function hasPendingTeamPhoneOperations(members: readonly TeamMember[]) {
  return members.some((member) => member.phone !== null && pendingPhoneStatuses.has(member.phone.status));
}

interface PollingScheduler {
  now(): number;
  setTimeout(callback: () => void, delayMs: number): unknown;
  clearTimeout(timer: unknown): void;
}

interface TeamStatusPollerOptions {
  refresh(): Promise<TeamMembersPage>;
  onPage(page: TeamMembersPage): void;
  onTimeout(): void;
  scheduler?: PollingScheduler;
  isVisible?: () => boolean;
  subscribeVisibility?: (listener: () => void) => () => void;
  intervalMs?: number;
  timeoutMs?: number;
  maxFailures?: number;
}

const defaultScheduler: PollingScheduler = {
  now: Date.now,
  setTimeout: (callback, delay) => window.setTimeout(callback, delay),
  clearTimeout: (timer) => window.clearTimeout(timer as number),
};

export function createTeamStatusPoller(options: TeamStatusPollerOptions) {
  const scheduler = options.scheduler ?? defaultScheduler;
  const intervalMs = options.intervalMs ?? 3_000;
  const timeoutMs = options.timeoutMs ?? 60_000;
  const maxFailures = options.maxFailures ?? 4;
  const isVisible = options.isVisible ?? (() => document.visibilityState === 'visible');
  const subscribeVisibility = options.subscribeVisibility ?? ((listener) => {
    document.addEventListener('visibilitychange', listener);
    return () => document.removeEventListener('visibilitychange', listener);
  });
  let active = false;
  let inFlight = false;
  let startedAt = 0;
  let failures = 0;
  let timer: unknown;
  let timeoutTimer: unknown;
  let timedOut = false;
  let unsubscribeVisibility: (() => void) | undefined;

  function clearScheduled() {
    if (timer === undefined) return;
    scheduler.clearTimeout(timer);
    timer = undefined;
  }

  function stop() {
    active = false;
    timedOut = false;
    clearScheduled();
    if (timeoutTimer !== undefined) scheduler.clearTimeout(timeoutTimer);
    timeoutTimer = undefined;
    unsubscribeVisibility?.();
    unsubscribeVisibility = undefined;
  }

  function finishTimedOut() {
    if (!active) return;
    stop();
    timedOut = true;
    options.onTimeout();
  }

  function schedule(delayMs: number) {
    clearScheduled();
    if (!active) return;
    timer = scheduler.setTimeout(() => {
      timer = undefined;
      void tick();
    }, delayMs);
  }

  async function tick() {
    if (!active || inFlight) return;
    if (scheduler.now() - startedAt >= timeoutMs) {
      finishTimedOut();
      return;
    }
    if (!isVisible()) {
      schedule(intervalMs);
      return;
    }

    inFlight = true;
    try {
      const page = await options.refresh();
      if (!active) {
        if (timedOut) {
          options.onPage(page);
          timedOut = false;
        }
        return;
      }
      options.onPage(page);
      failures = 0;
      if (scheduler.now() - startedAt >= timeoutMs) {
        finishTimedOut();
      } else if (!hasPendingTeamPhoneOperations(page.items)) {
        stop();
      } else {
        schedule(intervalMs);
      }
    } catch {
      if (!active) return;
      failures += 1;
      if (failures >= maxFailures || scheduler.now() - startedAt >= timeoutMs) {
        finishTimedOut();
      } else {
        schedule(Math.min(intervalMs, 1_000 * (2 ** (failures - 1))));
      }
    } finally {
      inFlight = false;
    }
  }

  function onVisibilityChange() {
    if (!active) return;
    clearScheduled();
    if (isVisible()) void tick();
  }

  return {
    start() {
      if (active) return;
      active = true;
      timedOut = false;
      startedAt = scheduler.now();
      failures = 0;
      unsubscribeVisibility = subscribeVisibility(onVisibilityChange);
      timeoutTimer = scheduler.setTimeout(finishTimedOut, timeoutMs);
      void tick();
    },
    stop,
    isActive: () => active,
  };
}
