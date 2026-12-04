import type { CalendarSyncStatusDTO } from './types';

export type CalendarSyncPollResult =
  | { kind: 'succeeded'; snapshot: CalendarSyncStatusDTO }
  | { kind: 'failed'; snapshot: CalendarSyncStatusDTO }
  | { kind: 'timeout'; snapshot: CalendarSyncStatusDTO | null }
  | { kind: 'aborted' }
  | { kind: 'error'; error: unknown; snapshot: CalendarSyncStatusDTO | null };

type PollOptions = {
  signal?: AbortSignal;
  initialSnapshot?: CalendarSyncStatusDTO;
  /** Fixed interval retained for callers that explicitly need legacy cadence. */
  intervalMs?: number;
  timeoutMs?: number;
  now?: () => number;
  wait?: (milliseconds: number, signal?: AbortSignal) => Promise<void>;
  onStatus?: (snapshot: CalendarSyncStatusDTO) => void;
};

const defaultPollIntervalsMs = [1_000, 1_000, 2_000, 2_000, 3_000, 5_000, 8_000];

function abortableDelay(milliseconds: number, signal?: AbortSignal) {
  return new Promise<void>((resolve) => {
    if (signal?.aborted) return resolve();
    const timer = globalThis.setTimeout(done, milliseconds);
    function done() {
      globalThis.clearTimeout(timer);
      signal?.removeEventListener('abort', done);
      resolve();
    }
    signal?.addEventListener('abort', done, { once: true });
  });
}

export async function pollCalendarSyncStatus(
  readStatus: (signal?: AbortSignal) => Promise<CalendarSyncStatusDTO>,
  options: PollOptions = {},
): Promise<CalendarSyncPollResult> {
  const intervalMs = options.intervalMs === undefined ? null : Math.max(250, options.intervalMs);
  const timeoutMs = Math.max(intervalMs ?? 1_000, options.timeoutMs ?? 45_000);
  const now = options.now ?? Date.now;
  const wait = options.wait ?? abortableDelay;
  const deadline = now() + timeoutMs;
  const controller = new AbortController();
  const abortFromParent = () => controller.abort();
  options.signal?.addEventListener('abort', abortFromParent, { once: true });
  if (options.signal?.aborted) controller.abort();
  const timeoutHandle = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  let snapshot: CalendarSyncStatusDTO | null = null;
  let readCount = 0;
  let initialSnapshot = options.initialSnapshot ?? null;

  try {
    while (!options.signal?.aborted) {
      if (controller.signal.aborted || now() >= deadline) return { kind: 'timeout', snapshot };
      if (initialSnapshot) {
        snapshot = initialSnapshot;
        initialSnapshot = null;
      } else {
        try {
          snapshot = await readStatus(controller.signal);
          readCount += 1;
        } catch (error) {
          if (options.signal?.aborted) return { kind: 'aborted' };
          if (controller.signal.aborted) return { kind: 'timeout', snapshot };
          return { kind: 'error', error, snapshot };
        }
      }
      if (options.signal?.aborted) return { kind: 'aborted' };
      if (controller.signal.aborted) return { kind: 'timeout', snapshot };
      options.onStatus?.(snapshot);
      if (snapshot.status === 'SUCCEEDED') return { kind: 'succeeded', snapshot };
      if (snapshot.status === 'FAILED' || snapshot.status === 'REAUTH_REQUIRED') return { kind: 'failed', snapshot };
      const remaining = deadline - now();
      if (remaining <= 0) return { kind: 'timeout', snapshot };
      const observedCount = readCount + (options.initialSnapshot ? 1 : 0);
      const backoffInterval = intervalMs ?? defaultPollIntervalsMs[Math.min(observedCount - 1, defaultPollIntervalsMs.length - 1)];
      await wait(Math.min(backoffInterval, remaining), controller.signal);
    }
    return { kind: 'aborted' };
  } finally {
    globalThis.clearTimeout(timeoutHandle);
    options.signal?.removeEventListener('abort', abortFromParent);
  }
}
