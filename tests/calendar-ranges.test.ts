import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getCalendarRange } from '../src/calendar/ranges.ts';

test('week range starts Monday and ends at next local midnight with RFC3339 offsets', () => {
  const range = getCalendarRange('week', new Date(2026, 9, 21, 12));
  assert.match(range.from, /^2026-10-19T00:00:00[+-]\d{2}:\d{2}$/u);
  assert.match(range.to, /^2026-10-26T00:00:00[+-]\d{2}:\d{2}$/u);
});

test('month and 15-day ranges use exclusive local end boundaries', () => {
  const ref = new Date(2026, 9, 21, 12);
  assert.match(getCalendarRange('month', ref).from, /^2026-10-01T/u);
  assert.match(getCalendarRange('month', ref).to, /^2026-11-01T/u);
  assert.match(getCalendarRange('15days', ref).to, /^2026-11-05T/u);
});

test('custom range rejects invalid or longer than 366 local calendar days', () => {
  assert.throws(() => getCalendarRange('custom', new Date(), { from: '2026-01-01', to: '2027-01-02' }), /366/u);
  assert.throws(() => getCalendarRange('custom', new Date(), { from: '2026-02-30', to: '2026-03-01' }), /válido/u);
  assert.doesNotThrow(() => getCalendarRange('custom', new Date(), { from: '2026-01-01', to: '2027-01-01' }));
});
