# Contratação de Licenças Adicionais Implementation Plan

> **For agentic workers:** This plan is being executed natively in this session as explicitly requested.

**Goal:** Add one reusable, tenant-scoped additional-license dialog entry point to Plans and Team Access without enabling unimplemented billing writes.

**Architecture:** Keep the purchase dialog frontend-only until the Billing API quote and confirmation contracts are published. Model the requested visual states as typed presentation states with test-only fixtures; operational entry points show real contract facts, allow quantity selection, and clearly disable quote/confirmation. Hide all entry points unless the caller is an authorized OWNER. Provide a cache invalidation seam that can only be called after an API-confirmed applied expansion.

**Tech Stack:** React, TypeScript, existing Motion and DashboardModal, existing billing formatters/cache, Node test runner.

**Spec:** User request in this conversation.

## Global Constraints

- Do not invent endpoints or use the Landing Page checkout.
- Do not simulate financial success in the operational app.
- Do not enable sellers or unauthorized users to contract licenses.
- Do not change backend, contract, access rules, organization selection, or existing financial facts.
- Invalidate capacity and billing only after backend confirmation that expansion was applied.

## Review Focus

- OWNER-only entry points and no SELLER affordance.
- Unknown contract, capacity, dates, and quote amounts remain unknown instead of zero or fabricated.
- Expired/rejected/pending/payment-approved states remain distinct; only applied expansion invalidates data.
- Quantity controls never emit unsafe integers or trigger duplicate confirmations.
- Organization-scoped invalidation never touches another tenant's cache.

---

### Task 1: Quote state model and cache confirmation seam

**Files:**
- Create: `src/dashboard/additional-license-purchase.ts`
- No event API changes; add an organization-scoped cache helper in the new module.
- Test: `tests/additional-license-purchase.test.ts`

**Interfaces:**
- Produce `AdditionalLicensePurchaseState`, `AdditionalLicenseQuote`, and `invalidateAfterAdditionalLicenseExpansionApplied(organizationId)`.
- Quote fields are API-authoritative; no frontend financial calculation.

- [x] Add tests for each state, exact success message, safe quantity, and no mutation on pending/rejected/expired states.
- [x] Run the focused test and confirm the new interfaces are missing.
- [x] Implement the state types and tenant-scoped post-application invalidation.
- [x] Run focused tests; only `applied` may invalidate billing summary, capacity, and team/overview scopes.

### Task 2: Reusable animated dialog

**Files:**
- Create: `src/components/AdditionalLicensePurchaseDialog.tsx`
- Modify: `src/components/plans/LicenseUsage.tsx`
- Test: `tests/additional-license-purchase.test.ts`

- [x] Add rendering tests for all states, official fields, accessible quantity controls, authorized payment methods, expired quotes, and exact applied-success copy.
- [x] Verify tests fail before implementation.
- [x] Implement a responsive Dialog with API facts, explicit unavailable/disabled quote action, and no application write.
- [x] Run focused tests and verify reduced-motion, duplicate-submit guard, and Gerenciar equipe affordance.

### Task 3: Wire every authorized entry point

**Files:**
- Modify: `src/components/PlansView.tsx`
- Modify: `src/components/TeamAccessPanel.tsx`
- Modify: `src/components/Dashboard.tsx`
- Test: `tests/plans-presentation.test.ts`, `tests/additional-license-purchase.test.ts`

- [x] Add tests for one reusable dialog from Overview, Plans, Licenses, and the no-capacity Team Access state; verify OWNER gating.
- [x] Verify the new entry-point tests fail.
- [x] Wire the same dialog component to all buttons using the selected organization and existing billing summary.
- [x] Keep cache invalidation organization-scoped and expose Gerenciar equipe only in the `applied` presentation; keep runtime quote/confirm unavailable until an API contract exists.
- [x] Run focused tests, typecheck, lint, full test suite, and build.

**Validation:** focused tests 30/30 passed; typecheck and lint passed; build passed. The full suite recorded 632/640 passing with the same eight unrelated failures already present in the checkout before this change.

