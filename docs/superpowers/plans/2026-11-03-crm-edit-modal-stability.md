# CRM Deal Edit Modal Stability Plan

> **For agentic workers:** Execute natively in the current branch and verify each task before moving on.

**Goal:** Keep CRM deal editing and its form draft stable through refreshes, initialize persisted values correctly, and make the modal wide and responsive.

**Architecture:** The selected deal record and the modal mode are separate parent state. A refresh of the same deal preserves the current mode; opening another deal chooses its requested mode. The modal owns the user's draft and only rebases it after an explicit cancel or successful save.

**Tech Stack:** React 19, TypeScript, Vite, Node test runner, Tailwind CSS.

**Spec:** User request in the active conversation; API contract notes in `docs/crm-1-0-ux-api-limits.md`.

## Global Constraints

- Preserve the real CRM API, organization isolation, OWNER/SELLER permissions, and optimistic version checks.
- Do not change the backend, use production, or claim staging homologation.
- Do not discard draft values on refresh or failed save, including HTTP 409.
- Preserve decimal money strings; do not calculate monetary values through floating point.
- Keep the read-only details history and commercial close actions separate from edit form submission.
- Use one scrollable modal body with a stable header and footer; fit desktop width to 960–1,024 px and stack to one column on mobile.

## Review Focus

- Same deal returns with a newer version while edit mode is active: keep the mode and every dirty field.
- A different deal is selected while edit mode is active: initialize its own values and intended mode, without carrying the prior deal's draft.
- Cancel after a refresh: show the newest persisted values, not the abandoned draft.
- Four-decimal amount is unchanged: submit its exact decimal string; changed values retain the existing cursor and mask behavior.
- Save returns 403/409/network failure: remain in edit mode with all draft fields and an actionable error.

---

### Task 1: Separate selected deal from modal mode

**Files:**
- Create: `src/dashboard/crm/deal-modal-mode.ts`
- Modify: `src/components/crm/CRMServerView.tsx`
- Modify: `src/components/crm/CRMServerDealDetailModal.tsx`
- Test: `tests/crm-deal-detail-modal.test.ts`
- Test: `tests/crm-deal-modal-mode.test.ts`

**Interfaces:**
- `resolveCrmDealModalMode(currentDealId, currentMode, nextDealId, requestedMode?) -> "view" | "edit"`
- The parent passes controlled `mode` and `onModeChange`; a same-deal refresh preserves mode, an explicitly opened edit starts in edit, and another deal defaults to view.

- [x] Write a failing mode-resolution test for same-deal refresh, new deal, and explicit list edit.
- [x] Run the focused test and verify it fails because the resolver is absent.
- [x] Add the resolver and make `showDeal` update mode only according to selection intent; invalidate stale detail requests as it already does.
- [x] Make the modal's edit/view mode controlled; do not derive it again from refresh props.
- [x] Run focused mode and detail tests.

### Task 2: Preserve and initialize the form draft

**Files:**
- Modify: `src/components/crm/CRMServerDealDetailModal.tsx`
- Test: `tests/crm-deal-detail-modal.test.ts`
- Test: `e2e/crm/crm.spec.mjs`

**Interfaces:**
- Persisted record props remain distinct from local draft state; reset draft only on a different deal, explicit cancel, or successful save.

- [x] Add regression coverage for existing title, amount, and close date in initial edit mode.
- [x] Add an authenticated E2E scenario that edits fields, searches/selects a customer, waits for linked farms, and confirms the draft and edit heading remain.
- [x] Preserve a same-deal draft when record/events/customer/farm props update; refresh draft on a different deal or explicit cancel.
- [x] Keep failed/409 saves in edit mode and preserve the form; return to details only after the API operation and refresh confirm success.
- [x] Run the focused tests and inspect the E2E skip requirements without targeting staging or production.

### Task 3: Reorganize the modal and verify money input

**Files:**
- Modify: `src/components/crm/CRMServerDealDetailModal.tsx`
- Test: `tests/crm-deal-detail-modal.test.ts`
- Test: `tests/crm-money.test.ts`

- [x] Assert persisted four-decimal amount and Brazilian close date render in edit inputs.
- [x] Increase edit width to at most 1,000 px, arrange customer/property and commercial fields in two columns, and put tags below at full width.
- [x] Hide history from edit mode while retaining it in read-only details; keep header/footer fixed and body scrollable.
- [x] Add local save progress feedback and retain server error/conflict feedback without resetting the draft.
- [x] Verify money mask, caret, deletion, replacement, precision, and exact parse output; change the money utility only if a failing test identifies a defect.
- [x] Run `npm test`, `npm run typecheck`, and `npm run build`.

**Verification note:** `npm test` passed 397/397 tests, `npm run typecheck` passed, and `npm run build` passed with the existing main-bundle-size warning. The authenticated Playwright scenario is written but could not run here: the disposable E2E environment variables and `@playwright/test` are absent.

