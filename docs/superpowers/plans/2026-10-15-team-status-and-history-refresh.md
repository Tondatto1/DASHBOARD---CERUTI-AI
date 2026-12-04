# Dashboard Status and History Refresh Plan

**Goal:** Refresh WhatsApp provisioning states and conversation history from existing Dashboard APIs without backend changes.

**Architecture:** Reuse tenant-scoped `DashboardDataCache` keys and team mutation invalidation. A bounded, visibility-aware polling controller refreshes the current team query while API phone states are transitional. The history dialog manually refreshes its loaded cursor chain, retaining date/search selection and message IDs.

**Tech Stack:** React, TypeScript, node:test, existing Dashboard API and cache.

**Global constraints:** No backend/API contract changes, commit, push, or deploy. Preserve unrelated working-tree changes. Keep backend phone statuses and current filters/pagination/actions.

**Review Focus:** Pending provisioning/revoke/change states stop at terminal API states; hidden tabs do not poll and visible tabs refresh immediately; concurrent polling and repeated history clicks do not duplicate requests; temporary failures back off and stop; refresh errors preserve rendered data; new history pages merge without duplicate IDs or resetting the selected date/search.

---

### Task 1: Team polling and capacity card

**Files:** Create `src/dashboard/team-status-polling.ts` and `tests/team-status-polling.test.ts`; modify `src/components/TeamAccessPanel.tsx`, `src/dashboard/team-capacity-presentation.ts`, and focused tests.

**Steps:** Write and run failing tests for provision, revoke, number change, visibility, retries/backoff, timeout/manual recovery, and terminal-state stop. Implement one timer/request controller with a 3-second interval, bounded transient failures, and a 60-second timeout. Connect mutations and refresh action to the current filtered query through `DashboardDataCache`; remove collaborator active count and revoke detail from the top capacity card while retaining occupied/available seat indicators.

### Task 2: Manual conversation-history refresh

**Files:** Modify `src/components/ConversationHistoryDialog.tsx`; create `tests/conversation-history-refresh.test.ts`; modify focused presentation tests if appropriate.

**Steps:** Add a RefreshCw action with busy state to the dialog header. Force-refetch the loaded cursor chain through existing cache keys, retain date/search state and scroll anchor, merge by stable message ID, and keep cached messages on failure. Test the action presentation, in-flight guard, page refresh/merge, and error with retained history.

### Task 3: Verification

Run focused regression tests, then the full test command, typecheck, build, and diff whitespace check. Report exact files and results; do not commit, push, or deploy.
