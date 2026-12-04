export type CalendarPeriod = 'week' | '15days' | 'month' | 'custom';
export interface CalendarRange { from: string; to: string; }

export function calendarRangeContainsDate(range: CalendarRange, date: Date): boolean {
  const pad = (part: number) => String(part).padStart(2, '0');
  const localDate = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return localDate >= range.from.slice(0, 10) && localDate < range.to.slice(0, 10);
}

function validLocalDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(year!, month! - 1, day!);
  if (parsed.getFullYear() !== year || parsed.getMonth() !== month! - 1 || parsed.getDate() !== day) return null;
  return parsed;
}

function addDays(value: Date, days: number): Date {
  const result = new Date(value.getFullYear(), value.getMonth(), value.getDate());
  result.setDate(result.getDate() + days);
  return result;
}

function formatRfc3339Local(value: Date): string {
  const pad = (part: number) => String(part).padStart(2, '0');
  const offset = -value.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const absoluteOffset = Math.abs(offset);
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}T${pad(value.getHours())}:${pad(value.getMinutes())}:${pad(value.getSeconds())}${sign}${pad(Math.floor(absoluteOffset / 60))}:${pad(absoluteOffset % 60)}`;
}

export function getCalendarRange(period: CalendarPeriod, reference = new Date(), custom?: { from: string; to: string }): CalendarRange {
  let start: Date;
  let end: Date;
  if (period === 'custom') {
    const customStart = custom ? validLocalDate(custom.from) : null;
    const inclusiveEnd = custom ? validLocalDate(custom.to) : null;
    if (!customStart || !inclusiveEnd || inclusiveEnd < customStart) throw new Error('Informe um intervalo personalizado válido.');
    const days = (Date.UTC(inclusiveEnd.getFullYear(), inclusiveEnd.getMonth(), inclusiveEnd.getDate())
      - Date.UTC(customStart.getFullYear(), customStart.getMonth(), customStart.getDate())) / 86_400_000 + 1;
    if (days > 366) throw new Error('O intervalo personalizado não pode ultrapassar 366 dias.');
    start = customStart;
    end = addDays(inclusiveEnd, 1);
  } else {
    const today = new Date(reference.getFullYear(), reference.getMonth(), reference.getDate());
    if (period === 'week') {
      const daysSinceMonday = (today.getDay() + 6) % 7;
      start = addDays(today, -daysSinceMonday);
      end = addDays(start, 7);
    } else if (period === '15days') {
      start = today;
      end = addDays(today, 15);
    } else {
      start = new Date(today.getFullYear(), today.getMonth(), 1);
      end = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    }
  }
  return { from: formatRfc3339Local(start), to: formatRfc3339Local(end) };
}

function formatLocalDate(value: Date): string {
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
}

export function shiftCalendarPeriod(reference: Date, period: Exclude<CalendarPeriod, 'custom'>, direction: -1 | 1): Date {
  if (period === 'week') return addDays(reference, direction * 7);
  if (period === '15days') return addDays(reference, direction * 15);
  return new Date(reference.getFullYear(), reference.getMonth() + direction, 1);
}

export function shiftCustomCalendarRange(from: string, to: string, direction: -1 | 1): { from: string; to: string } {
  const start = validLocalDate(from);
  const end = validLocalDate(to);
  if (!start || !end || end < start) throw new Error('Informe um intervalo personalizado válido.');
  const days = (Date.UTC(end.getFullYear(), end.getMonth(), end.getDate())
    - Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) / 86_400_000 + 1;
  if (days > 366) throw new Error('O intervalo personalizado não pode ultrapassar 366 dias.');
  return {
    from: formatLocalDate(addDays(start, direction * days)),
    to: formatLocalDate(addDays(end, direction * days)),
  };
}

export function formatCalendarRangeLabel(period: CalendarPeriod, range: CalendarRange): string {
  const start = validLocalDate(range.from.slice(0, 10));
  const endExclusive = validLocalDate(range.to.slice(0, 10));
  if (!start || !endExclusive) return 'Intervalo inválido';
  if (period === 'month') return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(start);
  const end = addDays(endExclusive, -1);
  const month = (value: Date) => new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(value);
  const day = (value: Date) => value.getDate();
  if (start.getTime() === end.getTime()) return `${day(start)} de ${month(start)} de ${start.getFullYear()}`;
  if (start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth()) {
    return `${day(start)}–${day(end)} de ${month(end)} de ${end.getFullYear()}`;
  }
  if (start.getFullYear() === end.getFullYear()) {
    return `${day(start)} de ${month(start)} – ${day(end)} de ${month(end)} de ${end.getFullYear()}`;
  }
  return `${day(start)} de ${month(start)} de ${start.getFullYear()} – ${day(end)} de ${month(end)} de ${end.getFullYear()}`;
}

export function calendarRangeDayCount(from: string, to: string): number {
  const fromDate = validLocalDate(from.slice(0, 10));
  const toDate = validLocalDate(to.slice(0, 10));
  if (!fromDate || !toDate || !/T00:00:00[+-]\d{2}:\d{2}$/u.test(from) || !/T00:00:00[+-]\d{2}:\d{2}$/u.test(to)) return 0;
  return (Date.UTC(toDate.getFullYear(), toDate.getMonth(), toDate.getDate())
    - Date.UTC(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate())) / 86_400_000;
}
