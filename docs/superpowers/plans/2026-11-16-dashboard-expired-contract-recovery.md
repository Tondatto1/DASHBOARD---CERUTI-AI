# Dashboard Expired Contract Recovery Implementation Plan

> **For agentic workers:** Native execution in this session, as requested by the user.

**Goal:** Restrict organization-scoped operational access after an eligible contract expires and provide OWNER recovery while SELLER receives a minimal guidance screen.

**Architecture:** Preserve authentication and selected-organization session resolution. A restricted dashboard shell is rendered instead of mounting operational page effects; OWNER can navigate to an API-backed recovery view, while SELLER sees no billing information. Billing owns eligibility, catalog prices, payment state, and access restoration.

**Tech Stack:** React, TypeScript, Tailwind, lucide-react, Node test runner, Vite.

**Spec:** Ceruti Dashboard — Bloqueio visual por contrato vencido e recuperação de acesso, 2026-11-16.

## Global Constraints

- Keep changes in the frontend development checkout only; do not modify Production, the Billing API, databases, or deployment state.
- Preserve existing local changes and do not commit or push.
- Use the selected organization and authenticated API client for every recovery request.
- Never infer recovery eligibility from `DENIED`; honor session `recoveryAvailable` and access mode.
- Never derive price, benefit, capacity, manager contact, or payment confirmation in the frontend.
- Reuse the same `Idempotency-Key` for retries of one recovery intent.

## Review Focus

- A switch between organizations must discard prior restricted UI and recovery data.
- OWNER `DENIED` or ineligible sessions must not receive recovery checkout.
- SELLER restricted sessions must not mount Plans or operational data hooks.
- Payment confirmation while projection is pending must keep the operational block.
- A 401 must continue through the existing auth refresh/expiry lifecycle.

### Task 1: Model the restricted session projection and access policy

**Files:** Modify `src/auth/api.ts`; create `src/dashboard/recovery-access.ts`; test `tests/recovery-access.test.ts` and extend `tests/auth-api.test.ts`.

- [x] Test FULL, BILLING_ONLY, RECOVERY_ONLY, and DENIED decisions for OWNER/SELLER, including DENIED without recovery eligibility.
- [x] Add a fail-closed typed session projection and pure route/access selectors.
- [x] Extend session parser assertions for every access flag and restricted seller's `managerContact: null`.
- [x] Run the focused tests.

### Task 2: Add organization-scoped recovery API operations

**Files:** Modify `src/auth/api.ts`; test `tests/recovery-api.test.ts`.

- [x] Test exact bearer/organization/idempotency headers and request bodies against the Billing API schemas.
- [x] Model options, catalog entries, attempt state, checkout payload, and structured API errors.
- [x] Implement options, renew, change-plan, and attempt lookup through the existing authenticated `request` helper.
- [x] Run focused tests.

### Task 3: Build role-specific restricted shells and recovery UI

**Files:** Modify `src/components/Dashboard.tsx` and `src/App.tsx`; create `src/components/RestrictedDashboard.tsx` and presentation helpers under `src/dashboard/`; test the access shell and recovery presentations.

- [x] Verify restricted sessions return before the operational Dashboard component mounts; restricted UI renders no operational data.
- [x] OWNER shell retains navigation, keeps Plans available, and shows the specified lock overlay/copy on operational tabs.
- [x] SELLER sees only the specified guidance, no Plans route/data and no manager contact unless the API authorizes one.
- [x] Render catalog choices with API prices, frequencies, seat counts, and supported payment methods.
- [x] Cover PIX/card schema, disabled payment guard, capacity conflict, pending/unknown payment, projection pending, resolution required, and access restored states.
- [x] Keep checkout redirect separate from payment confirmation; poll the persisted attempt and refresh selected organization session after confirmed restoration.
- [x] Re-run focused tests after the latest session-storage and conflict handling changes (30/30).

### Task 4: Verify locally

- [x] Run the test suite, typecheck, production build, and `git diff --check`.
- [x] Inspect the scoped diff and report staging visual QA steps and any API contract gaps.
- [x] Do not commit, push, or deploy.
