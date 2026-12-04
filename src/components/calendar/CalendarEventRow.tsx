import { CalendarDays, Repeat2 } from 'lucide-react';
import { formatCalendarEventTimeRange, type CalendarEventDTO } from '../../calendar/api';
import { formatCalendarEventGroupDateParts, formatCalendarEventGroupHeading } from '../../calendar/events-presentation';

export function CalendarEventRow({ event, date }: { event: CalendarEventDTO; date: string }) {
  const timeRange = formatCalendarEventTimeRange(event);
  const dateParts = formatCalendarEventGroupDateParts(date);
  return (
    <li className={`calendar-event-row grid min-w-0 grid-cols-[3.5rem_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-lg border border-slate-200 border-l-[3px] bg-white px-3 py-2.5 sm:grid-cols-[3.5rem_minmax(0,1fr)_auto] sm:items-center sm:gap-x-4 xl:px-4 ${event.status === 'CANCELLED' ? 'border-l-slate-300' : 'border-l-[#00a83e]'}`}>
      <div role="img" aria-label={formatCalendarEventGroupHeading(date)} className="row-span-2 flex min-h-14 flex-col items-center justify-center rounded-md bg-slate-800 px-1 py-1 text-white sm:row-span-1">
        <span aria-hidden="true" className="text-[10px] font-semibold tracking-wide">{dateParts.weekday}</span>
        <span aria-hidden="true" className="text-[22px] font-semibold leading-6 tabular-nums">{dateParts.day}</span>
        <span aria-hidden="true" className="text-[10px] font-medium tracking-wide text-slate-200">{dateParts.month}</span>
      </div>
      <div className="min-w-0 space-y-1 xl:grid xl:grid-cols-[7.5rem_minmax(0,1fr)] xl:items-center xl:gap-3 xl:space-y-0">
        <span className={`inline-flex min-h-7 w-fit items-center gap-1 rounded-md px-2 text-[13px] font-medium tabular-nums ${timeRange ? 'bg-emerald-50 text-emerald-900' : 'bg-slate-100 text-slate-700'}`}>
          {timeRange ?? <><CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />Dia inteiro</>}
        </span>
        <div className="min-w-0">
          <p className={`break-words text-[15px] font-medium leading-5 ${event.status === 'CANCELLED' ? 'text-slate-500 line-through' : 'text-slate-800'}`}>{event.title}</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
            <span>{event.provider === 'google' ? 'Google Calendar' : 'Microsoft Outlook'}</span>
            {event.recurrence?.isOccurrence && <span className="inline-flex items-center gap-1"><Repeat2 className="h-3 w-3" aria-hidden="true" />Recorrente</span>}
          </div>
        </div>
      </div>
      <span className="col-start-2 text-xs font-medium text-slate-600 sm:col-start-3 sm:row-start-1 sm:justify-self-end">{event.status === 'CANCELLED' ? 'Cancelado' : 'Confirmado'}</span>
    </li>
  );
}
