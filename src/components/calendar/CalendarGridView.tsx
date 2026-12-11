import { useEffect, useMemo, useState } from 'react';
import { Repeat2, X } from 'lucide-react';
import type { CalendarEventDTO } from '../../calendar/types';
import { addCalendarDays, calendarDateKey, calendarGridSegments, calendarMonthDates, calendarWeekDates } from '../../calendar/grid';
import { DashboardModal } from '../DashboardModal';

function dateLabel(date: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat('pt-BR', { ...options, timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
}

function clockLabel(minute: number) {
  const normalized = Math.max(0, Math.min(24 * 60, minute));
  const hour = Math.floor(normalized / 60);
  const min = Math.floor(normalized % 60);
  return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

function eventSortKey(event: CalendarEventDTO) {
  return event.start.kind === 'date' ? Date.parse(`${event.start.date}T00:00:00Z`) : Date.parse(event.start.dateTime);
}

function CalendarEventDetails({ event, sourceLabel, onClose }: { event: CalendarEventDTO; sourceLabel?: string | null; onClose: () => void }) {
  const timeZone = event.start.kind === 'dateTime' ? event.start.timeZone : undefined;
  const fullDate = event.start.kind === 'date'
    ? `${dateLabel(event.start.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}${event.end.kind === 'date' && addCalendarDays(event.start.date, 1) !== event.end.date ? ` – ${dateLabel(addCalendarDays(event.end.date, -1), { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}`
    : (() => {
      const formatter = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone });
      const startDate = formatter.format(new Date(event.start.dateTime));
      const endDate = formatter.format(new Date(event.end.kind === 'dateTime' ? event.end.dateTime : event.start.dateTime));
      return startDate === endDate ? startDate : `${startDate} – ${endDate}`;
    })();
  const times = event.start.kind === 'dateTime' && event.end.kind === 'dateTime'
    ? `${new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone }).format(new Date(event.start.dateTime))} – ${new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone }).format(new Date(event.end.dateTime))}${timeZone ? ` (${timeZone})` : ''}`
    : 'Dia inteiro';
  return <DashboardModal titleId="calendar-event-details-title" onClose={onClose}>
    <div className="flex items-start justify-between gap-3">
      <h2 id="calendar-event-details-title" className="text-lg font-bold text-slate-950">{event.title}</h2>
      <button type="button" aria-label="Fechar detalhes" onClick={onClose} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>
    </div>
    <dl className="mt-5 space-y-3 text-sm">
      <div><dt className="text-xs font-medium text-slate-500">Data</dt><dd className="mt-0.5 text-slate-800">{fullDate}</dd></div>
      <div><dt className="text-xs font-medium text-slate-500">Horário</dt><dd className="mt-0.5 text-slate-800">{times}</dd></div>
      <div><dt className="text-xs font-medium text-slate-500">Provedor</dt><dd className="mt-0.5 text-slate-800">{event.provider === 'google' ? 'Google Calendar' : 'Microsoft Outlook'}</dd></div>
      <div><dt className="text-xs font-medium text-slate-500">Status</dt><dd className="mt-0.5 text-slate-800">{event.status === 'CANCELLED' ? 'Cancelado' : 'Confirmado'}</dd></div>
      {event.recurrence?.isOccurrence && <div><dt className="text-xs font-medium text-slate-500">Recorrência</dt><dd className="mt-0.5 flex items-center gap-1 text-slate-800"><Repeat2 className="h-3.5 w-3.5" aria-hidden="true" />Evento recorrente</dd></div>}
      {sourceLabel && <div><dt className="text-xs font-medium text-slate-500">Calendário de origem</dt><dd className="mt-0.5 text-slate-800">{sourceLabel}</dd></div>}
    </dl>
    <button type="button" onClick={onClose} className="mt-6 min-h-10 w-full rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">Fechar</button>
  </DashboardModal>;
}

export function CalendarGridView({ events, period, from }: {
  events: CalendarEventDTO[];
  period: 'week' | 'month';
  from: string;
}) {
  const timeZone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', []);
  const dates = useMemo(() => period === 'week' ? calendarWeekDates(from) : calendarMonthDates(from), [from, period]);
  const segments = useMemo(() => calendarGridSegments(events, dates, timeZone), [dates, events, timeZone]);
  const [now, setNow] = useState(() => new Date());
  const [selectedEvent, setSelectedEvent] = useState<CalendarEventDTO | null>(null);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const today = calendarDateKey(now, timeZone);
  const todayMinute = (() => {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
    return Number(parts.find((part) => part.type === 'hour')?.value ?? 0) * 60 + Number(parts.find((part) => part.type === 'minute')?.value ?? 0);
  })();
  const dayEvents = selectedDay ? events.filter((event) => segments.timed.some((item) => item.date === selectedDay && item.event.id === event.id)
    || segments.allDay.some((item) => item.date === selectedDay && item.event.id === event.id)).sort((left, right) => eventSortKey(left) - eventSortKey(right)) : [];

  const openEvent = (event: CalendarEventDTO) => {
    setSelectedEvent(event);
    setSelectedDay(null);
  };
  const renderDayDetails = () => selectedDay && <DashboardModal titleId="calendar-day-details-title" onClose={() => setSelectedDay(null)}>
    <h2 id="calendar-day-details-title" className="text-lg font-bold text-slate-950">{dateLabel(selectedDay, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h2>
    <p className="mt-1 text-sm text-slate-500">{dayEvents.length} compromisso{dayEvents.length === 1 ? '' : 's'}</p>
    <ul className="mt-4 max-h-[55vh] space-y-2 overflow-y-auto">
      {dayEvents.map((event) => <li key={event.id}><button type="button" onClick={() => openEvent(event)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-left hover:bg-slate-50"><span className="block text-sm font-medium text-slate-900">{event.title}</span><span className="mt-0.5 block text-xs text-slate-600">{event.start.kind === 'dateTime' ? new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: event.start.timeZone }).format(new Date(event.start.dateTime)) : 'Dia inteiro'} · {event.provider === 'google' ? 'Google Calendar' : 'Microsoft Outlook'} · {event.status === 'CANCELLED' ? 'Cancelado' : 'Confirmado'}</span></button></li>)}
      {dayEvents.length === 0 && <li className="py-6 text-center text-sm text-slate-500">Nenhum compromisso neste dia.</li>}
    </ul>
    <button type="button" onClick={() => setSelectedDay(null)} className="mt-4 min-h-10 w-full rounded-lg border border-slate-200 text-sm font-semibold text-slate-700">Fechar</button>
  </DashboardModal>;

  if (period === 'week') {
    const hourHeight = 56;
    const columnsClass = 'grid-cols-[3.5rem_repeat(7,minmax(7rem,1fr))]';
    return <>
      <div role="region" aria-label={`Visualização semanal, fuso ${timeZone}`} className="max-h-[70vh] min-h-[320px] touch-pan-y overflow-auto overscroll-contain rounded-xl border border-slate-200 bg-white">
        <div className="min-w-[875px]">
          <div className={`sticky top-0 z-20 grid ${columnsClass} border-b border-slate-200 bg-slate-50/95 backdrop-blur-sm`}>
            <div className="border-r border-slate-200 p-2 text-center text-[10px] text-slate-400">Dia inteiro</div>
            {dates.map((date) => <div key={date} className={`min-w-0 border-r border-slate-200 px-2 py-2 text-center ${date === today ? 'bg-emerald-50/70' : ''}`}>
              <div className="text-[10px] font-semibold uppercase text-slate-500">{dateLabel(date, { weekday: 'short' }).replace('.', '')}</div>
              <div className={`mx-auto mt-0.5 flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold tabular-nums ${date === today ? 'bg-[#00a83e] text-white' : 'text-slate-800'}`}>{dateLabel(date, { day: 'numeric' })}</div>
              <div className="mt-1 max-h-16 space-y-1 overflow-y-auto">
                {segments.allDay.filter((item) => item.date === date).map((item) => <button key={`${date}:${item.event.id}`} type="button" title={item.event.title} onClick={() => openEvent(item.event)} className="block w-full truncate rounded bg-slate-100 px-1.5 py-1 text-left text-[11px] font-medium text-slate-700 hover:bg-slate-200">{item.event.title}</button>)}
              </div>
            </div>)}
          </div>
          <div className={`relative grid ${columnsClass}`}>
            <div aria-hidden="true" className="select-none">
              {Array.from({ length: 24 }, (_, hour) => <div key={hour} style={{ height: hourHeight }} className="border-r border-b border-slate-100 pr-1 text-right text-[10px] leading-3 text-slate-500">{String(hour).padStart(2, '0')}:00</div>)}
            </div>
            {dates.map((date) => <div key={date} className={`relative border-r border-slate-100 ${date === today ? 'bg-emerald-50/20' : ''}`} style={{ height: hourHeight * 24, backgroundImage: 'linear-gradient(to bottom, transparent calc(100% - 1px), #e2e8f0 calc(100% - 1px))', backgroundSize: `100% ${hourHeight}px` }}>
              {date === today && <div aria-label={`Agora, ${clockLabel(todayMinute)}`} className="pointer-events-none absolute z-10 flex items-center border-t-2 border-rose-500" style={{ top: todayMinute * hourHeight / 60, left: 0, right: 0 }}><span className="-ml-1.5 -mt-1.5 h-3 w-3 rounded-full bg-rose-500" /></div>}
              {segments.timed.filter((item) => item.date === date).map((item) => {
                const height = Math.max(18, (item.endMinute - item.startMinute) * hourHeight / 60);
                return <button key={`${date}:${item.event.id}`} type="button" title={`${item.event.title} · ${clockLabel(item.startMinute)}–${clockLabel(item.endMinute)}`} aria-label={`${item.event.title}, ${dateLabel(date, { weekday: 'long', day: 'numeric', month: 'long' })}, ${clockLabel(item.startMinute)}–${clockLabel(item.endMinute)}`} onClick={() => openEvent(item.event)} className="absolute z-[1] overflow-hidden rounded border border-slate-300 bg-slate-100/95 px-1.5 py-1 text-left text-[11px] leading-4 text-slate-800 shadow-sm hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600" style={{ top: item.startMinute * hourHeight / 60, height, left: `calc(${item.lane * 100 / item.laneCount}% + 2px)`, width: `calc(${100 / item.laneCount}% - 4px)` }}>
                  <span className="block truncate font-semibold">{item.event.title}</span><span className="block truncate tabular-nums">{clockLabel(item.startMinute)}–{clockLabel(item.endMinute)} · {item.event.provider === 'google' ? 'Google' : 'Outlook'}</span>
                </button>;
              })}
            </div>)}
          </div>
        </div>
      </div>
      <p className="mt-2 text-right text-[11px] text-slate-500">Horários em {timeZone}. Deslize horizontalmente no celular.</p>
      {selectedEvent && <CalendarEventDetails event={selectedEvent} onClose={() => setSelectedEvent(null)} />}
      {renderDayDetails()}
    </>;
  }

  const month = from.slice(0, 7);
  const weekdayNames = Array.from({ length: 7 }, (_, index) => dateLabel(addCalendarDays('2026-01-05', index), { weekday: 'short' }).replace('.', ''));
  return <>
    <div role="region" aria-label="Visualização mensal" className="max-h-[70vh] min-h-[320px] touch-pan-y overflow-auto overscroll-contain rounded-xl border border-slate-200 bg-white">
      <div className="min-w-[640px]">
        <div className="sticky top-0 z-20 grid grid-cols-7 border-b border-slate-200 bg-slate-50/95 backdrop-blur-sm">{weekdayNames.map((day) => <div key={day} className="border-r border-slate-200 py-2 text-center text-[11px] font-semibold uppercase text-slate-500">{day}</div>)}</div>
        <div className="grid grid-cols-7">
          {dates.map((date) => {
            const inMonth = date.startsWith(month);
            const dayEvents = events.filter((event) => event.start.kind === 'date' && event.end.kind === 'date'
              ? date >= event.start.date && date < event.end.date
              : segments.timed.some((item) => item.date === date && item.event.id === event.id));
            const visible = dayEvents.slice(0, 3);
            const excess = Math.max(0, dayEvents.length - visible.length);
            return <div key={date} className={`min-h-28 border-b border-r border-slate-200 p-1.5 sm:min-h-32 sm:p-2 ${inMonth ? 'bg-white' : 'bg-slate-50/80'} ${date === today ? 'ring-1 ring-inset ring-emerald-500' : ''}`}>
              <button type="button" onClick={() => setSelectedDay(date)} aria-label={`Ver compromissos de ${dateLabel(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`} className={`mb-1 flex h-7 min-w-7 items-center justify-center rounded-full px-1 text-xs font-semibold tabular-nums ${date === today ? 'bg-[#00a83e] text-white' : inMonth ? 'text-slate-800 hover:bg-slate-100' : 'text-slate-400 hover:bg-slate-200'}`}>{dateLabel(date, { day: 'numeric' })}</button>
              <div className="space-y-1">
                {visible.map((event) => <button key={event.id} type="button" title={event.title} onClick={() => openEvent(event)} className={`block w-full truncate rounded px-1.5 py-1 text-left text-[10px] font-medium leading-3 text-slate-700 ${event.status === 'CANCELLED' ? 'bg-slate-50 text-slate-500 line-through' : 'bg-slate-100 hover:bg-slate-200'}`}>{event.start.kind === 'dateTime' && <span className="mr-1 tabular-nums">{new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone }).format(new Date(event.start.dateTime))}</span>}<span className="mr-1 text-slate-500">{event.provider === 'google' ? 'Google' : 'Outlook'}</span>{event.title}</button>)}
                {excess > 0 && <button type="button" onClick={() => setSelectedDay(date)} className="w-full truncate px-1 text-left text-[10px] font-semibold text-slate-600 hover:text-emerald-800">+{excess} compromisso{excess === 1 ? '' : 's'}</button>}
              </div>
            </div>;
          })}
        </div>
      </div>
    </div>
    <p className="mt-2 text-right text-[11px] text-slate-500">Horários em {timeZone}. Deslize horizontalmente no celular.</p>
    {selectedEvent && <CalendarEventDetails event={selectedEvent} onClose={() => setSelectedEvent(null)} />}
    {renderDayDetails()}
  </>;
}
