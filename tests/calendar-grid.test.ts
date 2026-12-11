import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { calendarGridSegments, calendarMonthDates, calendarWeekDates, safeCalendarSourceColor } from '../src/calendar/grid.ts';
import type { CalendarEventDTO, CalendarEventDateDTO } from '../src/calendar/types.ts';
import { CalendarGridView } from '../src/components/calendar/CalendarGridView.tsx';
import { CalendarMemberAgenda, filterCalendarEventsBySources } from '../src/components/calendar/CalendarMemberAgenda.tsx';

function event(id: string, start: CalendarEventDateDTO, end: CalendarEventDateDTO, options: Partial<CalendarEventDTO> = {}): CalendarEventDTO {
  return {
    id, ownerMembershipId: 'member-1', ownerName: 'Pessoa', provider: 'google', status: 'CONFIRMED', title: id,
    start, end, recurrence: null, updatedAt: null, ...options,
  };
}

const timed = (dateTime: string, timeZone = 'UTC'): CalendarEventDateDTO => ({ kind: 'dateTime', dateTime, timeZone });
const allDay = (date: string): CalendarEventDateDTO => ({ kind: 'date', date, timeZone: null });

test('week and month grids cover the expected local dates and Monday-first weeks', () => {
  assert.deepEqual(calendarWeekDates('2026-12-09'), ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']);
  const month = calendarMonthDates('2026-02-12');
  assert.equal(month.length, 35, 'months use the minimum number of complete weeks');
  assert.equal(month[0], '2026-01-26');
  assert.equal(month[6], '2026-02-01');
  assert.equal(month[34], '2026-03-01');
  assert.equal(calendarMonthDates('2021-02-01').length, 28, 'a Monday-start February uses four weeks');
  assert.equal(calendarMonthDates('2026-12-01').length, 35, 'December 2026 uses five weeks');
  assert.equal(calendarMonthDates('2026-08-01').length, 42, 'August 2026 uses six weeks');
});

test('weekly segments split midnight crossings and lay overlapping appointments side by side', () => {
  const dates = calendarWeekDates('2026-12-07');
  const events = [
    event('overlap-a', timed('2026-12-07T09:00:00Z'), timed('2026-12-07T11:00:00Z')),
    event('overlap-b', timed('2026-12-07T10:00:00Z'), timed('2026-12-07T12:00:00Z')),
    event('overlap-c', timed('2026-12-07T11:00:00Z'), timed('2026-12-07T13:00:00Z')),
    event('overnight', timed('2026-12-07T23:30:00Z'), timed('2026-12-08T01:00:00Z')),
  ];
  const { timed: segments } = calendarGridSegments(events, dates, 'UTC');
  const overlap = segments.filter((segment) => segment.date === '2026-12-07' && segment.startMinute < 13 * 60);
  assert.equal(overlap.length, 3);
  assert.ok(overlap.every((segment) => segment.laneCount === 2));
  assert.deepEqual(segments.filter((segment) => segment.event.id === 'overnight').map(({ date, startMinute, endMinute }) => ({ date, startMinute, endMinute })), [
    { date: '2026-12-07', startMinute: 1410, endMinute: 1440 },
    { date: '2026-12-08', startMinute: 0, endMinute: 60 },
  ]);
});

test('all-day and multi-day events use exclusive end dates and clip to visible dates', () => {
  const dates = ['2026-12-08', '2026-12-09', '2026-12-10'];
  const result = calendarGridSegments([
    event('all-day-two-days', allDay('2026-12-07'), allDay('2026-12-09')),
    event('long-timed', timed('2026-12-08T06:00:00Z'), timed('2026-12-09T10:00:00Z')),
  ], dates, 'UTC');
  assert.deepEqual(result.allDay.map((segment) => segment.date), ['2026-12-08']);
  assert.deepEqual(result.timed.filter((segment) => segment.event.id === 'long-timed').map(({ date, startMinute, endMinute }) => ({ date, startMinute, endMinute })), [
    { date: '2026-12-08', startMinute: 360, endMinute: 1440 },
    { date: '2026-12-09', startMinute: 0, endMinute: 600 },
  ]);
});

test('timezone conversion keeps events on the correct civil day and excludes an end at midnight', () => {
  const dates = ['2026-12-07', '2026-12-08'];
  const { timed: segments } = calendarGridSegments([
    event('zone-boundary', timed('2026-12-08T01:30:00Z', 'UTC'), timed('2026-12-08T02:30:00Z', 'UTC')),
    event('midnight-end', timed('2026-12-08T02:00:00Z', 'UTC'), timed('2026-12-08T03:00:00Z', 'UTC')),
  ], dates, 'America/Sao_Paulo');
  assert.deepEqual(segments.map(({ event: item, date, startMinute, endMinute }) => ({ id: item.id, date, startMinute, endMinute })), [
    { id: 'zone-boundary', date: '2026-12-07', startMinute: 1350, endMinute: 1410 },
    { id: 'midnight-end', date: '2026-12-07', startMinute: 1380, endMinute: 1440 },
  ]);
});

test('calendar displays retain API-filtered Google and Microsoft events and private titles', async () => {
  const events = [
    event('Ocupado', timed('2026-12-07T10:00:00Z'), timed('2026-12-07T10:30:00Z'), { title: 'Ocupado', recurrence: null }),
    event('Microsoft appointment', timed('2026-12-08T10:00:00Z'), timed('2026-12-08T11:00:00Z'), { provider: 'microsoft', recurrence: { isOccurrence: true, seriesId: 'series', originalStart: '2026-12-08T10:00:00Z' } }),
  ];
  const html = renderToStaticMarkup(React.createElement(CalendarGridView, { events, period: 'week', from: '2026-12-07' }));
  assert.match(html, /Ocupado/u);
  assert.match(html, /Microsoft appointment/u);
  assert.doesNotMatch(html, /Outlook/u, 'cards avoid repeating the event provider');
  assert.match(html, /background-color:#f1f5f9/u, 'appointments use neutral colors without claiming a source calendar');
  assert.match(html, /overflow-auto/u);
  assert.match(html, /touch-pan-y/u);
  assert.match(html, /min-w-\[875px\]/u);
  const details = await readFile(new URL('../src/components/calendar/CalendarGridView.tsx', import.meta.url), 'utf8');
  assert.match(details, /Microsoft Outlook/u);
  assert.match(details, /event\.status === 'CANCELLED' \? 'Cancelado' : 'Confirmado'/u);
  assert.match(details, /event\.recurrence\?\.isOccurrence/u);
  assert.match(details, /sourceLabel\?: string \| null/u, 'the details component can accept source labels when the contract adds them');
});

test('source colors are restricted to safe hex values and source styling remains visual only', async () => {
  assert.equal(safeCalendarSourceColor('#abc'), '#abc');
  assert.equal(safeCalendarSourceColor('#00a83e'), '#00a83e');
  assert.equal(safeCalendarSourceColor('red; background:url(https://evil.test)'), null);
  assert.equal(safeCalendarSourceColor('https://example.test'), null);
  const events = [event('source-event', timed('2026-12-07T10:00:00Z'), timed('2026-12-07T10:30:00Z'), { sourceId: 'source-1', sourceName: 'Agenda principal', sourceColor: '#00a83e' })];
  const html = renderToStaticMarkup(React.createElement(CalendarGridView, { events, period: 'week', from: '2026-12-07' }));
  assert.match(html, /color-mix\(in srgb, #00a83e 12%, white\)/u);
  const agenda = await readFile(new URL('../src/components/calendar/CalendarMemberAgenda.tsx', import.meta.url), 'utf8');
  assert.match(agenda, /aria-label="Minicalendário"/u);
  assert.match(agenda, /onSelectDate=\{selectMiniCalendarDate\}/u);
  assert.match(agenda, /type="checkbox" checked=\{/u);
  assert.match(agenda, /selectedSourceIds/u);
  assert.match(agenda, /filterCalendarEventsBySources\(events, selectedSourceIds\)/u, 'source filters change only the displayed event set');
});

test('agenda filters distinguish all, one, and no calendars while excluding unassigned events in partial selections', () => {
  const events = [
    event('source-a', timed('2026-12-07T10:00:00Z'), timed('2026-12-07T11:00:00Z'), { sourceId: 'a' }),
    event('source-b', timed('2026-12-08T10:00:00Z'), timed('2026-12-08T11:00:00Z'), { sourceId: 'b' }),
    event('unassigned', timed('2026-12-09T10:00:00Z'), timed('2026-12-09T11:00:00Z'), { sourceId: null, title: 'Ocupado' }),
  ];
  assert.deepEqual(filterCalendarEventsBySources(events, null), events, 'all mode retains events with unknown source');
  assert.deepEqual(filterCalendarEventsBySources(events, []), [], 'none mode stays empty');
  assert.deepEqual(filterCalendarEventsBySources(events, ['b']).map(({ id }) => id), ['source-b']);
});

test('monthly view offers the day detail action and summarizes excess events', () => {
  const events = Array.from({ length: 4 }, (_, index) => event(`Evento ${index + 1}`, timed(`2026-12-08T${String(9 + index).padStart(2, '0')}:00:00Z`), timed(`2026-12-08T${String(9 + index).padStart(2, '0')}:30:00Z`)));
  const html = renderToStaticMarkup(React.createElement(CalendarGridView, { events, period: 'month', from: '2026-12-01' }));
  assert.match(html, /Visualização mensal/u);
  assert.match(html, /Ver compromissos de terça-feira, 8 de dezembro de 2026/u);
  assert.match(html, /\+1 compromisso/u);
  assert.match(html, /md:hidden/u, 'mobile month cells fit the screen without a wide calendar canvas');
  assert.match(html, /hidden min-w-0 md:block/u, 'desktop month grid keeps seven spacious columns');
});

test('calendar is the page-entry default and keeps the monthly grid available without events', async () => {
  const html = renderToStaticMarkup(React.createElement(CalendarMemberAgenda, {
    events: [], isLoading: false, error: null, retryableError: true, period: 'month', rangeFrom: '2026-12-01', selectedDate: '2026-12-09',
    customFrom: '', customTo: '', hasConnection: true, own: true, rangeLabel: 'dezembro de 2026',
    navigationDisabled: false, todayDisabled: false, onPeriodChange: () => undefined, onCustomFromChange: () => undefined,
    onCustomToChange: () => undefined, onPrevious: () => undefined, onNext: () => undefined, onToday: () => undefined, onDateSelect: () => undefined, onRetry: () => undefined,
  }));
  assert.match(html, /aria-label="Visualização da agenda"/u);
  assert.ok(html.indexOf('Calendário</button>') < html.indexOf('Lista</button>'), 'Calendar is the first view option');
  assert.match(html, /aria-pressed="true"[^>]*>.*Calendário/u);
  assert.match(html, /aria-label="Visualização mensal"/u);
  assert.doesNotMatch(html, /Nenhum compromisso neste período|Personalizado|15 dias|>Semana</u);
  assert.match(html, /0 compromissos/u);
  const source = await readFile(new URL('../src/components/calendar/CalendarMemberAgenda.tsx', import.meta.url), 'utf8');
  assert.match(source, /useState<CalendarViewMode>\('calendar'\)/u);
  assert.match(source, /viewMode: controlledViewMode/u, 'the page owns the mode across expanded member rows');
  assert.doesNotMatch(source, /localStorage\.getItem\(CALENDAR_VIEW_MODE_KEY\)/u);
  assert.match(source, /if \(mode === 'calendar' && period !== 'month'\) onPeriodChange\('month'\)/u);
  assert.match(source, /knownSources/u, 'source filters survive a month that has no events');
  assert.match(source, /setSelectedSourceIds\(\[\]\)/u, 'the unchecked-all state is explicit');
  assert.match(source, /setSelectedSourceIds\(null\)/u, 'all agendas can be restored explicitly');
  assert.match(source, /rangeFrom !== pendingDaySelection\.previousRangeFrom/u, 'cross-month details wait for the new range');
  assert.match(source, /setDaySelectionRequest\(\{ date: pendingDaySelection\.date, id: pendingDaySelection\.id \}\)/u);
  assert.match(source, /role="alert"/u);
  assert.match(source, /role="status" aria-label="Carregando calendário"/u);
  assert.match(source, /Calendário[\s\S]*Lista/u, 'Calendar appears before List in the view selector');
});

test('calendar sidebar shows a source-color legend below the navigation panel', () => {
  const previousWindow = Reflect.get(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { innerWidth: 1280 } });
  try {
    const html = renderToStaticMarkup(React.createElement(CalendarMemberAgenda, {
      events: [
        event('trabalho', timed('2026-12-09T09:00:00Z'), timed('2026-12-09T09:30:00Z'), { sourceId: 'work', sourceName: 'Trabalho', sourceColor: '#00a83e' }),
        event('pessoal', timed('2026-12-10T10:00:00Z'), timed('2026-12-10T10:30:00Z'), { sourceId: 'personal', sourceName: 'Pessoal', sourceColor: null }),
      ], isLoading: false, error: null, retryableError: true, period: 'month', rangeFrom: '2026-12-01', selectedDate: '2026-12-09',
      viewMode: 'calendar', customFrom: '', customTo: '', hasConnection: true, own: true, rangeLabel: 'dezembro de 2026',
      navigationDisabled: false, todayDisabled: false, onPeriodChange: () => undefined, onCustomFromChange: () => undefined,
      onCustomToChange: () => undefined, onPrevious: () => undefined, onNext: () => undefined, onToday: () => undefined,
      onDateSelect: () => undefined, onRetry: () => undefined,
    }));
    const panelPosition = html.indexOf('id="calendar-navigation-sidebar"');
    const legendPosition = html.indexOf('aria-label="Legenda"');
    assert.ok(panelPosition >= 0 && legendPosition > panelPosition, 'the legend follows the navigation and agenda panel');
    assert.match(html, />Legenda</u);
    assert.match(html, /Trabalho/u);
    assert.match(html, /border-left-color:#00a83e/u);
    assert.match(html, /Pessoal · cor padrão/u, 'agendas without a color use the neutral swatch and say so');
    assert.match(html, /border-left-color:#94a3b8/u);
  } finally {
    if (previousWindow === undefined) Reflect.deleteProperty(globalThis, 'window');
    else Object.defineProperty(globalThis, 'window', { configurable: true, value: previousWindow });
  }
});

test('month distinguishes today from selection and keeps keyboard focus separate', async () => {
  const source = await readFile(new URL('../src/components/calendar/CalendarGridView.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /ring-1 ring-inset ring-emerald-500/u, 'today does not outline the whole cell');
  assert.match(source, /aria-current=\{date === today \? 'date' : undefined\}/u);
  assert.match(source, /aria-pressed=\{date === selectedDate\}/u);
  assert.match(source, /focus-visible:ring-2 focus-visible:ring-emerald-600/u);
  assert.match(source, /onDateSelect\(date\)/u);
  assert.match(source, /setSelectedDay\(null\)/u, 'closing the day details allows the same date to be selected again');
});

test('day-detail requests are consumed once and canceled when leaving the calendar or navigating', async () => {
  const grid = await readFile(new URL('../src/components/calendar/CalendarGridView.tsx', import.meta.url), 'utf8');
  const agenda = await readFile(new URL('../src/components/calendar/CalendarMemberAgenda.tsx', import.meta.url), 'utf8');
  assert.match(grid, /onDaySelectionRequestHandled\?\.\(daySelectionRequest\.id\)/u, 'the grid acknowledges a request after opening its day details');
  assert.match(agenda, /const acknowledgeDaySelectionRequest = useCallback\(\(id: number\) => \{\s*setDaySelectionRequest\(\(current\) => current\?\.id === id \? null : current\);/u, 'the parent consumes only the matching one-shot request');
  assert.match(agenda, /if \(mode !== 'calendar'\) \{\s*setPendingDaySelection\(null\);\s*setDaySelectionRequest\(null\);/u, 'switching to List cancels pending or stale requests');
  assert.match(agenda, /onPrevious=\{\(\) => cancelPendingDaySelection\(onPrevious\)\}[\s\S]*onNext=\{\(\) => cancelPendingDaySelection\(onNext\)\}[\s\S]*onToday=\{\(\) => cancelPendingDaySelection\(onToday\)\}/u, 'period navigation cannot reopen a previously selected day');
});

test('agenda preserves loading and error presentation while the display mode is available', () => {
  const props = {
    events: [], retryableError: true, period: 'week' as const, rangeFrom: '2026-12-07', selectedDate: '2026-12-09', customFrom: '', customTo: '',
    hasConnection: true, own: true, rangeLabel: '7–13 de dezembro de 2026', navigationDisabled: false, todayDisabled: false,
    onPeriodChange: () => undefined, onCustomFromChange: () => undefined, onCustomToChange: () => undefined,
    onPrevious: () => undefined, onNext: () => undefined, onToday: () => undefined, onDateSelect: () => undefined, onRetry: () => undefined,
  };
  const loading = renderToStaticMarkup(React.createElement(CalendarMemberAgenda, { ...props, isLoading: true, error: null }));
  assert.match(loading, /aria-label="Carregando calendário"/u);
  const failed = renderToStaticMarkup(React.createElement(CalendarMemberAgenda, { ...props, isLoading: false, error: 'Falha temporária' }));
  assert.match(failed, /role="alert"/u);
  assert.match(failed, /Tentar novamente/u);
  assert.match(failed, /aria-label="Visualização da agenda"/u);
});

test('week and month provide a compact mobile layout, accessible event details, and private busy cards', async () => {
  const week = renderToStaticMarkup(React.createElement(CalendarGridView, { events: [event('Busy', timed('2026-12-07T10:00:00Z'), timed('2026-12-07T10:30:00Z'), { title: 'Ocupado', sourceId: 'private-source', sourceName: 'Agenda reservada' })], period: 'week', from: '2026-12-07' }));
  assert.match(week, /md:hidden/u);
  assert.match(week, /Agenda semanal/u);
  assert.match(week, /Ocupado/u);
  assert.doesNotMatch(week, /title="Ocupado/u, 'cards no longer rely on native browser tooltips');
  const source = await readFile(new URL('../src/components/calendar/CalendarGridView.tsx', import.meta.url), 'utf8');
  assert.match(source, /function isPrivateEvent/u);
  assert.match(source, /!privateEvent &&/u, 'busy details do not reveal provider, recurrence, or source metadata');
  assert.match(source, /role="tooltip"/u);
  assert.match(source, /max-h-\[calc\(100dvh-17rem\)\]/u);
  assert.doesNotMatch(source, /Horários em \{timeZone\}/u, 'the visible timezone captions are removed');
  assert.doesNotMatch(source, /\$\{timeZone \? ` \(\$\{timeZone\}\)`/u, 'event details do not append the timezone name');
  assert.match(source, /variant="event-details"/u, 'event details use the wider dialog variant');
  assert.match(source, /text-\[13px\].*sm:whitespace-nowrap/u, 'long dates stay on one line on wider screens and can wrap on narrow phones');
  const styles = await readFile(new URL('../src/index.css', import.meta.url), 'utf8');
  assert.match(styles, /container-type: inline-size/u);
  assert.match(styles, /@container calendar-month-cell \(max-width: 189px\)/u);
  assert.match(styles, /@container calendar-month-cell \(max-width: 74px\)/u, 'very narrow cells can wrap the all-day label and long words');
  assert.match(styles, /@container calendar-month-cell \(max-width: 74px\)[\s\S]*?text-overflow: ellipsis;[\s\S]*?white-space: nowrap;/u, 'extremely narrow cells keep the title readable with a single ellipsized line');
  assert.match(styles, /min-height: 44px/u);
  assert.match(styles, /font-size: 13px/u);
  assert.match(source, /gridAutoRows: `minmax\(max\(8rem, calc\(\(100dvh - 24rem\) \/ \$\{dates\.length \/ 7\}\)\), auto\)`/u, 'month row minimum accounts for the displayed week count');
  assert.doesNotMatch(source, /aria-label="Visualização mensal" className="max-h-/u, 'the monthly grid uses document scrolling instead of a nested scroll region');
  const month = renderToStaticMarkup(React.createElement(CalendarGridView, { events: [
    event('holiday', allDay('2026-12-10'), allDay('2026-12-11'), { title: 'Feriado de confraternização', sourceId: 'holiday-calendar', sourceName: 'Feriados', sourceColor: '#ff9900' }),
    event('busy', timed('2026-12-10T14:00:00Z'), timed('2026-12-10T14:30:00Z'), { title: 'Ocupado', sourceId: 'private-calendar', sourceName: 'Agenda particular', sourceColor: '#8b5cf6' }),
  ], period: 'month', from: '2026-12-01' }));
  assert.match(month, /Dia inteiro/u);
  assert.match(month, /border-left-color:#ff9900/u);
  assert.match(month, /border-left-color:#8b5cf6/u, 'busy event cards retain their agenda color');
  assert.doesNotMatch(month, /Agenda particular/u, 'a private source name is not exposed in the month card');
});
