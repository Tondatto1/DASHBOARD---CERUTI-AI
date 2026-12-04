# Calendar V1 Team Integration Implementation Plan

> **Execution:** Native implementation in the current task, as explicitly requested.

**Goal:** Replace the mock date-grid page with a real-API-backed, responsive team calendar connection manager and expandable read-only agendas.

**Architecture:** Keep authenticated HTTP calls in `src/calendar/api.ts` using the existing `request` helper and the existing paginated team-members loader. Normalize only documented API DTO fields, key ownership and event filtering by `membershipId`, and isolate rendering, filters, dates, OAuth callback handling, and own-connection actions in focused calendar components/helpers.

**Tech Stack:** React 19, TypeScript, existing Vite/Tailwind/Lucide stack, Node test runner with `tsx`.

**Spec:** User-provided Calendar V1 contract in this task.

## Global Constraints

- No backend, migrations, workers, deployments, or invented endpoints.
- No OAuth credentials, state, or verifier in browser storage; navigate only to backend-provided authorization URLs.
- Only the authenticated membership may connect, sync, or disconnect; use `ownerMembershipId` for agenda scoping.
- Show only documented event fields; never expose protected event metadata.
- Clear data and expanded agenda on organization changes and ignore stale requests.
- Preserve unrelated worktree changes.

## Review Focus

- Repeated cursor or API error must fail visibly instead of silently truncating a list (test paginator).
- Tenant changes must not render prior organization results (test component/request selection behavior).
- All-day exclusive end and timezone offset must display in local time correctly (test date presentation).
- OAuth callback success must trigger backend confirmation and scrub only OAuth parameters (test callback parser).
- Third-party rows must never gain connection actions even when their provider status changes (test action policy).

---

### Task 1: Typed Calendar API and domain presentation

**Files:** `src/auth/api.ts`, `src/calendar/api.ts`, `src/calendar/types.ts`, `src/calendar/presentation.ts`, `tests/calendar-api.test.ts`

- [x] Add authenticated Calendar endpoint wrappers using the existing request helper and tenant header.
- [x] Add strict ConnectionDTO/EventDTO parsing, cursor pagination with repeated-cursor protection, and date/action-policy helpers.
- [x] Test transforms, local date formatting, pagination, endpoint headers, and own-membership permissions.

### Task 2: Team integration UI and actions

**Files:** `src/components/CalendarView.tsx`, `src/components/calendar/CalendarSummaryCards.tsx`, `CalendarTeamFilters.tsx`, `CalendarMemberRow.tsx`, `CalendarMemberAgenda.tsx`, `CalendarEventRow.tsx`, `CalendarConnectionActions.tsx`, `tests/calendar-view.test.ts`, `src/components/Dashboard.tsx`

- [x] Replace FullCalendar with summary cards, searchable/filterable active membership rows, and single expanded agenda.
- [x] Load all team and connection pages, request events per selected membership/period, and guard organization transitions.
- [x] Add OAuth callback confirmation, backend-provided OAuth navigation, own-membership sync/disconnect actions, sanitized errors, and empty/loading states.
- [x] Test expansion, OAuth URL sanitization, and that action availability is restricted to the current membership.

### Task 3: Dependency cleanup and verification

**Files:** `package.json`, `package-lock.json`, affected existing Calendar tests.

- [x] Remove FullCalendar packages only after confirming no remaining imports; retain seller schedule data still used elsewhere.
- [x] Update obsolete mobile-calendar assertions and run Calendar tests, full tests, typecheck, lint, and build.

