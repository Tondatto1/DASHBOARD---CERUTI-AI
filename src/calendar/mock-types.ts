import type { CalendarProvider } from './types';

/** Types used exclusively by the retained development mock fixtures and their tests. */
export type MockCalendarConnectionStatus = 'connected' | 'disconnected' | 'sync_error' | 'reconnect_required';

export interface CalendarScope {
  organizationId: string;
  userId: string;
}
export interface CalendarMember {
  id: string;
  name: string;
  color: string;
}
export interface CalendarConnection {
  id: string;
  organizationId: string;
  ownerUserId: string;
  ownerName: string;
  provider: CalendarProvider;
  accountEmail: string;
  status: MockCalendarConnectionStatus;
  lastSyncedAt: string | null;
  errorMessage?: string;
}
export interface OrganizationCalendarEvent {
  id: string;
  organizationId: string;
  calendarId: string;
  ownerUserId: string;
  ownerName: string;
  ownerColor: string;
  provider: CalendarProvider;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  timeZone?: string;
  recurring?: boolean;
  originalEventUrl?: string;
}
export interface CalendarSnapshot {
  organizationId: string;
  currentUserId: string;
  members: CalendarMember[];
  connections: CalendarConnection[];
  events: OrganizationCalendarEvent[];
}
export interface CalendarDataAdapter {
  load(scope: CalendarScope): Promise<CalendarSnapshot>;
}
export interface CalendarEventFilters {
  organizationId: string;
  memberIds: string[];
  providers: CalendarProvider[];
}
