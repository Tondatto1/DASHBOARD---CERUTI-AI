export type CalendarProvider = "google" | "microsoft";
export type CalendarApiConnectionStatus = "CONNECTED" | "REAUTH_REQUIRED";
export type CalendarSyncStatus = "IDLE" | "QUEUED" | "SYNCING" | "SUCCEEDED" | "FAILED" | "REAUTH_REQUIRED";
export type CalendarSyncReason = "JOB_ALREADY_RUNNING" | "LOCAL_COOLDOWN" | "PROVIDER_RATE_LIMIT" | "SYNC_RECENTLY_COMPLETED";

export interface CalendarSyncStatusDTO {
  jobId?: string | null;
  status: CalendarSyncStatus;
  lastSuccessfulSyncAt: string | null;
  lastErrorCode: string | null;
  queuedAt: string | null;
}

export type CalendarSyncTrackingPhase = CalendarSyncStatus | "REQUESTED" | "REQUESTING" | "REFRESHING" | "TIMED_OUT" | "ERROR";
export type CalendarEventStatus = "CONFIRMED" | "CANCELLED";

export interface CalendarConnectionDTO {
  membershipId: string;
  memberName: string;
  provider: CalendarProvider;
  status: CalendarApiConnectionStatus;
  accountEmail: string | null;
  connectedAt: string;
  lastSuccessfulSyncAt: string | null;
  syncStatus: CalendarSyncStatus;
  lastErrorCode: string | null;
}

export type CalendarEventDateDTO =
  | { kind: "dateTime"; dateTime: string; timeZone: string }
  | { kind: "date"; date: string; timeZone: null };

export interface CalendarEventDTO {
  id: string;
  ownerMembershipId: string;
  ownerName: string;
  provider: CalendarProvider;
  status: CalendarEventStatus;
  title: string;
  start: CalendarEventDateDTO;
  end: CalendarEventDateDTO;
  recurrence: { isOccurrence: boolean; seriesId: string; originalStart: string } | null;
  updatedAt: string | null;
  sourceId?: string | null;
  sourceName?: string | null;
  sourceColor?: string | null;
}

export interface CalendarCursorPage<T> {
  items: T[];
  nextCursor: string | null;
}

export interface GoogleCalendarSourceDTO {
  calendarId: string;
  displayName: string;
  timeZone: string | null;
  accessRole: string;
  canRead: boolean;
  canWrite: boolean;
  selected: boolean;
  defaultForWrites: boolean;
}
