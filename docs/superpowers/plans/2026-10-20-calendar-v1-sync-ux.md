# Calendar V1 Sync UX Implementation Plan

> **For agentic workers:** Native implementation in the current task as explicitly requested.

**Goal:** Make manual Calendar sync stateful, understandable, rate-limit aware, and inexpensive to monitor using the current API contract.

**Architecture:** Keep status polling in `src/calendar/sync-tracker.ts` with bounded backoff and cancellation. Set requesting state before POST, render phase and cooldown feedback beside the member actions, keep `/sync/me` as a documented last-sync fallback, and only refetch Calendar connections and the expanded period events after server success.

**Tech Stack:** React, TypeScript, Vite, Node test runner with `tsx`.

**Spec:** User-provided Calendar V1 synchronization UX request.

## Global Constraints

- Do not change the API, Agent Campo, billing, or identity.
- Do not invent job correlation fields or persist a frontend-only 300-second cooldown.
- Preserve unrelated worktree changes; do not commit or push.
- Run focused Calendar tests, Vite build, and `git diff --check`.

## Review Focus

- 429 without a valid Retry-After: show scoped feedback without fabricating a countdown.
- Status endpoint still returns last membership sync: keep this as temporary fallback and isolate future jobId querying.
- Membership, organization, or unmount change: abort timers and ignore stale responses.
- Successful sync when no agenda is expanded: refresh connections without broad page reload.
- Expired polling: explain that tracking timed out and allow explicit status check.

### Task 1: Polling behavior

**Files:** `src/calendar/sync-tracker.ts`, `tests/calendar-sync-tracker.test.ts`

- [ ] Add failing tests for bounded backoff cadence and no wait/request after terminal state or abort.
- [ ] Implement capped backoff, retaining the 45-second tracking timeout and abort behavior.
- [ ] Run the tracker tests and verify exact request counts.

### Task 2: Sync state and localized feedback

**Files:** `src/components/CalendarView.tsx`, `src/components/calendar/CalendarMemberRow.tsx`, `src/components/calendar/CalendarConnectionActions.tsx`, focused Calendar tests

- [ ] Cover immediate requesting, status labels, duplicate click protection, Retry-After countdown, timeout copy, and terminal controls.
- [ ] Implement explicit requesting/queued/processing/refreshing/terminal phases and scoped rate-limit feedback.
- [ ] Refresh only the Calendar data needed after success; never alter last-success time from non-success status.

### Task 3: Verification

- [ ] Run focused Calendar tests, `npm run build`, and `git diff --check`.
- [ ] Inspect changed files and report existing worktree mixing without staging or committing.
