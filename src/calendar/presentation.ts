import type { CalendarEventFilters, OrganizationCalendarEvent } from "./mock-types";

export function filterCalendarEvents(
  events: OrganizationCalendarEvent[],
  filters: CalendarEventFilters,
) {
  const memberIds = new Set(filters.memberIds);
  const providers = new Set(filters.providers);
  return events.filter((event) =>
    event.organizationId === filters.organizationId &&
    memberIds.has(event.ownerUserId) &&
    providers.has(event.provider)
  );
}

export function calendarPeriodLabel(date: Date, view: "dayGridMonth" | "timeGridWeek" | "timeGridDay") {
  if (view === "dayGridMonth") {
    return new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(date);
  }
  if (view === "timeGridDay") {
    return new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(date);
  }
  return new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(date);
}
