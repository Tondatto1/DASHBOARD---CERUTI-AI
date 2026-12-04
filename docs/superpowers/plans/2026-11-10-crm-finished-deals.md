# Finished Deals UX Implementation Plan

**Goal:** Make the CRM finished-deals tab readable, filterable, and accurate using only API-backed deal data, and relabel the visible OWNER role as “Gestor”.

**Architecture:** Keep CRM HTTP contracts and mutations unchanged. Put outcome labels, effective-close filtering, and summary calculations in a focused presentation helper; use the existing CRM loader, current organization-scoped API, and existing detail modal. Change only the user-facing OWNER role label while preserving the OWNER role key.

**Tech Stack:** React, TypeScript, Tailwind, Node test runner with `tsx`.

**Global constraints:** Preserve existing local edits. Do not change backend, database, permissions, or CRM contracts. Never expose raw outcome codes. Do not treat LOST values as revenue. Do not commit, push, or deploy.

## Review Focus

- Missing `closedAt` must not be filtered using `expectedCloseOn`.
- Missing or malformed money must not affect won revenue totals.
- Unknown outcome values must have a safe Portuguese fallback.
- Organization changes and existing owner scoping must continue to come from the API client/session.
- Filtering and aggregate counts must use the same loaded result set.

### Task 1: Finished deal presentation helpers

**Files:** Create `src/dashboard/crm/finished-deals.ts`; create `tests/crm-finished-deals.test.ts`.

- [ ] Test outcome labels, unknown fallback, won-only total, null/malformed amounts, outcome/date/owner filters, and empty state summaries.
- [ ] Run the focused tests and verify expected failures.
- [ ] Implement pure presentation helpers over `CrmDealRecord` without changing API data.
- [ ] Run the focused tests and verify they pass.

### Task 2: Finished deals view and existing filters

**Files:** Modify `src/components/crm/CRMServerView.tsx` and `src/components/crm/CRMServerToolbar.tsx`.

- [ ] Add outcome selector and use `closedAt` for the existing date range while preserving owner, search, tag, and customer filters.
- [ ] Load all pages for the closed view so counts and totals match the complete filtered result set; retain organization-scoped client and detail opening behavior.
- [ ] Replace the compact technical row with a responsive, labeled card showing deal, customer/farm, amount, result, owner, closure date, and stage where available.
- [ ] Add header summaries, loading/error/empty states, keyboard access, and a safe per-record result label.
- [ ] Run focused CRM tests.

### Task 3: Visible OWNER terminology

**Files:** Modify `src/dashboard/team.ts` and `tests/team-presentation.test.ts`.

- [ ] Add a regression that OWNER displays as “Gestor”.
- [ ] Change only the display label; preserve OWNER in role and permission logic.
- [ ] Run the focused test.

### Task 4: Verification

- [ ] Run focused finished-deals and team tests.
- [ ] Run `npm.cmd run typecheck` and `npm.cmd run build`.
- [ ] Review the final changed-file list and ensure no API, permission, or mutation code changed.
