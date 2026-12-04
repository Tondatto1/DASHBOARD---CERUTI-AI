import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createTeamStatusPoller, hasPendingTeamPhoneOperations } from '../src/dashboard/team-status-polling.ts';
import { parseTeamMembersPage, type TeamMembersPage } from '../src/dashboard/team.ts';

class FakeScheduler {
  private time = 0;
  private nextId = 1;
  private timers = new Map<number, { at: number; callback: () => void }>();

  setTimeout(callback: () => void, delay: number) {
    const id = this.nextId++;
    this.timers.set(id, { at: this.time + delay, callback });
    return id;
  }

  clearTimeout(id: number) { this.timers.delete(id); }

  advance(delay: number) {
    const until = this.time + delay;
    while (true) {
      const next = [...this.timers.entries()].sort((a, b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at > until) break;
      this.time = next[1].at;
      this.timers.delete(next[0]);
      next[1].callback();
    }
    this.time = until;
  }

  now() { return this.time; }
}

function roster(status: string): TeamMembersPage {
  return parseTeamMembersPage({ items: [{
    membershipId: 'member-1', name: 'Ana', email: null, roles: ['SELLER'], membershipStatus: 'ACTIVE',
    phone: { activePhoneE164: null, requestedPhoneE164: null, display: null, status }, lastUsageAt: null,
  }], nextCursor: null });
}

function setup(refresh: () => Promise<TeamMembersPage>, options: { intervalMs?: number; timeoutMs?: number; maxFailures?: number } = {}) {
  const scheduler = new FakeScheduler();
  let visible = true;
  let onVisibilityChange: (() => void) | undefined;
  const pages: TeamMembersPage[] = [];
  let timedOut = 0;
  const poller = createTeamStatusPoller({
    refresh,
    onPage: (page) => pages.push(page),
    onTimeout: () => { timedOut += 1; },
    scheduler,
    isVisible: () => visible,
    subscribeVisibility: (listener) => { onVisibilityChange = listener; return () => { onVisibilityChange = undefined; }; },
    ...options,
  });
  return {
    scheduler, poller, pages, get timedOut() { return timedOut; },
    setVisible(value: boolean) { visible = value; onVisibilityChange?.(); },
  };
}

test('keeps polling provisioning, revocation and number-change states and stops on the API terminal state', async () => {
  for (const pending of ['RESERVED', 'PROVISIONING', 'CHANGE_PENDING', 'REVOKE_PENDING']) {
    assert.equal(hasPendingTeamPhoneOperations(roster(pending).items), true, pending);
  }
  for (const terminal of ['ACTIVE', 'SUSPENDED', 'CHANGE_FAILED', 'PROVISIONING_FAILED', 'REVOKE_FAILED', 'FAILED', 'REVOKED']) {
    assert.equal(hasPendingTeamPhoneOperations(roster(terminal).items), false, terminal);
  }

  let calls = 0;
  const harness = setup(async () => roster(++calls === 1 ? 'PROVISIONING' : 'ACTIVE'));
  harness.poller.start();
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(calls, 1);
  harness.scheduler.advance(3_000);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(calls, 2);
  assert.equal(harness.poller.isActive(), false);
  assert.equal(harness.pages.at(-1)?.items[0].phone.status, 'ACTIVE');
});

test('uses a three-second cadence for a pending phone-number change', async () => {
  let calls = 0;
  const harness = setup(async () => { calls += 1; return roster('CHANGE_PENDING'); });
  harness.poller.start();
  await new Promise<void>((resolve) => setImmediate(resolve));
  harness.scheduler.advance(2_999);
  assert.equal(calls, 1);
  harness.scheduler.advance(1);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(calls, 2);
  harness.poller.stop();
});

test('pauses while hidden and refreshes immediately when the tab becomes visible', async () => {
  let calls = 0;
  const harness = setup(async () => { calls += 1; return roster('REVOKE_PENDING'); });
  harness.poller.start();
  await new Promise<void>((resolve) => setImmediate(resolve));
  harness.setVisible(false);
  harness.scheduler.advance(30_000);
  assert.equal(calls, 1);
  harness.setVisible(true);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(calls, 2);
  harness.poller.stop();
});

test('backs off temporary errors, limits retries, and leaves timeout recovery to the user', async () => {
  let calls = 0;
  const harness = setup(async () => { calls += 1; throw new Error('temporary'); }, { maxFailures: 3 });
  harness.poller.start();
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(calls, 1);
  harness.scheduler.advance(999);
  assert.equal(calls, 1);
  harness.scheduler.advance(1);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(calls, 2);
  harness.scheduler.advance(1_999);
  assert.equal(calls, 2);
  harness.scheduler.advance(1);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(calls, 3);
  assert.equal(harness.timedOut, 1);
  assert.equal(harness.poller.isActive(), false);
});

test('stops at timeout and does not create duplicate timers or overlapping requests', async () => {
  const resolvers: Array<(page: TeamMembersPage) => void> = [];
  let calls = 0;
  const harness = setup(() => {
    calls += 1;
    return new Promise<TeamMembersPage>((resolve) => resolvers.push(resolve));
  }, { timeoutMs: 1_000 });
  harness.poller.start();
  harness.poller.start();
  assert.equal(calls, 1);
  harness.scheduler.advance(3_000);
  assert.equal(harness.timedOut, 1);
  resolvers[0](roster('PROVISIONING'));
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(calls, 1);
  assert.equal(harness.poller.isActive(), false);
});

