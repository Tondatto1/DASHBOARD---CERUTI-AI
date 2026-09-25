# Equipe and Dashboard UX Round Two Implementation Plan

> **For agentic workers:** Native implementation in this task; use the TDD sequence below. No commit, push, PR, API or external-service changes.

**Goal:** Improve Team search, seat-capacity navigation, desktop actions, modal/drawer accessibility and Ceruti logo loading without changing the real API integration.

**Architecture:** Keep API calls and response projection in the existing Team panel. Add small pure interaction helpers for debounce/stale results, capacity-card navigation, menu placement/actions and focus handling; have React components consume them. Use the existing Motion dependency for short reduced-motion-aware transitions and resolve the existing logo asset from the public directory.

**Tech Stack:** React 19, TypeScript, Vite, Motion, Lucide, Node `node:test`.

**Spec:** User request and six attached desktop/mobile reference screenshots in this task.

## Global Constraints

- Preserve the current API integration, requests, responses, error handling, search parameters, cursors and idempotency.
- Do not introduce application mocks or sample records.
- Do not alter API, Agent Campo, VPS, production, proxy, external services, commit, push or PR.
- Keep the existing Ceruti green, font, card, spacing and responsive direction; do not add page-level horizontal scroll.
- “Aumentar vagas” only navigates/focuses the Plans capacity card; it never checks out or changes a subscription.
- Respect reduced motion; keep keyboard focus in overlays and restore it to the opener.
- Use the repository's local npm launcher and run `npm test`, typecheck, build and `git diff --check`.

## Review Focus

- A slow previous query finishing after a newer one must not replace the latest search results.
- Search matches must continue to include requested phone numbers while a phone change is pending.
- A member who is OWNER or the current actor must never receive a remove action in either menu surface.
- A seat CTA should focus the destination after the Plans tab mounts, not before it exists.
- Menus and modal/drawer overlays must not clip in scroll containers and must close predictably by keyboard/pointer.

---

### Task 1: Debounced team search

**Files:** Modify `src/dashboard/team.ts`; create `src/dashboard/team-interactions.ts`; modify `src/components/TeamAccessPanel.tsx`; modify `tests/team-presentation.test.ts`.

**Interfaces:** `createDebouncedSearch<T>(run, callbacks, delayMs=350)` returns `{ search(query), dispose() }`; callbacks publish latest result/error and loading state. Existing `getTeamMembers` and opaque cursor contract remain unchanged.

- [ ] Add tests proving input waits the configured delay and a stale in-flight result is ignored.
- [ ] Run focused tests and observe expected missing-helper RED.
- [ ] Implement a generation-guarded debounce controller and cleanup.
- [ ] Replace Enter-only search with immediate query-state scheduling; keep cursor requests sequenced and show a subtle searching indicator.
- [ ] Run focused tests and confirm GREEN.
- [ ] Add/adjust a projection assertion that pending requested WhatsApp remains searchable/displayed; run it RED then GREEN if implementation must change.

### Task 2: Navigate and focus Plans capacity card

**Files:** Modify `src/components/Dashboard.tsx`, `src/components/PlansView.tsx`; create/modify `src/dashboard/team-interactions.ts`; modify `tests/team-presentation.test.ts`.

**Interfaces:** `focusCapacityTarget(target)` scrolls the mounted target into view and focuses it without implicit scroll; target card has a stable id and `tabIndex={-1}`. Team CTA requests a tab switch, and a post-render effect focuses the target.

- [ ] Add a test for focus plus scroll behavior and run it RED.
- [ ] Add destination id/focusability to the “Aumentar Colaboradores” card and implement the post-tab-change focus request.
- [ ] Route all Team “Aumentar vagas” CTAs to this flow only; add temporary highlight and cleanup after a short interval.
- [ ] Run focused test and confirm GREEN; verify no checkout/billing action is invoked by the CTA.

### Task 3: Desktop actions menu and presentation

**Files:** Create `src/components/TeamMemberActionsMenu.tsx`; modify `src/dashboard/team.ts`, `src/components/TeamAccessPanel.tsx`; modify `tests/team-presentation.test.ts`.

**Interfaces:** Menu receives `member`, permitted actions and action callbacks. A body portal renders a fixed-position menu computed from trigger bounds and available viewport space; helper derives visible actions from `teamMemberCapabilities`.

- [ ] Add tests for action ordering/authorization and upward placement near the viewport bottom; run RED.
- [ ] Implement portal positioning, outside-click/Escape closure, keyboard focus movement and focus return after choosing an item.
- [ ] Render edit email, edit WhatsApp and separated destructive remove actions; exclude remove for OWNER/current actor, close the menu before action.
- [ ] Tighten table row density/alignment/header/hover to match the reference without changing real data.
- [ ] Run focused tests and confirm GREEN.

### Task 4: Accessible animated modal and mobile drawer

**Files:** Modify `src/components/TeamAccessPanel.tsx`, `src/components/Dashboard.tsx`; create/modify `src/dashboard/team-interactions.ts`; modify `tests/team-presentation.test.ts`.

**Interfaces:** Shared key handler traps Tab/Shift+Tab within the active dialog and signals Escape to close; React captures opener and restores its focus when exit completes. Motion durations are zero when reduced motion is requested, otherwise approximately 200 ms.

- [ ] Add tests for Tab wrapping, Escape close signaling and focus restoration, and run RED.
- [ ] Add `AnimatePresence` overlay fade and short pull-up/scale modal transitions with reduced-motion handling.
- [ ] Apply the focus trap, Escape/outside behavior and opener restoration to Team dialogs and mobile drawer.
- [ ] Replace default bright focus with an emerald visible focus ring; maintain initial focus inside each dialog.
- [ ] Run focused tests and confirm GREEN.

### Task 5: Ceruti icon asset resolution and final verification

**Files:** Modify `src/components/Logo.tsx` only if asset verification shows the current public path/asset is invalid; add tests only if a reusable asset URL resolver is introduced.

- [ ] Inspect both tracked public icon assets and Vite output; verify their image signature and rendered availability.
- [ ] Reuse the existing valid Ceruti logo asset and correct only the consumer/path or asset if necessary; do not create a replacement mark.
- [ ] Capture the implemented Team screen at desktop and mobile using actual app data only; if a safe local authenticated session is unavailable, report the capture blocker instead of seeding fake records.
- [ ] Run the complete npm test suite with the saved local Node/npm-cli launcher, then typecheck, build and `git diff --check`.
- [ ] Review the final UI read-only; return at most five remaining UX suggestions and one unimplemented logo+skeleton loading animation idea.
