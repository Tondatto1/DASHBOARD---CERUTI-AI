# CRM Save and Customer Flow Implementation Plan

> **For agentic workers:** Execute natively in the current branch and verify each task before moving on.

**Goal:** Make explicit deal saves the only source of save progress and ensure a typed customer is resolved to a real organization-scoped customer ID before a deal is created.

**Architecture:** Keep deal editing and create-deal drafts local to their existing modals. Separate the confirmed PATCH operation from list/detail revalidation, update the active record from the API response, and refresh only affected CRM reads asynchronously. Resolve typed customer intent before composing the deal payload, using the customer endpoint's real ID and stable idempotency key.

**Tech Stack:** React 19, TypeScript, Vite, Node test runner, existing authenticated CRM API client and guarded Playwright E2E suite.

**Spec:** User request in the active conversation; API limits in `docs/crm-1-0-ux-api-limits.md`.

## Global Constraints

- Preserve `x-organization-id`, authenticated API calls, `expectedVersion`, and mutation idempotency keys.
- Do not change the backend, deploy, merge, access production, or claim staging verification.
- Preserve owner-only customer/farm creation; SELLER can select records but must receive the API permission boundary.
- Never omit a typed customer silently or create a deal without a customer's ID unless the user explicitly clears the customer draft.
- Keep decimal values as strings and preserve all opportunity draft fields after a partial customer-create success or deal failure.
- Do not allow stale responses to replace a newer selected deal or organization context.

## Review Focus

- Unrelated operation progress while editing must not render `Salvando...` or submit a PATCH.
- Enter in a text field must not submit the edit form; the explicit save button must submit exactly once.
- An unresolved typed customer must produce a real customer selection or creation decision before deal creation.
- Customer creation success followed by deal failure must retain the customer ID and avoid another customer POST.
- A failed or uncertain customer request must reuse its idempotency key on retry.

---

### Task 1: Pin down save and customer-draft regressions

**Files:**
- Modify: `tests/crm-deal-detail-modal.test.ts`
- Modify: `tests/crm-new-deal-modal.test.ts`
- Modify: `e2e/crm/crm.spec.mjs`

- [ ] Add a rendered-component regression that enters edit mode with unrelated work pending and asserts the button does not claim a save is running and no PATCH callback fires.
- [ ] Add a customer-draft regression for a non-empty query without a selected ID.
- [ ] Add guarded E2E assertions for explicit save and customer/farm/deal IDs; retain the disposable local API/database gate.

### Task 2: Isolate explicit save from revalidation

**Files:**
- Modify: `src/components/crm/CRMServerView.tsx`
- Modify: `src/components/crm/CRMServerDealDetailModal.tsx`

- [ ] Give explicit deal PATCH its own pending flag and double-submit lock.
- [ ] Commit the returned `CrmDealRecord` to active detail and the relevant local collection only when deal/organization context still matches.
- [ ] Run list, pipeline summary, and executive refreshes asynchronously and report a sync failure separately from a confirmed save.
- [ ] Reject implicit Enter submission while preserving native keyboard navigation; only explicit submitter actions can save.

### Task 3: Resolve customer intent before deal creation

**Files:**
- Modify: `src/components/crm/CRMNewDealServerModal.tsx`
- Test: `tests/crm-customer-resolution.test.ts`
- Modify: `e2e/crm/crm.spec.mjs`

- [ ] Keep the create option visible after input blur; distinguish exact matches and homonyms by real customer ID.
- [ ] Create and select a customer immediately on explicit confirmation, update the parent list, and retain the confirmed ID across deal retries.
- [ ] On submit with unselected text, require selection or explicit creation confirmation; explicit "continue without customer" clears only the customer draft.
- [ ] Separate customer, farm, and deal progress; retain customer/farm/deal idempotency keys across uncertain responses and reject duplicate submissions.
- [ ] Keep farm creation bound to the selected customer and select the returned farm ID without clearing unrelated fields.

### Task 4: Verify

- [ ] Run the focused Node tests and guarded CRM E2E only if a disposable authenticated local API environment is configured.
- [ ] Run `npm test`, `npm run typecheck`, and `npm run build`.
- [ ] Report code/test evidence separately from staging persistence and performance measurements.
