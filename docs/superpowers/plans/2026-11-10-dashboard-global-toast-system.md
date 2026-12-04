# Dashboard Global Toast System Implementation Plan

> **For agentic workers:** Implement natively in the current Dashboard checkout. Do not discard local changes or create commits, pushes, merges, or deploys.

**Goal:** Render all Dashboard notifications through one accessible viewport-level toast stack above dialogs and overlays.

**Architecture:** Keep feature call sites small by publishing notifications to a shared external store. Mount one `DashboardToaster` in `App`, render its viewport into `document.body`, and define modal/toast layers centrally in CSS. Retain the existing notification kinds and message content while moving local Calendar, conversation-history, and legacy CRM notifications to the shared store.

**Tech Stack:** React, TypeScript, `react-dom` portals, existing `motion/react`, Node test runner with `tsx`.

**Spec:** User request in this conversation.

## Global Constraints

- Keep notifications fixed at the top right with 24px desktop and 16px mobile insets.
- Toasts stay above modal and overlay layers without arbitrary z-index values scattered through components.
- Preserve existing call-site semantics and do not alter business rules or APIs.
- Do not add UI dependencies or discard pre-existing local changes.

## Review Focus

- Duplicate identical consecutive notices must not announce repeatedly.
- Persistent errors must remain until closed; transient notices must expire.
- A toast viewport must not capture pointer events outside its own cards.
- Portal rendering must escape modal transforms and overflow clipping.
- Reduced-motion and screen-reader roles must remain correct.

---

### Task 1: Test shared toast lifecycle

**Files:** Create `tests/dashboard-toasts.test.ts`; create `src/dashboard/toasts.ts`.

- [x] Test stack limit, consecutive deduplication, auto-dismiss scheduling, persistent errors, manual close, and subscriber updates using a fake scheduler.
- [x] Run tests and observe the missing store behavior.
- [x] Implement the store with stable IDs, a four-toast limit, configurable durations, and an exit phase.
- [x] Rerun tests.

### Task 2: Render one global accessible viewport

**Files:** Modify `src/components/DashboardToast.tsx`, `src/App.tsx`, `src/index.css`, `src/components/DashboardModal.tsx`, and modal overlays using z-index 100.

- [x] Add component assertions for portal/layer placement, toast semantics, responsive insets, pointer interaction, and reduced motion.
- [x] Render one stack from `App` through a portal into `document.body` and centralize named modal/toast layers.
- [x] Rerun focused UI tests.

### Task 3: Migrate all existing notification entry points

**Files:** Modify `src/components/CalendarView.tsx`, `src/components/ConversationHistoryDialog.tsx`, and `src/components/CRMView.tsx`.

- [x] Preserve existing notification text and severity where available while routing local calls into the global store.
- [x] Remove per-screen toast state and local toast markup.
- [x] Update affected Calendar and conversation-history tests and verify only one toaster is mounted.

### Task 4: Verify

- [x] Run focused toast, Calendar, history, modal, and CRM tests (53/53 passed).
- [x] Run `npm.cmd run typecheck` and `npm.cmd run build` (both passed after adding the required prop to a local test fixture; build retains its large-chunk warning).
- [x] Review diff and verify no unrelated local work was overwritten.
