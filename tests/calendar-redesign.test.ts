import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { getCalendarRange, formatCalendarRangeLabel, shiftCalendarPeriod, shiftCustomCalendarRange } from '../src/calendar/ranges.ts';
import { formatCalendarEventGroupDateParts, groupCalendarEventsByDate } from '../src/calendar/events-presentation.ts';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CalendarEventRow } from '../src/components/calendar/CalendarEventRow.tsx';
import type { CalendarEventDTO } from '../src/calendar/types.ts';

const source = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

function event(id: string, start: CalendarEventDTO['start'], title = id): CalendarEventDTO {
  return {
    id,
    ownerMembershipId: 'member-a',
    ownerName: 'Pessoa A',
    provider: 'google',
    status: 'CONFIRMED',
    title,
    start,
    end: start.kind === 'date'
      ? { kind: 'date', date: '2026-10-20', timeZone: null }
      : { ...start, dateTime: '2026-10-19T14:00:00Z' },
    recurrence: id === 'recurring' ? { isOccurrence: true, seriesId: 'series-a', originalStart: '2026-12-03T09:00:00-03:00' } : null,
    updatedAt: null,
  };
}

test('calendar range heading is localized and navigation moves by the selected period', () => {
  const reference = new Date(2026, 9, 21, 12);
  const range = getCalendarRange('week', reference);
  assert.match(formatCalendarRangeLabel('week', range), /19.*25.*out.*2026/iu);
  const previous = shiftCalendarPeriod(reference, 'week', -1);
  assert.equal(getCalendarRange('week', previous).from.slice(0, 10), '2026-10-12');
  const nextMonth = shiftCalendarPeriod(new Date(2026, 0, 31, 12), 'month', 1);
  assert.equal(getCalendarRange('month', nextMonth).from.slice(0, 10), '2026-02-01');
});

test('range labels use natural Portuguese across months and years', () => {
  assert.equal(formatCalendarRangeLabel('week', getCalendarRange('week', new Date(2026, 9, 14, 12))), '12–18 de outubro de 2026');
  assert.equal(formatCalendarRangeLabel('custom', getCalendarRange('custom', new Date(), { from: '2026-10-28', to: '2026-11-03' })), '28 de outubro – 3 de novembro de 2026');
  assert.equal(formatCalendarRangeLabel('custom', getCalendarRange('custom', new Date(), { from: '2026-12-30', to: '2027-01-02' })), '30 de dezembro de 2026 – 2 de janeiro de 2027');
});

test('custom period navigation shifts its inclusive local range without changing its length', () => {
  const shifted = shiftCustomCalendarRange('2026-10-30', '2026-11-02', 1);
  assert.deepEqual(shifted, { from: '2026-11-03', to: '2026-11-06' });
  assert.throws(() => shiftCustomCalendarRange('2026-02-30', '2026-03-01', 1), /válido/iu);
});

test('event groups use local display dates and keep date-only all-day dates stable', () => {
  const events = [
    event('later', { kind: 'dateTime', dateTime: '2026-10-20T03:30:00Z', timeZone: 'America/Sao_Paulo' }),
    event('all-day', { kind: 'date', date: '2026-10-19', timeZone: null }),
    event('recurring', { kind: 'dateTime', dateTime: '2026-10-19T11:00:00Z', timeZone: 'America/Sao_Paulo' }),
  ];
  const groups = groupCalendarEventsByDate(events);
  assert.deepEqual(groups.map((group) => group.date), ['2026-10-19', '2026-10-20']);
  assert.deepEqual(groups[0]?.events.map((item) => item.id), ['all-day', 'recurring']);
});

test('event date tile stays on its calendar day and renders time, recurrence and status', () => {
  assert.deepEqual(formatCalendarEventGroupDateParts('2026-10-19'), { weekday: 'SEG', day: '19', month: 'OUT' });
  const scheduled = event('recurring', { kind: 'dateTime', dateTime: '2026-10-19T13:30:00Z', timeZone: 'America/Sao_Paulo' });
  const timedHtml = renderToStaticMarkup(createElement(CalendarEventRow, { event: scheduled, date: '2026-10-19' }));
  assert.match(timedHtml, /aria-label="Segunda-feira, 19 de outubro de 2026"/u);
  assert.match(timedHtml, /10:30–11:00/u);
  assert.match(timedHtml, /Recorrente/u);
  assert.match(timedHtml, /Confirmado/u);
  const allDayHtml = renderToStaticMarkup(createElement(CalendarEventRow, { event: event('all-day', { kind: 'date', date: '2026-10-19', timeZone: null }, 'Ocupado'), date: '2026-10-19' }));
  assert.match(allDayHtml, /Dia inteiro/u);
  assert.match(allDayHtml, /Ocupado/u);
});

