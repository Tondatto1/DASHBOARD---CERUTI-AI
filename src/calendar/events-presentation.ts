import type { CalendarEventDTO } from './types';
import type { CalendarRange } from './ranges';

// Calendar ranges use local midnight boundaries; date-only event ends are exclusive.
export function filterCalendarEventsToRange(events: CalendarEventDTO[], range: CalendarRange): CalendarEventDTO[] {
  const from = Date.parse(range.from);
  const to = Date.parse(range.to);
  const fromDate = range.from.slice(0, 10);
  const toDate = range.to.slice(0, 10);
  return events.filter((event) => {
    if (event.start.kind === 'date' && event.end.kind === 'date') {
      return event.start.date < toDate && event.end.date > fromDate;
    }
    if (event.start.kind !== 'dateTime' || event.end.kind !== 'dateTime') return false;
    return Date.parse(event.start.dateTime) < to && Date.parse(event.end.dateTime) > from;
  });
}

export interface CalendarEventGroup {
  date: string;
  events: CalendarEventDTO[];
}

function localDateKey(value: Date, timeZone?: string | null): string {
  const options: Intl.DateTimeFormatOptions = { year: 'numeric', month: '2-digit', day: '2-digit' };
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-CA', timeZone ? { ...options, timeZone } : options).formatToParts(value);
  } catch {
    parts = new Intl.DateTimeFormat('en-CA', options).formatToParts(value);
  }
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function calendarEventGroupDate(event: CalendarEventDTO, displayTimeZone?: string): string {
  if (event.start.kind === 'date') return event.start.date;
  return localDateKey(new Date(event.start.dateTime), displayTimeZone ?? event.start.timeZone);
}

export function groupCalendarEventsByDate(events: CalendarEventDTO[], displayTimeZone?: string): CalendarEventGroup[] {
  const groups = new Map<string, CalendarEventDTO[]>();
  for (const event of events) {
    const date = calendarEventGroupDate(event, displayTimeZone);
    const group = groups.get(date) ?? [];
    group.push(event);
    groups.set(date, group);
  }
  return Array.from(groups, ([date, groupedEvents]) => ({
    date,
    events: groupedEvents.sort((left, right) => {
      const leftValue = left.start.kind === 'date' ? Date.parse(`${left.start.date}T00:00:00Z`) : Date.parse(left.start.dateTime);
      const rightValue = right.start.kind === 'date' ? Date.parse(`${right.start.date}T00:00:00Z`) : Date.parse(right.start.dateTime);
      return leftValue - rightValue;
    }),
  })).sort((left, right) => left.date.localeCompare(right.date));
}

export function formatCalendarEventGroupHeading(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  const value = new Date(year!, month! - 1, day!);
  const label = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }).format(value);
  return label.charAt(0).toLocaleUpperCase('pt-BR') + label.slice(1);
}

export function formatCalendarEventGroupDateParts(date: string): { weekday: string; day: string; month: string } {
  const [year, month, day] = date.split('-').map(Number);
  const value = new Date(year!, month! - 1, day!);
  return {
    weekday: new Intl.DateTimeFormat('pt-BR', { weekday: 'short' }).format(value).replace('.', '').toLocaleUpperCase('pt-BR'),
    day: new Intl.DateTimeFormat('pt-BR', { day: '2-digit' }).format(value),
    month: new Intl.DateTimeFormat('pt-BR', { month: 'short' }).format(value).replace('.', '').toLocaleUpperCase('pt-BR'),
  };
}
