# Seat Expansion Cancellation Implementation Plan

> **For agentic workers:** Use this checklist as the implementation sequence.

**Goal:** Add safe, organization-scoped cancellation for pending seat-expansion charges using the published Billing API contract.

**Architecture:** Extend the existing seat-expansion API client and expansion model, keep cancellation state in the existing purchase dialog, and reuse dashboard billing invalidation. The API remains the authority for OWNER permission and provider eligibility; no capacity is changed optimistically.

**Tech Stack:** React, TypeScript, Node test runner, existing dashboard cache and SSE invalidation.

**Spec:** User request dated 2026-12-06; backend contract `docs/seat-expansion-cancellation.md` at API commit `8d463ffa74f56a7d5d16762093aaec50e0f23118`.

## Global Constraints

- Use `POST /dashboard/billing/seats/expansions/{expansionId}/cancel` with `{}` and the selected organization header.
- Never treat timeout, network error, `EXPIRED` alone, or a generated PIX as cancellation confirmation.
- Preserve OWNER authorization, provider eligibility, source invoice selection, PIX expiration semantics, and payment idempotency.
- Never update contracted capacity before the API confirms `APPLIED`.
- Do not change the backend, run production payments, merge, or deploy.

## Review Focus

- `EXPIRED` quote versus canceled payment: only `cancellation.state === CANCELED` is cancellation success.
- Payment confirmed during cancel race: reload status and do not show cancellation.
- In-progress and uncertain provider reconciliation: bound follow-up status checks and permit safe retry without auto-resending POST.
- Organization or expansion changes during a request: discard stale responses and timers.
- PIX expiry: use only `pix.expiresAt`; absence remains unknown.

### Task 1: API contract and cancellation state

**Files:** `src/auth/api.ts`, `src/dashboard/additional-license-purchase.ts`, `tests/seat-expansion-api.test.ts`, `tests/additional-license-purchase.test.ts`.

- [ ] Test documented POST path, auth, organization, empty body, success/already-canceled projection, and structured cancellation error details.
- [ ] Test cancellation versus plain expired quote, eligible statuses, and cancellation error messages.
- [ ] Implement typed endpoint and parsing for cancellation projection/state.
- [ ] Run focused tests, then commit the API/state unit.

### Task 2: Payment modal cancellation flow

**Files:** `src/components/AdditionalLicensePurchaseDialog.tsx`, `src/dashboard/events.ts`, related tests.

- [ ] Test payment view action, explicit confirmation, pending/loading copy, canceled presentation, and no canceled PIX data.
- [ ] Implement duplicate guard, stale context protection, reconciliation after 409/503, and bounded polling using the documented retry interval.
- [ ] Invalidate billing queries only after confirmed cancellation; refresh expansion status after uncertain outcomes.
- [ ] Run focused tests, typecheck, lint, full tests, and production build; review `git diff --check`.
- [ ] Commit implementation and publish a draft PR targeting `main`.
