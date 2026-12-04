import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filterCalendarEvents } from '../src/calendar/presentation.ts';
import { createMockCalendarSnapshot } from '../src/calendar/mock-adapter.ts';
import { createCalendarApiAdapter } from '../src/calendar/api-adapter.ts';

const scope = { organizationId: 'org-a', userId: 'user-a' };

test('calendar snapshot is scoped to its requested organization and current user', async () => {
  const snapshot = await createMockCalendarSnapshot(scope);
  assert.ok(snapshot.events.every((event) => event.organizationId === scope.organizationId));
  assert.ok(snapshot.connections.some((connection) => connection.ownerUserId === scope.userId));
  assert.ok(snapshot.connections.every((connection) => connection.organizationId === scope.organizationId));
});

test('member and provider filters combine and retain concurrent events', async () => {
  const { events } = await createMockCalendarSnapshot(scope);
  const filtered = filterCalendarEvents(events, {
    organizationId: scope.organizationId,
    memberIds: ['member-ana'],
    providers: ['google'],
  });
  assert.ok(filtered.length > 0);
  assert.ok(filtered.every((event) => event.ownerUserId === 'member-ana' && event.provider === 'google'));
  assert.equal(filtered.filter((event) => event.start === filtered[0]?.start).length, 2);
});


test('adapter rejects results from a different organization', async () => {
  const snapshot = await createMockCalendarSnapshot(scope);
  const adapter = createCalendarApiAdapter(async () => ({ ...snapshot, organizationId: 'org-b' }));
  await assert.rejects(adapter.load(scope), /fora do escopo da sessão atual/u);
});


test('fixtures cover day-long and recurring events across calendar providers', async () => {
  const snapshot = await createMockCalendarSnapshot(scope);
  assert.ok(snapshot.events.some((event) => event.allDay));
  assert.ok(snapshot.events.some((event) => event.recurring));
  assert.ok(snapshot.events.some((event) => event.provider === 'google'));
  assert.ok(snapshot.events.some((event) => event.provider === 'microsoft'));
  assert.ok(snapshot.connections.some((connection) => connection.status === 'sync_error'));
  assert.ok(snapshot.connections.some((connection) => connection.status === 'disconnected'));
});

test('adapter rejects an event from another organization even when the envelope looks scoped', async () => {
  const snapshot = await createMockCalendarSnapshot(scope);
  const leakedEvent = { ...snapshot.events[0]!, organizationId: 'org-b' };
  const adapter = createCalendarApiAdapter(async () => ({ ...snapshot, events: [leakedEvent] }));
  await assert.rejects(adapter.load(scope), /outra organização/u);
});
