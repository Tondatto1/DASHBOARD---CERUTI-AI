# Dashboard Plans Billing Integration Plan

> **For agentic workers:** This plan is being executed natively in the current session as explicitly requested.

**Goal:** Replace the Plans page's simulated pricing and capacity controls with organization-scoped billing facts from `GET /dashboard/billing/summary`.

**Architecture:** Preserve the existing bearer and organization-scoped API client, model the current backend projection including its nested state wrappers, and render a read-only responsive Plans page from that response. Loading, retry, missing-contract, missing-field, and error states stay in the page; the backend remains authoritative for access, financial status, seat availability, and renewal facts.

**Tech Stack:** React, TypeScript, Tailwind CSS, lucide-react, Node test runner, Vite.

**Spec:** User request in this task.

## Global Constraints

- Use the real `/dashboard/billing/summary` response contract and `{ ok, data }` envelope.
- Send `Authorization: Bearer <accessToken>` and `x-organization-id: <organizationId>`.
- Do not calculate dashboard access, available seats, plan eligibility, or payment confirmation in the frontend.
- Do not show invented amounts, renewal claims, internal status codes, or data from another organization.
- Do not change authentication, refresh, organization selection, backend code, or other page behavior.
- Do not create plan mutation endpoints or integrations; do not commit, push, or deploy.

## Review Focus

- A valid response without a current contract has explicit unknown states; render an empty-contract state rather than an API error or fabricated plan.
- Nested dates distinguish civil dates from UTC instants; format civil dates in UTC and timestamps in the business timezone.
- Seat counts can be unknown or inconsistent; display only API values and never derive available seats.
- Payment modes include upfront, legacy recurring, and unknown; do not imply recurring renewal when the backend cannot confirm it.
- A late response for a previously selected organization must never replace the current organization's view.

### Task 1: Model and consume the real billing summary

**Files:** Modify `src/auth/api.ts`; test `tests/team-api.test.ts`.

- [x] Add failing tests for nested fields, nullable/no-contract fields, access/payment states, and exact bearer/organization headers.
- [x] Run the focused API test and confirm the current three-seat-field projection fails the richer contract assertions.
- [x] Define TypeScript types from the backend projection and preserve the returned contract, seats, pricing, and payment structures without recalculation.
- [x] Parse the valid no-contract summary and retain the API envelope's malformed-response handling.
- [x] Re-run the API tests.

### Task 2: Replace the mocked Plans page with scoped API data

**Files:** Modify `src/components/Dashboard.tsx`, `src/components/PlansView.tsx`, and only the nullable seat displays in `src/components/TeamAccessPanel.tsx` if required by the expanded API type; create focused presentation helpers/tests as needed.

- [x] Add failing presentation tests for plan/status labels, currency, civil dates, UTC timestamps, absent fields, seat values, and no-contract state.
- [x] Replace static plan prices, fake seat mutation controls, and unsupported renewal claims with one plan summary, financial details, and API-reported seat occupancy.
- [x] Add a loading skeleton, retryable error state, missing-data state, and no-contract state.
- [x] Scope requests and rendered results to the current `organizationId`; discard late or previous-organization responses.
- [x] Map API status enums to Portuguese labels and render a payment-confirmed label only from an explicit payment status.
- [x] Re-run focused API and presentation tests.

### Task 3: Verify the complete change

- [x] Run `npm test`, `npm run typecheck`, `npm run build`, and `git diff --check`.
- [x] Inspect the final scoped diff and report any backend facts that have no authoritative UI signal, including a near-expiry threshold if the API does not provide one.

**Verification note:** `npm test` reports 224 passing tests and one existing Team UI assertion failure (`Guilherme stays visible as active with no available seats...` expects the literal `Ativo`). The failure is outside the Plans changes. Typecheck and production build pass; Vite reports the existing large-chunk advisory.