test('calendar menu uses viewport positioning, escape, outside click and focus restoration', () => {
  const menu = source('../src/components/calendar/CalendarActionMenu.tsx');
  const actions = source('../src/components/calendar/CalendarConnectionActions.tsx');
  assert.match(menu, /placeTeamMenu\(/u);
  assert.match(menu, /isOutsideTeamMenu\(/u);
  assert.match(menu, /event\.key === 'Escape'/u);
  assert.match(menu, /aria-haspopup="menu" aria-expanded=\{open\}/u);
  assert.match(menu, /role="menu"/u);
  assert.match(menu, /triggerRef\.current\?\.focus\(\)/u);
  assert.match(menu, /createPortal\(/u);
  assert.match(actions, /focusTriggerBeforeSelect: true/u);
});

test('calendar view keeps one primary row control and separates interactive actions', () => {
  const row = source('../src/components/calendar/CalendarMemberRow.tsx');
  assert.match(row, /aria-expanded=\{expanded\}[\s\S]*aria-controls=\{agendaPanelId\}/u);
  const primaryButtonEnd = row.indexOf('</button>');
  const actionsPosition = row.indexOf('<CalendarConnectionActions');
  assert.ok(primaryButtonEnd >= 0 && actionsPosition > primaryButtonEnd);
});

test('calendar fills the Dashboard content without spreading member metadata across ultrawide rows', () => {
  const page = source('../src/components/CalendarView.tsx');
  const shell = source('../src/components/Dashboard.tsx');
  const gate = source('../src/components/CommercialFeatureGate.tsx');
  const row = source('../src/components/calendar/CalendarMemberRow.tsx');
  assert.match(page, /aria-label=\{isOwner \? 'Calendário da organização' : 'Minha agenda'\} className="min-w-0 w-full/u);
  assert.doesNotMatch(page, /max-w-7xl|w-screen|100vw/u);
  assert.match(shell, /flex-1 overflow-y-auto overscroll-contain p-3\.5 sm:p-6 lg:p-8/u);
  assert.match(gate, /if \(allowed\) return <>\{children\}<\/>/u);
  assert.match(row, /group col-start-1 row-start-1 flex min-h-10 min-w-0 flex-wrap items-center gap-x-5 gap-y-3/u);
  assert.match(page, /<div className="divide-y divide-slate-100">/u);
  assert.match(row, /<article className="min-w-0" style=\{\{ contentVisibility: 'auto'/u);
  assert.doesNotMatch(row, /-mx-/u);
});

test('summary distinguishes collaborators without a calendar from those with an inactive connection', () => {
  const summary = source('../src/components/calendar/CalendarSummaryCards.tsx');
  const page = source('../src/components/CalendarView.tsx');
  assert.match(summary, /Sem calendário conectado/u);
  assert.match(page, /pendingConnectionCount = Math\.max\(0, members\.length - connectedCount - reauthMembershipIds\.size\)/u);
});

test('calendar period navigation exposes accessible Today and adjacent period controls', () => {
  const navigation = source('../src/components/calendar/CalendarPeriodNavigation.tsx');
  assert.match(navigation, /aria-label="Período anterior"/u);
  assert.match(navigation, /aria-label="Próximo período"/u);
  assert.match(navigation, />Hoje<\/button>/u);
});

test('agenda events are grouped under dates and distinguish all-day, recurring, and cancelled events', () => {
  const agenda = source('../src/components/calendar/CalendarMemberAgenda.tsx');
  const eventRow = source('../src/components/calendar/CalendarEventRow.tsx');
  const group = source('../src/components/calendar/CalendarEventGroup.tsx');
  assert.match(agenda, /groupCalendarEventsByDate\(events\)/u);
  assert.match(group, /formatCalendarEventGroupHeading\(date\)/u);
  assert.match(eventRow, /Dia inteiro/u);
  assert.match(eventRow, /Recorrente/u);
  assert.match(eventRow, /Cancelado/u);
  assert.doesNotMatch(eventRow, /formatCalendarEventDay/u);
});

test('agenda panel animates open and respects reduced motion', () => {
  const css = source('../src/index.css');
  assert.match(css, /\.calendar-agenda-panel:not\(\[hidden\]\)[\s\S]*animation: calendar-agenda-enter 180ms/u);
  assert.match(css, /\.calendar-agenda-panel\[data-closing="true"\][\s\S]*grid-template-rows: 0fr;[\s\S]*animation: none;/u, 'closing collapses the panel while it fades');
  assert.match(css, /transition: grid-template-rows 180ms ease-in, opacity 180ms ease-in, transform 180ms ease-in/u);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.calendar-agenda-panel:not\(\[hidden\]\)[\s\S]*animation: none/u);
  assert.match(css, /prefers-reduced-motion: reduce\)[\s\S]*transition: none/u);
});

test('agenda exposes loading, empty, retryable-error, and invalid-range states accessibly', () => {
  const agenda = source('../src/components/calendar/CalendarMemberAgenda.tsx');
  assert.match(agenda, /role="status" aria-label="Carregando compromissos"/u);
  assert.match(agenda, /Nenhum compromisso neste período/u);
  assert.match(agenda, /role="alert"/u);
  assert.match(agenda, /retryableError &&/u);
});
