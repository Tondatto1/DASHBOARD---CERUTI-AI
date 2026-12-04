import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as interactions from '../src/dashboard/team-interactions.ts';
import { parseTeamMembersPage } from '../src/dashboard/team.ts';

class FakeScheduler {
  private now = 0;
  private nextId = 1;
  private timers = new Map<number, { at: number; callback: () => void }>();

  setTimeout(callback: () => void, delayMs: number) {
    const id = this.nextId++;
    this.timers.set(id, { at: this.now + delayMs, callback });
    return id;
  }

  clearTimeout(id: number) {
    this.timers.delete(id);
  }

  advance(milliseconds: number) {
    const until = this.now + milliseconds;
    while (true) {
      const next = [...this.timers.entries()].sort((a, b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at > until) break;
      this.now = next[1].at;
      this.timers.delete(next[0]);
      next[1].callback();
    }
    this.now = until;
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

const member = parseTeamMembersPage({
  items: [{
    membershipId: 'seller-2',
    name: 'Ana Souza',
    email: 'ana@example.test',
    roles: ['SELLER'],
    membershipStatus: 'ACTIVE',
    phone: { activePhoneE164: '+5511990000000', requestedPhoneE164: '+5511880000000', display: '+5511880000000', status: 'CHANGE_PENDING' },
    lastUsageAt: null,
  }],
  nextCursor: null,
}).items[0];

test('debounces team search at 350ms and ignores a slow response from an older query', async () => {
  assert.equal(typeof interactions.createDebouncedSearch, 'function');
  const scheduler = new FakeScheduler();
  const requests: Array<ReturnType<typeof deferred<string>>> = [];
  const results: string[] = [];
  const pending: boolean[] = [];
  const controller = interactions.createDebouncedSearch(
    () => {
      const request = deferred<string>();
      requests.push(request);
      return request.promise;
    },
    { onResult: (result: string) => results.push(result), onLoading: (value: boolean) => pending.push(value) },
    350,
    scheduler,
  ) as { search(query: string): void; cancel(): void };

  controller.search('a');
  scheduler.advance(349);
  assert.equal(requests.length, 0);
  scheduler.advance(1);
  assert.equal(requests.length, 1);

  controller.search('ana');
  scheduler.advance(350);
  assert.equal(requests.length, 2);
  requests[1].resolve('resultado mais recente');
  requests[0].resolve('resultado antigo');
  await new Promise<void>((resolve) => setImmediate(resolve));

  assert.deepEqual(results, ['resultado mais recente']);
  assert.deepEqual(pending, [true, true, false]);
  controller.cancel();
});

test('seat CTA scrolls and focuses the mounted Increase Collaborators card', () => {
  assert.equal(typeof interactions.focusCapacityTarget, 'function');
  const calls: string[] = [];
  const target = {
    scrollIntoView: (options: { block: string; behavior: string }) => calls.push(`scroll:${options.block}:${options.behavior}`),
    focus: (options: { preventScroll: boolean }) => calls.push(`focus:${options.preventScroll}`),
  };
  (interactions.focusCapacityTarget as (element: typeof target) => void)(target);
  assert.deepEqual(calls, ['scroll:center:smooth', 'focus:true']);
});

test('seat CTA selects Plans and schedules focus only, without invoking a purchase action', () => {
  assert.equal(typeof interactions.navigateToCollaboratorCapacity, 'function');
  const effects: string[] = [];
  (interactions.navigateToCollaboratorCapacity as (selectTab: (tab: string) => void, requestFocus: () => void) => void)(
    (tab) => effects.push(`tab:${tab}`),
    () => effects.push('focus-request'),
  );
  assert.deepEqual(effects, ['tab:planos', 'focus-request']);
});

test('menu actions include editable fields in order and omit removal for OWNER or self', () => {
  assert.equal(typeof interactions.teamMenuActions, 'function');
  const getActions = interactions.teamMenuActions as (value: typeof member, actorId: string) => Array<{ id: string; label: string; destructive?: boolean }>;
  const activeMember = parseTeamMembersPage({ items: [{
    membershipId: 'seller-2', name: 'Ana Souza', email: 'ana@example.test', roles: ['SELLER'], membershipStatus: 'ACTIVE',
    phone: { activePhoneE164: '+5511990000000', requestedPhoneE164: null, display: '+5511990000000', status: 'ACTIVE' }, lastUsageAt: null,
  }], nextCursor: null }).items[0];
  assert.deepEqual(getActions(activeMember, 'other-actor'), [
    { id: 'email', label: 'Alterar e-mail' },
    { id: 'phone', label: 'Alterar WhatsApp' },
    { id: 'remove', label: 'Excluir colaborador', destructive: true },
  ]);
  assert.deepEqual(getActions(activeMember, activeMember.membershipId).map((action) => action.id), ['email', 'phone']);
  const owner = parseTeamMembersPage({ items: [{
    membershipId: 'owner-1', name: 'Owner', email: null, roles: ['OWNER'], membershipStatus: 'ACTIVE',
    phone: { activePhoneE164: null, requestedPhoneE164: null, display: null, status: 'ACTIVE' }, lastUsageAt: null,
  }], nextCursor: null }).items[0];
  assert.deepEqual(getActions(owner, 'other-actor').map((action) => action.id), ['email', 'phone']);
});

test('menu flips upward when it would be clipped at the bottom and stays in viewport', () => {
  assert.equal(typeof interactions.placeTeamMenu, 'function');
  const placement = (interactions.placeTeamMenu as (anchor: unknown, menu: unknown, viewport: unknown) => { side: string; top: number; left: number })(
    { top: 560, bottom: 590, left: 740, right: 780 },
    { width: 210, height: 150 },
    { width: 800, height: 600 },
  );
  assert.equal(placement.side, 'top');
  assert.equal(placement.top, 402);
  assert.ok(placement.left >= 0 && placement.left + 210 <= 800);
});

test('menu keyboard navigation supports arrows and Escape returns focus to trigger', () => {
  assert.equal(typeof interactions.handleMenuKeydown, 'function');
  const focused: number[] = [];
  const items = [0, 1, 2].map((index) => ({ focus: () => focused.push(index) }));
  const trigger = { focus: () => focused.push(-1) };
  let closed = 0;
  const handle = interactions.handleMenuKeydown as (event: unknown, focusable: unknown[], activeIndex: number, close: () => void, trigger: unknown) => void;
  handle({ key: 'ArrowDown', preventDefault() {} }, items, 2, () => { closed += 1; }, trigger);
  handle({ key: 'ArrowUp', preventDefault() {} }, items, 0, () => { closed += 1; }, trigger);
  handle({ key: 'Escape', preventDefault() {} }, items, 1, () => { closed += 1; }, trigger);
  assert.deepEqual(focused, [0, 2, -1]);
  assert.equal(closed, 1);
});

test('Tab closes the portaled menu and returns to the trigger before native tab order continues', () => {
  const focused: string[] = [];
  const trigger = { focus: () => focused.push('trigger') };
  let closed = 0;
  const handle = interactions.handleMenuKeydown as (event: unknown, focusable: unknown[], activeIndex: number, close: () => void, trigger: unknown) => void;
  handle({ key: 'Tab', preventDefault() {} }, [{ focus: () => focused.push('item') }], 0, () => { closed += 1; }, trigger);
  assert.equal(closed, 1);
  assert.deepEqual(focused, ['trigger']);
});

test('menu dismisses pointer events outside both portal and trigger', () => {
  assert.equal(typeof interactions.isOutsideTeamMenu, 'function');
  const contains = (node: unknown, values: unknown[]) => values.includes(node);
  const menu = { contains: (node: unknown) => contains(node, ['menu-child']) };
  const trigger = { contains: (node: unknown) => contains(node, ['trigger']) };
  const isOutside = interactions.isOutsideTeamMenu as (target: unknown, menu: unknown, trigger: unknown) => boolean;
  assert.equal(isOutside('menu-child', menu, trigger), false);
  assert.equal(isOutside('trigger', menu, trigger), false);
  assert.equal(isOutside('outside', menu, trigger), true);
});

test('dialog keyboard handling wraps focus, closes on Escape, and restores opener focus', () => {
  assert.equal(typeof interactions.handleDialogKeydown, 'function');
  assert.equal(typeof interactions.restoreOpenerFocus, 'function');
  const focusCalls: string[] = [];
  const first = { focus: () => focusCalls.push('first') };
  const last = { focus: () => focusCalls.push('last') };
  let prevented = false;
  let closed = 0;
  const handle = interactions.handleDialogKeydown as (event: unknown, focusable: unknown[], active: unknown, close: () => void) => void;

  handle({ key: 'Tab', shiftKey: false, preventDefault: () => { prevented = true; } }, [first, last], last, () => { closed += 1; });
  assert.equal(prevented, true);
  assert.deepEqual(focusCalls, ['first']);
  handle({ key: 'Tab', shiftKey: true, preventDefault: () => { prevented = true; } }, [first, last], first, () => { closed += 1; });
  assert.deepEqual(focusCalls, ['first', 'last']);
  handle({ key: 'Escape', preventDefault: () => { prevented = true; } }, [first, last], first, () => { closed += 1; });
  assert.equal(closed, 1);

  const restore = interactions.restoreOpenerFocus as (element: { focus(options: { preventScroll: boolean }): void } | null) => void;
  restore({ focus: ({ preventScroll }) => focusCalls.push(`opener:${preventScroll}`) });
  assert.equal(focusCalls.at(-1), 'opener:true');
});

test('responsive presentation keeps table and cards split by the desktop breakpoint', () => {
  assert.equal(typeof interactions.teamResponsiveLayout, 'object');
  const layout = interactions.teamResponsiveLayout as Record<string, string>;
  assert.match(layout.desktopTable, /md:block/);
  assert.match(layout.mobileCards, /md:hidden/);
  assert.match(layout.mobileDrawer, /md:hidden/);
});

test('a consumed add-modal request is not replayed after the Team panel remounts', () => {
  assert.equal(typeof interactions.shouldOpenTeamAddRequest, 'function');
  const shouldOpen = interactions.shouldOpenTeamAddRequest as (requestId: number, consumedId: number) => boolean;
  assert.equal(shouldOpen(8, 7), true);
  assert.equal(shouldOpen(8, 8), false);
});

test('opening a dialog focuses its first enabled input instead of leaving focus on the header', () => {
  assert.equal(typeof interactions.focusFirstDialogControl, 'function');
  let focused: string | null = null;
  const input = { focus: () => { focused = 'first-input'; } };
  const dialog = {
    querySelector: (selector: string) => selector.startsWith('input') ? input : null,
  };
  const focusFirst = interactions.focusFirstDialogControl as (dialog: { querySelector(selector: string): typeof input | null }) => unknown;
  assert.equal(focusFirst(dialog), input);
  assert.equal(focused, 'first-input');
});

test('a focused no-seats notice can receive programmatic focus without entering normal Tab order', () => {
  assert.equal(typeof interactions.focusAnnouncementTarget, 'function');
  let focusedWithScroll = false;
  const notice = { focus: (options: { preventScroll: boolean }) => { focusedWithScroll = !options.preventScroll; } };
  (interactions.focusAnnouncementTarget as (target: typeof notice) => void)(notice);
  assert.equal(focusedWithScroll, true);
});

test('closing a modal does not return focus to an opener that is detached or hidden', () => {
  let focusCalls = 0;
  const restore = interactions.restoreOpenerFocus as (element: {
    focus(options: { preventScroll: boolean }): void;
    isConnected?: boolean;
    getClientRects?: () => { length: number };
  } | null) => void;
  restore({ isConnected: false, focus: () => { focusCalls += 1; } });
  restore({ isConnected: true, getClientRects: () => ({ length: 0 }), focus: () => { focusCalls += 1; } });
  assert.equal(focusCalls, 0);
});
