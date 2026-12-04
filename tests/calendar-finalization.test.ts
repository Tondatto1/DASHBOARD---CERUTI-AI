import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as eventsPresentation from '../src/calendar/events-presentation';
import * as ranges from '../src/calendar/ranges';
import type { CalendarEventDTO } from '../src/calendar/types';

const source = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const filterCalendarEventsToRange = (eventsPresentation as typeof eventsPresentation & { filterCalendarEventsToRange: (events: CalendarEventDTO[], range: ranges.CalendarRange) => CalendarEventDTO[] }).filterCalendarEventsToRange;
const calendarRangeContainsDate = (ranges as typeof ranges & { calendarRangeContainsDate: (range: ranges.CalendarRange, date: Date) => boolean }).calendarRangeContainsDate;
const { getCalendarRange } = ranges;
const timed = (id: string, start: string, end: string): CalendarEventDTO => ({
  id, ownerMembershipId: 'member-1', ownerName: 'Colaborador', provider: 'google', status: 'CONFIRMED', title: id,
  start: { kind: 'dateTime', dateTime: start, timeZone: 'America/Sao_Paulo' },
  end: { kind: 'dateTime', dateTime: end, timeZone: 'America/Sao_Paulo' }, recurrence: null, updatedAt: null,
});
const allDay = (id: string, start: string, end: string): CalendarEventDTO => ({
  id, ownerMembershipId: 'member-1', ownerName: 'Colaborador', provider: 'google', status: 'CONFIRMED', title: id,
  start: { kind: 'date', date: start, timeZone: null },
  end: { kind: 'date', date: end, timeZone: null }, recurrence: null, updatedAt: null,
});

test('local range excludes the next all-day date returned by a broader API query but retains overlapping events', () => {
  assert.equal(typeof filterCalendarEventsToRange, 'function');
  const range = getCalendarRange('week', new Date(2026, 9, 14, 12));
  const events = [
    allDay('prior-overlap', '2026-10-11', '2026-10-13'),
    allDay('last-day', '2026-10-18', '2026-10-19'),
    allDay('next-day', '2026-10-19', '2026-10-20'),
    timed('prior-timed-overlap', '2026-10-12T02:30:00Z', '2026-10-12T03:30:00Z'),
    timed('next-timed', '2026-10-19T03:00:00Z', '2026-10-19T04:00:00Z'),
  ];
  assert.deepEqual(filterCalendarEventsToRange(events, range).map((event) => event.id), ['prior-overlap', 'last-day', 'prior-timed-overlap']);
});

test('Today is inactive only when the selected range contains the local current date', () => {
  assert.equal(typeof calendarRangeContainsDate, 'function');
  const today = new Date(2026, 9, 18, 12);
  assert.equal(calendarRangeContainsDate(getCalendarRange('week', today), today), true);
  assert.equal(calendarRangeContainsDate(getCalendarRange('15days', today), today), true);
  assert.equal(calendarRangeContainsDate(getCalendarRange('month', today), today), true);
  assert.equal(calendarRangeContainsDate(getCalendarRange('custom', today, { from: '2026-10-17', to: '2026-10-19' }), today), true);
  assert.equal(calendarRangeContainsDate(getCalendarRange('custom', today, { from: '2026-10-01', to: '2026-10-17' }), today), false);
  assert.equal(calendarRangeContainsDate(getCalendarRange('week', new Date(2026, 9, 11, 12)), today), false);
});

test('Calendar UI shows actual contact data with readable typography and only configured connection options', () => {
  const row = source('../src/components/calendar/CalendarMemberRow.tsx');
  const eventRow = source('../src/components/calendar/CalendarEventRow.tsx');
  const summary = source('../src/components/calendar/CalendarSummaryCards.tsx');
  const actions = source('../src/components/calendar/CalendarConnectionActions.tsx');
  const page = source('../src/components/CalendarView.tsx');
  assert.doesNotMatch(row, />Ativo<\/span>/u);
  assert.match(row, /member\.phone\?\.activePhoneE164/u);
  assert.match(row, /text-\[15px\]/u);
  assert.match(eventRow, /text-\[15px\]/u);
  assert.match(summary, /Colaboradores conectados/u);
  assert.doesNotMatch(summary, /membership/u);
  assert.doesNotMatch(actions, /\(\['google', 'microsoft'\] as const\)/u);
  assert.match(page, /filterCalendarEventsToRange\(scopedEvents, calendarRange\)/u);
});
