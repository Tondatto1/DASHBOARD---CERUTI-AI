import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pollCalendarSyncStatus } from '../src/calendar/sync-tracker.ts';
import type { CalendarSyncStatusDTO } from '../src/calendar/types.ts';

const snapshot = (status: CalendarSyncStatusDTO['status']): CalendarSyncStatusDTO => ({
  status, lastSuccessfulSyncAt: status === 'SUCCEEDED' ? '2026-10-16T12:00:01.000Z' : null,
  lastErrorCode: status === 'FAILED' ? 'PROVIDER_UNAVAILABLE' : null, queuedAt: '2026-10-16T12:00:00.000Z',
});

function fakeClock() {
  let current = 0;
  return {
    now: () => current,
    wait: async (milliseconds: number) => { current += milliseconds; },
  };
}

test('manual sync polling returns success only after the server reports SUCCEEDED', async () => {
  const clock = fakeClock();
  const statuses = [snapshot('QUEUED'), snapshot('SYNCING'), snapshot('SUCCEEDED')];
  const seen: string[] = [];
  const result = await pollCalendarSyncStatus(async () => statuses.shift()!, {
    intervalMs: 500, timeoutMs: 5_000, now: clock.now, wait: clock.wait,
    onStatus: (value) => seen.push(value.status),
  });
  assert.equal(result.kind, 'succeeded');
  assert.deepEqual(seen, ['QUEUED', 'SYNCING', 'SUCCEEDED']);
  assert.equal(result.snapshot.lastSuccessfulSyncAt, '2026-10-16T12:00:01.000Z');
});

test('manual sync polling backs off between reads and stops immediately on success', async () => {
  const clock = fakeClock();
  const delays: number[] = [];
  let reads = 0;
  const result = await pollCalendarSyncStatus(async () => {
    reads += 1;
    return snapshot(reads === 8 ? 'SUCCEEDED' : 'SYNCING');
  }, {
    timeoutMs: 45_000, now: clock.now,
    wait: async (milliseconds) => { delays.push(milliseconds); clock.wait(milliseconds); },
  });

  assert.equal(result.kind, 'succeeded');
  assert.equal(reads, 8);
  assert.deepEqual(delays, [1_000, 1_000, 2_000, 2_000, 3_000, 5_000, 8_000]);
});

test('manual sync polling consumes the already-read status after a rate limit without an immediate duplicate request', async () => {
  const clock = fakeClock();
  const delays: number[] = [];
  const readsAtWait: number[] = [];
  let reads = 0;
  const result = await pollCalendarSyncStatus(async () => {
    reads += 1;
    return snapshot(reads === 1 ? 'SUCCEEDED' : 'SYNCING');
  }, {
    initialSnapshot: snapshot('QUEUED'), timeoutMs: 10_000, now: clock.now,
    wait: async (milliseconds) => { delays.push(milliseconds); readsAtWait.push(reads); clock.wait(milliseconds); },
  });

  assert.equal(result.kind, 'succeeded');
  assert.equal(reads, 1);
  assert.deepEqual(readsAtWait, [0]);
  assert.deepEqual(delays, [1_000]);
});

test('manual sync polling returns a persistent failure for server FAILED', async () => {
  let reads = 0;
  let waits = 0;
  const result = await pollCalendarSyncStatus(async () => { reads += 1; return snapshot('FAILED'); }, {
    intervalMs: 500, timeoutMs: 5_000, wait: async () => { waits += 1; },
  });
  assert.equal(result.kind, 'failed');
  if (result.kind === 'failed') assert.equal(result.snapshot.lastErrorCode, 'PROVIDER_UNAVAILABLE');
  assert.equal(reads, 1);
  assert.equal(waits, 0);
});

test('manual sync polling stops at its deadline and returns the last server state', async () => {
  const clock = fakeClock();
  const result = await pollCalendarSyncStatus(async () => snapshot('SYNCING'), {
    intervalMs: 1_000, timeoutMs: 2_500, now: clock.now, wait: clock.wait,
  });
  assert.equal(result.kind, 'timeout');
  if (result.kind === 'timeout') assert.equal(result.snapshot?.status, 'SYNCING');
  assert.equal(clock.now(), 2_500);
});

test('manual sync timeout also aborts a status request that is still in flight', async () => {
  const result = await pollCalendarSyncStatus((signal) => new Promise<CalendarSyncStatusDTO>((_resolve, reject) => {
    signal?.addEventListener('abort', () => reject(new DOMException('Timed out', 'AbortError')), { once: true });
  }), { intervalMs: 250, timeoutMs: 250 });
  assert.equal(result.kind, 'timeout');
});

test('manual sync polling exits when its request is aborted during navigation or unmount', async () => {
  const controller = new AbortController();
  const result = await pollCalendarSyncStatus(async () => snapshot('QUEUED'), {
    intervalMs: 500, timeoutMs: 5_000,
    wait: async (_milliseconds, signal) => { controller.abort(); if (signal?.aborted) return; },
    signal: controller.signal,
  });
  assert.equal(result.kind, 'aborted');
});

test('manual sync polling surfaces API failures instead of leaving a spinner active', async () => {
  const failure = new Error('temporary status failure');
  const result = await pollCalendarSyncStatus(async () => { throw failure; }, { intervalMs: 500, timeoutMs: 5_000 });
  assert.equal(result.kind, 'error');
  if (result.kind === 'error') assert.equal(result.error, failure);
});
