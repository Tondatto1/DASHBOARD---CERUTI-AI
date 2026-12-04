# Recovery Plans Redesign Implementation Plan

> **For agentic workers:** Implement in the current frontend workspace; do not commit, push, deploy, modify Production, or change the API/database.

**Goal:** Redesign the OWNER recovery page inside the existing Dashboard shell with concise subscription details, three catalog-driven plan cards, seat controls, explicit order review, payment choice, and recovery status.

**Architecture:** Keep the existing organization-scoped API client and idempotent recovery mutation flow. Extract pure catalog/seat/price helpers and small presentational pieces, then make checkout a second, explicitly confirmed step. Use only `GET recovery/options` facts and existing attempt polling/session restoration behavior.

**Tech Stack:** React, TypeScript, Tailwind CSS, Node test runner, Vite.

**Spec:** User request, “Redesign da aba Planos — Ceruti Dashboard” (2026-11-17).

## Global Constraints

- Preserve existing Billing API endpoints, envelopes, headers, idempotency, payment states, and OWNER-only authorization.
- Do not hardcode prices, plan availability, payment methods, discounts, or business rules.
- Derive seats only from catalog options and never select fewer than occupied seats.
- Do not initiate a charge until explicit confirmation in the review step.
- Keep SELLER, `FULL`, `DENIED`, and shared Dashboard-shell behavior unchanged.
- Preserve unrelated working tree changes; no commit, push, deploy, backend, or database edits.

## Review Focus

- Missing current-contract catalog price: show unavailable; never calculate a substitute.
- Missing frequency or seat combinations: disable those choices based on the returned catalog.
- `REVIEW_REQUIRED` payment guard or open attempt: keep confirmation unavailable.
- `PAYMENT_UNKNOWN`/pending/projection states: retain current messaging and do not imply access restored.
- `ACCESS_RESTORED` without same-organization `FULL` session: keep the restricted dashboard.

---

### Task 1: Catalog presentation and selection helpers

**Files:**
- Create: `src/dashboard/recovery-plans.ts`
- Modify: `src/components/RestrictedDashboard.tsx`
- Test: `tests/recovery-plan-selection.test.ts`

- [x] Add failing tests for BRL formatting, three-frequency catalog grouping, plan lookup by frequency/seats, and occupied-seat bounds.
- [x] Run the focused test and confirm the expected helpers are missing.
- [x] Implement helpers that use only returned plans and expose available seat choices.
- [x] Verify helper and presentational-card tests pass.

### Task 2: Subscription, plan cards, order review, and payment status

**Files:**
- Modify: `src/components/RestrictedDashboard.tsx`
- Test: `tests/recovery-plan-selection.test.ts`, existing recovery presentation/access tests.

- [x] Add failing rendering/flow assertions for current subscription, selected plan cards, seat control, explicit review, payment-method choices, and no charge before confirm.
- [x] Replace the wide dropdown with compact current-contract and three-card sections in the existing shell.
- [x] Add review/back/confirm steps; preserve stable idempotency by business intent and existing API error/state behavior.
- [x] Verify OWNER-only Planos path, seller exclusion, attempt states, and recovery restoration checks.

### Task 3: Verify and document the frequency discrepancy

**Files:**
- Read-only: frontend recovery contract and available Billing API source.

- [x] Trace `orders.frequency`, matching `order_items.billing_frequency`, active contract source order, and API precedence.
- [x] State whether evidence points to synthetic fixture data or an API defect; do not modify API/database.

### Task 4: Validation

- [x] Run focused tests and build; report any known unrelated typecheck/test failures separately.
- [x] Run `git diff --check` and preserve unrelated work.
