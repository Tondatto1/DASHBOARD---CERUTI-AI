import type { CalendarDataAdapter, CalendarScope, CalendarSnapshot } from "./mock-types";

export function createCalendarApiAdapter(
  loadCalendar: (scope: CalendarScope) => Promise<CalendarSnapshot>,
): CalendarDataAdapter {
  return {
    async load(scope) {
      const snapshot = await loadCalendar(scope);
      if (snapshot.organizationId !== scope.organizationId || snapshot.currentUserId !== scope.userId) {
        throw new Error("O calendário retornou dados fora do escopo da sessão atual.");
      }
      if (
        snapshot.events.some((event) => event.organizationId !== scope.organizationId) ||
        snapshot.connections.some((connection) => connection.organizationId !== scope.organizationId)
      ) {
        throw new Error("O calendário retornou dados de outra organização.");
      }
      return snapshot;
    },
  };
}
