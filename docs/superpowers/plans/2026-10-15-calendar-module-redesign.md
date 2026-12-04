# Calendar Module Frontend Redesign Implementation Plan

**Goal:** Replace the integration administration list with a tenant-scoped, read-only calendar UI prepared for the future API.

**Architecture:** Keep calendar domain types, demo fixtures, adapters, and pure filter/date helpers outside React components. Render month/week/day positioning through FullCalendar Standard and keep filters, connection status, responsive layout, and event details in reusable Dashboard components.

**Tech Stack:** React 19, TypeScript, Tailwind CSS 4, FullCalendar Standard 6.1, node:test.

**Global constraints:** Use only the selected organization ID and current user ID supplied by the authenticated Dashboard session. Mock events must be visibly identified as demo data. Never simulate OAuth or allow changes to another member's connection. Do not change backend/API contracts, deploy, or publish.

**Review Focus:** Organization scope is applied before display; provider/member filters combine predictably; event clicks expose only event facts and no edit/delete controls; no mock action claims to connect/sync; mobile defaults to day view and permits access to filters/details.

---

### Task 1: Domain and mock adapter

Create `src/calendar/types.ts`, `src/calendar/mock-adapter.ts`, `src/calendar/presentation.ts`, and `tests/calendar-presentation.test.ts`. Define typed event, connection, snapshot, adapter, filtering, and display-period contracts. Include Google/Microsoft sources, different members, overlaps, recurring instances, all-day events, disconnected self status, and a sync error. Verify organization filtering and combined provider/member filtering before UI work.

### Task 2: Calendar page

Replace `src/components/CalendarView.tsx` with the main page and create focused sidebar/event detail components under `src/components/calendar/`. Add FullCalendar Standard month and time-grid views, custom navigation, mini month, filters, connection/source states, sync status, event details, loading/error/empty states, and mobile day-first layout. Integrate only current organization/user props at `Dashboard.tsx`; preserve the existing capability gate.

### Task 3: Verification

Run focused calendar and existing feature-gate tests, the full requested test suite, lint/typecheck, production build, and `git diff --check`. Inspect scoped diffs to confirm unrelated working-tree changes were preserved.
