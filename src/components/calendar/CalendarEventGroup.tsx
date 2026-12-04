import { CalendarEventRow } from './CalendarEventRow';
import type { CalendarEventDTO } from '../../calendar/types';
import { formatCalendarEventGroupHeading } from '../../calendar/events-presentation';

export function CalendarEventGroup({ date, events }: { date: string; events: CalendarEventDTO[] }) {
  return (
    <section className="calendar-event-group min-w-0" aria-labelledby={`calendar-date-${date}`}>
      <h3 id={`calendar-date-${date}`} className="sr-only">{formatCalendarEventGroupHeading(date)}</h3>
      <ul className="space-y-2">
        {events.map((event) => <CalendarEventRow key={event.id} event={event} date={date} />)}
      </ul>
    </section>
  );
}
