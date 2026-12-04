# CRM Composite Client and Tag Flows Implementation Plan

> **For agentic workers:** use this plan for the current frontend-only CRM continuation. Keep all existing worktree changes and do not commit, push, merge, deploy, or modify the backend.

**Goal:** Make the integrated CRM deal composer a connected two-panel workflow, align customer/farm permissions with the approved API contract, and persist real deal tags safely.

**Architecture:** Keep `CRMServerView` as the mounted API-backed CRM. Extract the secondary customer/farm panel and reusable tag picker where useful; preserve draft state in the parent composer and keep mutations behind existing API client functions with organization-scoped headers and idempotency.

**Tech Stack:** React, TypeScript, Vite, `motion/react`, existing CRM API client and node:test suite.

**Spec:** User request from 2026-11-04, “CRM 1.0 — Refatoração de UX, navegação e implementação de tags”.

## Global Constraints

- Preserve the current branch and all existing changes.
- Do not change the backend or use production.
- Use only the server-backed CRM and real API records.
- Keep tenant isolation, API permissions, idempotency, and expected versions.
- Do not implement farm sharing; each farm remains scoped to one customer.
- Do not restore Activities or Goals navigation.
- A deal may only be announced as fully created after required tag association succeeds or is explicitly recoverable.

## Review Focus

- Canceling customer replacement must retain the prior customer and farm.
- Selecting the same customer must retain its farm; selecting another clears only the incompatible farm.
- Failed customer/farm/tag operations must preserve the deal draft and permit safe retry.
- Partial tag failure after deal creation must not recreate the deal.
- Seller client/farm actions must follow API permission and organization scope.
- Composer Enter/Escape, narrow layouts, and reduced motion must remain usable.

---

### Task 1: Audit contracts and pin flow behavior

**Files:** `src/dashboard/crm/api.ts`, `src/components/crm/CRMNewDealServerModal.tsx`, `src/components/crm/CRMServerDealDetailModal.tsx`, related CRM tests.

- [ ] Verify tag payload, response and permission contracts from checked-in API client and current API contract artifacts.
- [ ] Add failing tests for customer draft cancel/confirm semantics, farm ownership validation, and partial tag association recovery.
- [ ] Run focused tests to confirm they fail for the missing behavior.

### Task 2: Composite deal composer and customer/farm panel

**Files:** `CRMNewDealServerModal.tsx`, new CRM customer/farm panel component, `customer-selection.ts`, interaction tests.

- [ ] Add an internal customer/farm panel state without resetting deal form fields.
- [ ] Make customer replacement provisional until an explicit selection; cancel restores the original selection.
- [ ] Keep farm options scoped to the selected customer and place creation in the secondary panel.
- [ ] Use restrained motion and a narrow-screen in-modal step with reduced-motion support.
- [ ] Verify duplicate-click locks, idempotency retry behavior, and existing UF validation.

### Task 3: Align customer/farm permissions

**Files:** `CRMNewDealServerModal.tsx`, `CRMServerDealDetailModal.tsx`, `CRMServerView.tsx`, customer manager tests and contract notes.

- [ ] Replace only customer/farm CRUD gates confirmed to be OWNER/SELLER-authorized by PR #51.
- [ ] Keep customer archive and deal transfer/business ownership restrictions unchanged.
- [ ] Preserve contact-specific authorization and safely surface API 403 errors.

### Task 4: Real tag picker and persistence

**Files:** shared CRM tag picker, `CRMNewDealServerModal.tsx`, `CRMServerDealDetailModal.tsx`, `CRMServerView.tsx`, `api.ts` only if an existing contract wrapper is incomplete, CRM tests.

- [ ] Add searchable multiselect chips using real organization tags and returned colors.
- [ ] On creation, create the deal once, then associate tags through the confirmed API operation.
- [ ] Keep the created deal ID and offer retry when tag association fails; do not retry deal creation.
- [ ] On edit, persist tags explicitly and update the local cached record only after API confirmation.
- [ ] Ensure cards, detail and list consume already-enriched tag data without N+1 calls.

### Task 5: Header alignment and verification

**Files:** `CRMServerView.tsx`, CRM view and accessibility tests.

- [ ] Refine the existing single navigation/action bar to match the supplied reference.
- [ ] Preserve Pipeline/Painel and direct customer/finalized/refresh actions; retain responsive accessible names.
- [ ] Keep Activities and Goals hidden.
- [ ] Run CRM tests, full test suite, typecheck and build; record authenticated E2E limitations.
