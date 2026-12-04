# CRM Clients and Seller Overview Implementation Plan

**Goal:** Make CRM clients easier to distinguish and give SELLER a compact, real-data overview while preserving OWNER metrics.

**Architecture:** Keep customer operations backed only by existing API routes; render unavailable assignment/archive capabilities as pending and never mutate client state as if persisted. Isolate seller overview queries and UI from the existing OWNER overview, using membership-scoped CRM and calendar endpoints already in the frontend client.

**Tech Stack:** React, TypeScript, Tailwind, Node test runner, existing CRM and Calendar API clients.

**Spec:** User request from 2026-11-11, “CERUTI DASHBOARD — Melhorar clientes e Visão geral do Vendedor”.

## Global Constraints

- Preserve OWNER overview metrics and flows.
- SELLER must receive only server-authorized membership data; do not use client filtering to replace API scope.
- Do not invent client details, commercial metrics, archive rules, or archive-choice semantics.
- Keep current 7/15/30 day filters for period metrics; open deals and stage distribution are stock metrics.
- No API changes, commits, push, or deploy.

## Review Focus

- Homonymous customers must remain distinct by record identity; test two equal names with different IDs.
- Missing customer metadata must render quietly; never infer assignment or record duplication from the name.
- SELLER cards must use only real seller-scoped CRM/Calendar API data; test empty and partial-error states.
- OWNER overview must retain its current cards; verify the OWNER render regression test.
- Period changes affect closed-won, plan, and due-activity views, not open-stock totals or stage distribution; test selector flow.

### Task 1: CRM customer list presentation

**Files:** Modify `src/components/crm/CRMServerView.tsx`; create `src/components/crm/CRMCustomerList.tsx`; update `tests/crm-customer-selection.test.ts` or create a focused customer-list test.

- [ ] Write a failing render test for equal display names with distinct ID suffixes, optional person type, and role-aware action availability.
- [ ] Run the focused test and confirm it fails on the current list presentation.
- [ ] Implement compact metadata from fields actually present in `CrmCustomer`; omit missing type/owner/contact/farm/count fields rather than fabricate them.
- [ ] Add contextual menu layout. Keep existing details/edit actions wired to current routes; show assign/archive/restore as unavailable until API contracts are present. Archive UI must not call an endpoint or pretend success.
- [ ] Run customer-list and CRM view tests.

### Task 2: Seller overview data and layout

**Files:** Create `src/components/SellerOverview.tsx` and `src/dashboard/seller-overview.ts`; modify `src/components/Overview.tsx` and `src/components/Dashboard.tsx`; update `tests/seller-role-regression.test.ts` and overview tests.

- [ ] Write failing tests for metric semantics, owner/seller separation, stock-versus-period filters, missing calendar connection, and empty/partial API results.
- [ ] Confirm the new tests fail against the existing duplicate seller cards and layout.
- [ ] Use seller-authorized CRM aggregate endpoints for open count/volume, period wins, and stage distribution; use membership-scoped activities/calendar events and existing plan-category data.
- [ ] Render a compact four-card row, stage distribution/calendar row, and activities/categories row for SELLER only. Keep `Overview` OWNER rendering unchanged.
- [ ] Explain category overlap because plan facts may be linked to multiple categories; do not require category sums to equal total generated plans.
- [ ] Run focused overview/CRM/calendar tests, typecheck, and build; report existing failures separately.

### Task 3: Final review

**Files:** No new production files.

- [ ] Review `git diff --check`, current branch, and status without staging or altering pre-existing work.
- [ ] Report the missing API fields/routes for customer enrichment, assignment, archive choices, restoration, and activity chronology.
