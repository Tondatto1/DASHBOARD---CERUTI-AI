import { useEffect, useMemo, useState } from 'react';
import { Repeat2, X } from 'lucide-react';
import type { CalendarEventDTO } from '../../calendar/types';
import { addCalendarDays, calendarDateKey, calendarGridSegments, calendarMonthDates, calendarWeekDates, safeCalendarSourceColor } from '../../calendar/grid';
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

function isPrivateEvent(event: CalendarEventDTO) {
  return event.title.trim().toLocaleLowerCase('pt-BR') === 'ocupado';
}

function eventSourceColor(event: CalendarEventDTO) {
  return isPrivateEvent(event) ? null : safeCalendarSourceColor(event.sourceColor);
}

function CalendarEventDetails({ event, sourceLabel, onClose }: { event: CalendarEventDTO; sourceLabel?: string | null; onClose: () => void }) {
  const privateEvent = isPrivateEvent(event);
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
      {!privateEvent && <>
        <div><dt className="text-xs font-medium text-slate-500">Provedor</dt><dd className="mt-0.5 text-slate-800">{event.provider === 'google' ? 'Google Calendar' : 'Microsoft Outlook'}</dd></div>
        <div><dt className="text-xs font-medium text-slate-500">Status</dt><dd className="mt-0.5 text-slate-800">{event.status === 'CANCELLED' ? 'Cancelado' : 'Confirmado'}</dd></div>
        {event.recurrence?.isOccurrence && <div><dt className="text-xs font-medium text-slate-500">Recorrência</dt><dd className="mt-0.5 flex items-center gap-1 text-slate-800"><Repeat2 className="h-3.5 w-3.5" aria-hidden="true" />Evento recorrente</dd></div>}
        {(sourceLabel || event.sourceName) && <div><dt className="text-xs font-medium text-slate-500">Calendário de origem</dt><dd className="mt-0.5 flex items-center gap-2 text-slate-800"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-slate-400" style={safeCalendarSourceColor(event.sourceColor) ? { backgroundColor: event.sourceColor! } : undefined} />{sourceLabel || event.sourceName}</dd></div>}
      </>}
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
      {dayEvents.map((event) => <li key={event.id}><button type="button" onClick={() => openEvent(event)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-left hover:bg-slate-50"><span className="block text-sm font-medium text-slate-900">{event.title}</span><span className="mt-0.5 block text-xs text-slate-600">{event.start.kind === 'dateTime' ? new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: event.start.timeZone }).format(new Date(event.start.dateTime)) : 'Dia inteiro'}</span></button></li>)}
      {dayEvents.length === 0 && <li className="py-6 text-center text-sm text-slate-500">Nenhum compromisso neste dia.</li>}
    </ul>
    <button type="button" onClick={() => setSelectedDay(null)} className="mt-4 min-h-10 w-full rounded-lg border border-slate-200 text-sm font-semibold text-slate-700">Fechar</button>
  </DashboardModal>;

  if (period === 'week') {
    const hourHeight = 64;
    const columnsClass = 'grid-cols-[4.25rem_repeat(7,minmax(7rem,1fr))]';
    return <>
      <div className="space-y-2 md:hidden" aria-label={`Agenda semanal, fuso ${timeZone}`}>
        {dates.map((date) => {
          const allDayItems = segments.allDay.filter((item) => item.date === date);
          const timedItems = segments.timed.filter((item) => item.date === date).sort((left, right) => left.startMinute - right.startMinute || left.lane - right.lane);
          const items = [...allDayItems.map((item) => ({ event: item.event, label: 'Dia inteiro', sort: -1 })), ...timedItems.map((item) => ({ event: item.event, label: `${clockLabel(item.startMinute)}–${clockLabel(item.endMinute)}`, sort: item.startMinute }))];
          return <section key={date} className={`rounded-xl border p-3 ${date === today ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200 bg-white'}`}>
            <h3 className={`mb-2 text-sm font-semibold capitalize ${date === today ? 'text-emerald-900' : 'text-slate-800'}`}>{dateLabel(date, { weekday: 'long', day: 'numeric', month: 'long' })}{date === today && <span className="ml-2 rounded-full bg-emerald-700 px-2 py-0.5 text-[10px] font-medium text-white">Hoje</span>}</h3>
            {items.length === 0 ? <p className="py-1 text-xs text-slate-400">Sem compromissos</p> : <ul className="space-y-1.5">{items.map((item, index) => { const color = eventSourceColor(item.event); return <li key={`${date}:${item.event.id}:${index}`}><button type="button" aria-label={`${item.event.title}, ${dateLabel(date, { weekday: 'long', day: 'numeric', month: 'long' })}, ${item.label}`} onClick={() => openEvent(item.event)} className="flex min-h-10 w-full items-center gap-2 rounded-lg border border-slate-200 border-l-[3px] bg-slate-50 px-2.5 py-2 text-left text-sm text-slate-800" style={{ borderLeftColor: color || '#94a3b8', backgroundColor: color ? `color-mix(in srgb, ${color} 10%, white)` : '#f8fafc' }}><span className="w-20 shrink-0 text-xs font-medium tabular-nums text-slate-500">{item.label}</span><span className="min-w-0 flex-1 truncate font-medium">{item.event.title}</span><span role="tooltip" className="sr-only">Ver detalhes do compromisso</span></button></li>; })}</ul>}
          </section>;
        })}
      </div>
      <div role="region" aria-label={`Visualização semanal, fuso ${timeZone}`} className="hidden max-h-[calc(100dvh-17rem)] min-h-[320px] touch-pan-y overflow-auto overscroll-contain rounded-xl border border-slate-200 bg-white md:block">
        <div className="min-w-[875px]">
          <div className={`sticky top-0 z-20 grid ${columnsClass} border-b border-slate-200 bg-white/95 shadow-[0_1px_2px_rgba(15,23,42,0.05)] backdrop-blur-sm`}>
            <div className="sticky left-0 z-30 flex items-center justify-center border-r border-slate-200 bg-slate-50 px-1 py-2 text-center text-[11px] font-medium text-slate-500">Dia inteiro</div>
            {dates.map((date, index) => <div key={date} className={`min-w-0 border-r border-slate-200 px-2 py-2 text-center ${date === today ? 'bg-emerald-50/70' : index > 4 ? 'bg-slate-50/70' : 'bg-white'}`}>
              <div className={`text-[11px] font-semibold uppercase tracking-wide ${date === today ? 'text-emerald-800' : 'text-slate-500'}`}>{dateLabel(date, { weekday: 'short' }).replace('.', '')}</div>
              <div className={`mx-auto mt-1 flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold tabular-nums ${date === today ? 'bg-[#008f39] text-white shadow-sm' : 'text-slate-800'}`}>{dateLabel(date, { day: 'numeric' })}</div>
              <div className="mt-1 max-h-16 space-y-1 overflow-y-auto">
                {segments.allDay.filter((item) => item.date === date).map((item) => { const color = eventSourceColor(item.event); return <button key={`${date}:${item.event.id}`} type="button" aria-label={`Dia inteiro: ${item.event.title}`} aria-describedby={`calendar-tip-${date}-${item.event.id}`} onClick={() => openEvent(item.event)} className="group relative z-[1] block w-full overflow-visible rounded-md border-l-2 border-slate-400 bg-slate-100 px-1.5 py-1 text-left text-[11px] font-medium text-slate-700 hover:bg-slate-200 group-hover:z-30 focus-visible:z-30" style={color ? { borderLeftColor: color, backgroundColor: `color-mix(in srgb, ${color} 12%, white)` } : undefined}><span className="block truncate">{item.event.title}</span><span id={`calendar-tip-${date}-${item.event.id}`} role="tooltip" className="pointer-events-none absolute left-0 top-full z-50 mt-1 hidden min-w-48 max-w-64 rounded-lg border border-slate-200 bg-white p-2 text-xs font-normal leading-4 text-slate-700 shadow-lg group-hover:block group-focus-visible:block">{item.event.title} · Dia inteiro{!isPrivateEvent(item.event) && item.event.sourceName ? ` · ${item.event.sourceName}` : ''}</span></button>; })}
              </div>
            </div>)}
          </div>
          <div className={`relative grid ${columnsClass}`}>
            <div aria-hidden="true" className="select-none">
              {Array.from({ length: 24 }, (_, hour) => <div key={hour} style={{ height: hourHeight }} className="sticky left-0 z-[5] border-r border-b border-slate-200 bg-white pr-2 text-right text-[11px] font-medium leading-[16px] tabular-nums text-slate-500">{String(hour).padStart(2, '0')}:00</div>)}
            </div>
            {dates.map((date, index) => <div key={date} className={`relative border-r border-slate-200 ${date === today ? 'bg-emerald-50/25' : index > 4 ? 'bg-slate-50/50' : 'bg-white'}`} style={{ height: hourHeight * 24, backgroundImage: 'linear-gradient(to bottom, transparent calc(100% - 1px), #e2e8f0 calc(100% - 1px))', backgroundSize: `100% ${hourHeight}px` }}>
              {date === today && <div aria-label={`Agora, ${clockLabel(todayMinute)}`} className="pointer-events-none absolute z-10 flex items-center border-t-2 border-rose-500" style={{ top: todayMinute * hourHeight / 60, left: 0, right: 0 }}><span className="-ml-1.5 -mt-1.5 h-3 w-3 rounded-full bg-rose-500" /></div>}
              {segments.timed.filter((item) => item.date === date).map((item) => {
                const height = (item.endMinute - item.startMinute) * hourHeight / 60;
                const compact = height < 46;
                const color = eventSourceColor(item.event);
                return <button key={`${date}:${item.event.id}`} type="button" aria-label={`${item.event.title}, ${dateLabel(date, { weekday: 'long', day: 'numeric', month: 'long' })}, ${clockLabel(item.startMinute)}–${clockLabel(item.endMinute)}`} aria-describedby={`calendar-tip-${date}-${item.event.id}`} onClick={() => openEvent(item.event)} className={`group absolute z-[1] overflow-visible rounded-md border border-slate-200 border-l-[3px] text-left text-slate-800 transition-colors hover:brightness-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 hover:z-30 focus-visible:z-30 ${compact ? 'flex items-center px-1 py-0 text-[10px] leading-3' : 'px-1.5 py-1 text-[11px] leading-4 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'}`} style={{ top: item.startMinute * hourHeight / 60, height, left: `calc(${item.lane * 100 / item.laneCount}% + 2px)`, width: `calc(${100 / item.laneCount}% - 4px)`, borderLeftColor: color || '#94a3b8', backgroundColor: color ? `color-mix(in srgb, ${color} 12%, white)` : '#f1f5f9' }}>
                  {compact ? <span className="block w-full truncate font-semibold">{item.event.title}<span className="ml-1 font-normal tabular-nums text-slate-600">{clockLabel(item.startMinute)}–{clockLabel(item.endMinute)}</span></span> : <><span className="block truncate font-semibold">{item.event.title}</span><span className="block truncate tabular-nums text-slate-600">{clockLabel(item.startMinute)}–{clockLabel(item.endMinute)}</span></>}
                  <span id={`calendar-tip-${date}-${item.event.id}`} role="tooltip" className="pointer-events-none absolute left-0 top-full z-50 mt-1 hidden min-w-48 max-w-64 rounded-lg border border-slate-200 bg-white p-2 text-xs font-normal leading-4 text-slate-700 shadow-lg group-hover:block group-focus-visible:block">{item.event.title} · {dateLabel(date, { weekday: 'long', day: 'numeric', month: 'long' })} · {clockLabel(item.startMinute)}–{clockLabel(item.endMinute)}{!isPrivateEvent(item.event) && item.event.sourceName ? ` · ${item.event.sourceName}` : ''}</span>
                </button>;
              })}
            </div>)}
          </div>
        </div>
      </div>
      <p className="mt-2 text-right text-[11px] text-slate-500">Horários em {timeZone}.</p>
      {selectedEvent && <CalendarEventDetails event={selectedEvent} onClose={() => setSelectedEvent(null)} />}
      {renderDayDetails()}
    </>;
  }

  const month = from.slice(0, 7);
  const weekdayNames = Array.from({ length: 7 }, (_, index) => dateLabel(addCalendarDays('2026-01-05', index), { weekday: 'short' }).replace('.', ''));
  return <>
    <div role="region" aria-label="Visualização mensal" className="max-h-[calc(100dvh-17rem)] min-h-[320px] touch-pan-y overflow-auto overscroll-contain rounded-xl border border-slate-200 bg-white">
      <div className="p-2 md:hidden">
        <div className="mb-1 grid grid-cols-7 text-center">{weekdayNames.map((day) => <span key={day} className="py-2 text-[10px] font-semibold uppercase text-slate-500">{day.slice(0, 1)}</span>)}</div>
        <div className="grid grid-cols-7 gap-1">
          {dates.map((date) => {
            const inMonth = date.startsWith(month);
            const dayEvents = events.filter((event) => event.start.kind === 'date' && event.end.kind === 'date'
              ? date >= event.start.date && date < event.end.date
              : segments.timed.some((item) => item.date === date && item.event.id === event.id));
            return <button key={date} type="button" onClick={() => setSelectedDay(date)} aria-label={`${dateLabel(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, ${dayEvents.length} compromissos`} className={`flex min-h-12 flex-col items-center justify-center rounded-lg border text-xs ${date === today ? 'border-emerald-300 bg-emerald-50 font-semibold text-emerald-900' : inMonth ? 'border-slate-100 bg-white text-slate-700' : 'border-transparent bg-slate-50 text-slate-300'}`}>
              <span>{dateLabel(date, { day: 'numeric' })}</span><span className="mt-0.5 flex h-1.5 items-center gap-0.5">{dayEvents.slice(0, 3).map((event) => <i key={event.id} aria-hidden="true" className="h-1 w-1 rounded-full" style={{ backgroundColor: eventSourceColor(event) || '#94a3b8' }} />)}{dayEvents.length > 3 && <b className="text-[8px] leading-none">+{dayEvents.length - 3}</b>}</span>
            </button>;
          })}
        </div>
        <p className="mt-3 text-center text-xs text-slate-500">Toque em um dia para ver os compromissos.</p>
      </div>
      <div className="hidden min-w-0 md:block">
        <div className="sticky top-0 z-20 grid grid-cols-7 border-b border-slate-200 bg-slate-50/95 backdrop-blur-sm">{weekdayNames.map((day) => <div key={day} className="border-r border-slate-200 py-2 text-center text-[11px] font-semibold uppercase text-slate-500">{day}</div>)}</div>
        <div className="grid grid-cols-7">
          {dates.map((date) => {
            const inMonth = date.startsWith(month);
            const dayEvents = events.filter((event) => event.start.kind === 'date' && event.end.kind === 'date'
              ? date >= event.start.date && date < event.end.date
              : segments.timed.some((item) => item.date === date && item.event.id === event.id));
            const visible = dayEvents.slice(0, 3);
            const excess = Math.max(0, dayEvents.length - visible.length);
            return <div key={date} className={`min-h-32 border-b border-r border-slate-200 p-2 sm:min-h-36 sm:p-2.5 ${inMonth ? 'bg-white' : 'bg-slate-50/70'} ${date === today ? 'ring-1 ring-inset ring-emerald-500 bg-emerald-50/30' : ''}`}>
              <button type="button" onClick={() => setSelectedDay(date)} aria-label={`Ver compromissos de ${dateLabel(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`} className={`mb-2 flex h-7 min-w-7 items-center justify-center rounded-full px-1 text-xs font-semibold tabular-nums ${date === today ? 'bg-[#008f39] text-white shadow-sm' : inMonth ? 'text-slate-800 hover:bg-slate-100' : 'text-slate-400 hover:bg-slate-200'}`}>{dateLabel(date, { day: 'numeric' })}</button>
              <div className="space-y-1.5">
                {visible.map((event) => { const color = eventSourceColor(event); return <button key={event.id} type="button" aria-label={`${event.title}${event.start.kind === 'dateTime' ? ` às ${new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone }).format(new Date(event.start.dateTime))}` : ', dia inteiro'}`} onClick={() => openEvent(event)} className={`group relative block w-full truncate rounded-md border border-slate-200 border-l-[3px] px-1.5 py-1.5 text-left text-[10px] font-medium leading-[14px] text-slate-700 ${event.status === 'CANCELLED' ? 'bg-slate-50 text-slate-500 line-through' : 'hover:brightness-[0.98]'}`} style={{ borderLeftColor: color || '#94a3b8', backgroundColor: event.status === 'CANCELLED' ? undefined : color ? `color-mix(in srgb, ${color} 12%, white)` : '#f1f5f9' }}>{event.start.kind === 'date' ? <span className="mr-1 text-[9px] font-semibold uppercase text-slate-500">Dia inteiro</span> : <span className="mr-1 tabular-nums text-slate-500">{new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone }).format(new Date(event.start.dateTime))}</span>}{event.title}<span role="tooltip" className="sr-only">Abrir detalhes do compromisso</span></button>; })}
                {excess > 0 && <button type="button" onClick={() => setSelectedDay(date)} className="w-full truncate rounded px-1.5 py-1 text-left text-[10px] font-semibold text-emerald-800 hover:bg-emerald-50">+{excess} compromisso{excess === 1 ? '' : 's'}</button>}
              </div>
            </div>;
          })}
        </div>
      </div>
    </div>
    <p className="mt-2 text-right text-[11px] text-slate-500">Horários em {timeZone}.</p>
    {selectedEvent && <CalendarEventDetails event={selectedEvent} onClose={() => setSelectedEvent(null)} />}
    {renderDayDetails()}
  </>;
}
