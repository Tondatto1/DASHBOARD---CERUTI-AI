# Calendar Sync Reasons and Toast UX Implementation Plan

**Goal:** Keep Calendar synchronization feedback in a floating toast, simplify collaborator cards, and expose distinct server decisions without breaking existing Google Calendar clients.

**Architecture:** The Calendar repository already serializes requests on the connection row and has a unique active-job index. Extend its outcomes to identify reused active jobs, recent success, local cooldown, and provider rate limit; expose that reason through the existing route envelope and use job-scoped polling. The frontend retains compatibility with its current `{ jobId, status: "QUEUED" }` response.

**Tech Stack:** React, TypeScript, Vite, existing Dashboard toast and Calendar polling.

**Spec:** User request from 2026-10-21.

## Global Constraints

- Preserve successful sync behavior and existing Google Calendar endpoint compatibility.
- Keep the provider identifier extensible for Microsoft Outlook.
- Show sync progress and outcomes in a bottom-right toast; keep cards compact.
- Use short local cooldowns (20 seconds); honor longer Retry-After only for a provider rate limit.
- No deploy or push; keep edits scoped to the Dashboard and Calendar API checkouts.

## Files and Responsibilities

- `src/calendar/types.ts`: sync reason vocabulary and accepted response shape.
- `src/calendar/api.ts`: validate optional decision metadata and classify known error codes safely.
- `src/components/CalendarView.tsx`: toast lifecycle, short local cooldown, polling, and success refresh.
- `src/components/calendar/CalendarMemberRow.tsx`: stable connection and last-success status plus one quiet updating indicator.
- `src/components/calendar/CalendarConnectionActions.tsx`: remove inline countdown and sync explanations.
- `src/components/DashboardToast.tsx`: informational and provider-limit toast presentation.
- `Ceruti_API-dashboard-mvp/src/modules/calendar/repository/calendar.repository.ts`: active-job reuse, short local cooldown, and recent-success result.
- `Ceruti_API-dashboard-mvp/src/modules/calendar/domain/calendar.errors.ts`: typed sync decision reason for local cooldown errors.
- `Ceruti_API-dashboard-mvp/src/modules/calendar/adapters/http/calendar.routes.ts`: return reason metadata and status code for a recent completed sync.
- `Ceruti_API-dashboard-mvp/src/modules/calendar/domain/calendar.types.ts`: shared sync reason vocabulary.
- `docs/superpowers/plans/2026-10-21-calendar-sync-reasons-and-toast.md`: implementation plan and acceptance criteria.

## Incremental Tasks

1. Define optional `JOB_ALREADY_RUNNING` accepted metadata and shared error reason codes while retaining `{ jobId, status: "QUEUED" }` compatibility.
2. Move queued, syncing, success, failure, local cooldown, and provider rate limit feedback to the existing floating toast.
3. Remove countdown and detailed sync state text from the collaborator card; retain provider connection, last successful sync, and a single “Atualizando...” microstatus.
4. Keep successful connection refresh and expanded agenda reload behavior; use 20 seconds only for a local cooldown, and use provider Retry-After for actual provider limits.
5. Extend the Calendar API repository and route to expose all four reasons without weakening the existing transaction, organization/membership scoping, or active-job uniqueness constraint.

## Acceptance Criteria

- Cards contain no queued/syncing countdown or lengthy blocked message.
- Toast communicates queued/reused, syncing, completed, generic error, local cooldown, and provider rate limit distinctly.
- The current API response remains accepted, while reason metadata distinguishes job reuse, local cooldown, provider rate limit, and recently completed sync.
- Google Calendar success behavior and Microsoft provider typing remain intact.
- No deployment is performed.

## Review Focus

- Legacy `202 { jobId, status: "QUEUED" }` continues to start polling.
- An active job reuse response starts tracking the returned existing `jobId`.
- Local cooldown is brief and has friendly copy.
- Provider rate limits explain their source and honor the worker's actual provider `Retry-After`.
- A successful sync remains the only path that refreshes connection timestamps and agenda events.
