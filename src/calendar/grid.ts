import type { CalendarEventDTO } from './types';

export interface CalendarTimedSegment {
  event: CalendarEventDTO;
  date: string;
  startMinute: number;
  endMinute: number;
  lane: number;
  laneCount: number;
}

export interface CalendarAllDaySegment {
  event: CalendarEventDTO;
  date: string;
}

export function addCalendarDays(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(Date.UTC(year!, month! - 1, day! + days));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

export function calendarWeekDates(fromDate: string): string[] {
  const date = new Date(`${fromDate.slice(0, 10)}T12:00:00Z`);
  const mondayOffset = (date.getUTCDay() + 6) % 7;
  const monday = addCalendarDays(fromDate.slice(0, 10), -mondayOffset);
  return Array.from({ length: 7 }, (_, index) => addCalendarDays(monday, index));
}

export function calendarMonthDates(monthDate: string): string[] {
  const [year, month] = monthDate.slice(0, 10).split('-').map(Number);
  const first = `${year}-${String(month).padStart(2, '0')}-01`;
  const firstDay = calendarWeekDates(first)[0]!;
  const firstWeekdayOffset = (new Date(`${first}T12:00:00Z`).getUTCDay() + 6) % 7;
  const monthDayCount = new Date(Date.UTC(year!, month!, 0)).getUTCDate();
  const weekCount = Math.ceil((firstWeekdayOffset + monthDayCount) / 7);
  return Array.from({ length: weekCount * 7 }, (_, index) => addCalendarDays(firstDay, index));
}

function zonedDateKey(value: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(value);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function zonedMinute(value: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(value);
  const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? 0);
  const minute = Number(parts.find((part) => part.type === 'minute')?.value ?? 0);
  return hour * 60 + minute + value.getSeconds() / 60;
}

function assignOverlapLanes(segments: Array<Omit<CalendarTimedSegment, 'lane' | 'laneCount'>>): CalendarTimedSegment[] {
  const sorted = [...segments].sort((left, right) => left.startMinute - right.startMinute || right.endMinute - left.endMinute);
  const result: CalendarTimedSegment[] = [];
  let cluster: typeof sorted = [];
  let clusterEnd = -1;
  const flush = () => {
    if (!cluster.length) return;
    const laneEnds: number[] = [];
    const placed = cluster.map((segment) => {
      let lane = laneEnds.findIndex((end) => end <= segment.startMinute);
      if (lane < 0) lane = laneEnds.length;
      laneEnds[lane] = segment.endMinute;
      return { ...segment, lane };
    });
    const laneCount = laneEnds.length;
    result.push(...placed.map((segment) => ({ ...segment, laneCount })));
    cluster = [];
    clusterEnd = -1;
  };
  for (const segment of sorted) {
    if (cluster.length && segment.startMinute >= clusterEnd) flush();
    cluster.push(segment);
    clusterEnd = Math.max(clusterEnd, segment.endMinute);
  }
  flush();
  return result;
}

export function calendarGridSegments(events: CalendarEventDTO[], dates: string[], timeZone: string): { timed: CalendarTimedSegment[]; allDay: CalendarAllDaySegment[] } {
  const visibleDates = new Set(dates);
  const timedByDate = new Map<string, Array<Omit<CalendarTimedSegment, 'lane' | 'laneCount'>>>();
  const allDay: CalendarAllDaySegment[] = [];
  for (const event of events) {
    if (event.start.kind === 'date' && event.end.kind === 'date') {
      for (const date of dates) {
        if (date >= event.start.date && date < event.end.date) allDay.push({ event, date });
      }
      continue;
    }
    if (event.start.kind !== 'dateTime' || event.end.kind !== 'dateTime') continue;
    const start = new Date(event.start.dateTime);
    const end = new Date(event.end.dateTime);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) continue;
    const firstDate = zonedDateKey(start, timeZone);
    const endDate = zonedDateKey(end, timeZone);
    const lastDate = zonedDateKey(new Date(end.getTime() - 1), timeZone);
    for (const date of dates) {
      if (!visibleDates.has(date) || date < firstDate || date > lastDate) continue;
      const segment = {
        event,
        date,
        startMinute: date === firstDate ? zonedMinute(start, timeZone) : 0,
        endMinute: date === lastDate && endDate === lastDate ? zonedMinute(end, timeZone) : 24 * 60,
      };
      const list = timedByDate.get(date) ?? [];
      list.push(segment);
      timedByDate.set(date, list);
    }
  }
  const timed = dates.flatMap((date) => assignOverlapLanes(timedByDate.get(date) ?? []));
  return { timed, allDay };
}

export function calendarDateKey(value: Date, timeZone: string): string {
  return zonedDateKey(value, timeZone);
}

export function calendarDisplayTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

export function safeCalendarSourceColor(value: string | null | undefined): string | null {
  return typeof value === 'string' && /^#(?:[\da-f]{3}|[\da-f]{6})$/iu.test(value) ? value : null;
}
