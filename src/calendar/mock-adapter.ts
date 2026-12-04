import type { CalendarDataAdapter, CalendarScope, CalendarSnapshot, OrganizationCalendarEvent } from "./mock-types";

function localDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function at(day: Date, hour: number, minute = 0) {
  const date = new Date(day);
  const totalMinutes = Math.round(hour * 60) + minute;
  date.setHours(Math.floor(totalMinutes / 60), totalMinutes % 60, 0, 0);
  return date.toISOString();
}

function addDays(day: Date, amount: number) {
  const date = new Date(day);
  date.setDate(date.getDate() + amount);
  return date;
}

export async function createMockCalendarSnapshot(scope: CalendarScope): Promise<CalendarSnapshot> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const members = [
    { id: "member-ana", name: "Ana Costa", color: "#00a83e" },
    { id: "member-bruno", name: "Bruno Lima", color: "#2878d0" },
    { id: scope.userId, name: "Você", color: "#8b5cf6" },
  ];
  const connections = [
    {
      id: "connection-self", organizationId: scope.organizationId, ownerUserId: scope.userId,
      ownerName: "Você", provider: "google" as const, accountEmail: "", status: "disconnected" as const,
      lastSyncedAt: null,
    },
    {
      id: "connection-ana", organizationId: scope.organizationId, ownerUserId: "member-ana",
      ownerName: "Ana Costa", provider: "google" as const, accountEmail: "ana.costa@example.com",
      status: "connected" as const, lastSyncedAt: at(today, 8, 45),
    },
    {
      id: "connection-bruno", organizationId: scope.organizationId, ownerUserId: "member-bruno",
      ownerName: "Bruno Lima", provider: "microsoft" as const, accountEmail: "bruno.lima@example.com",
      status: "sync_error" as const, lastSyncedAt: at(today, 7, 20),
      errorMessage: "Não foi possível concluir a última sincronização.",
    },
  ];
  const event = (
    id: string, ownerUserId: string, ownerName: string, ownerColor: string, provider: "google" | "microsoft",
    title: string, day: Date, startHour: number, endHour: number, options: Partial<OrganizationCalendarEvent> = {},
  ): OrganizationCalendarEvent => ({
    id, organizationId: scope.organizationId, calendarId: `calendar-${ownerUserId}`, ownerUserId, ownerName,
    ownerColor, provider, title, start: at(day, startHour), end: at(day, endHour), allDay: false, ...options,
  });

  const ana = members[0]!;
  const bruno = members[1]!;
  const events = [
    event("ana-overlap-1", ana.id, ana.name, ana.color, "google", "Revisão de oportunidades", today, 10, 11),
    event("ana-overlap-2", ana.id, ana.name, ana.color, "google", "Alinhamento de equipe", today, 10, 11),
    event("ana-recurring-today", ana.id, ana.name, ana.color, "google", "Check-in semanal", today, 14, 14.75, { recurring: true, timeZone: "America/Sao_Paulo" }),
    event("ana-recurring-next", ana.id, ana.name, ana.color, "google", "Check-in semanal", addDays(today, 7), 14, 14.75, { recurring: true, timeZone: "America/Sao_Paulo" }),
    event("ana-all-day", ana.id, ana.name, ana.color, "google", "Fechamento mensal", addDays(today, 1), 0, 0, { allDay: true, start: localDateKey(addDays(today, 1)), end: localDateKey(addDays(today, 2)) }),
    event("bruno-microsoft", bruno.id, bruno.name, bruno.color, "microsoft", "Planejamento de safra", today, 10, 11),
    event("bruno-next-day", bruno.id, bruno.name, bruno.color, "microsoft", "Reunião com cliente", addDays(today, 2), 9, 10),
  ];

  return {
    organizationId: scope.organizationId,
    currentUserId: scope.userId,
    members,
    connections,
    events,
  };
}

export const mockCalendarAdapter: CalendarDataAdapter = {
  load: createMockCalendarSnapshot,
};


