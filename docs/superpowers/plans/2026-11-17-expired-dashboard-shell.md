# Expired Dashboard Shell Correction Implementation Plan

> **For agentic workers:** Execute this plan in the current workspace without committing, pushing, or deploying.

**Goal:** Preserve the original role-filtered Dashboard shell for OWNER and SELLER in `BILLING_ONLY` and `RECOVERY_ONLY`, while replacing operational page content with a safe restricted placeholder.

**Architecture:** Keep `DashboardExperience` as the single source for sidebar, mobile navigation, header, and identity. Add a restricted rendering mode that locks its existing nav items, skips operational requests and child views, and shows only the owner recovery plan view or a safe placeholder. Keep `FULL` and `DENIED` routing unchanged.

**Tech Stack:** React, TypeScript, Node test runner, Vite.

**Spec:** User request, “Correção da interface de contrato expirado — Ceruti Dashboard” (2026-11-17).

## Global Constraints

- Preserve existing local changes and organization isolation.
- Do not grant SELLER any new module or financial access.
- Do not mount operational views or issue operational requests in restricted modes.
- Do not alter `FULL`, `DENIED`, backend/API, commit, push, or deploy.

## Review Focus

- Restricted sessions omit premium capability metadata: display only modules supported by available session permissions; never infer or grant premium access.
- Selected SELLER tabs and direct URLs must remain blocked and render only the placeholder.
- Switching organizations must not carry a restricted tab, session data, or recovery state into another organization.
- OWNER recovery controls must remain mounted only on Planos and only when eligible.
- A transition from restricted mode to `FULL` must restore normal module rendering and data loads.

---

### Task 1: Reuse the existing Dashboard shell for restricted access

**Files:**
- Modify: `src/components/Dashboard.tsx`
- Modify: `src/components/RestrictedDashboard.tsx`
- Test: `tests/dashboard-expired-layout.test.ts`

- [x] Add failing tests for role-filtered original sidebar, blocked-tab navigation, hidden seller Plans/checkout, restricted placeholder copy, and `FULL` routing.
- [x] Run the focused test and confirm it fails on the separate SELLER screen / missing shared-shell behavior.
- [x] Add restricted mode to `DashboardExperience`, mark its existing permitted nav items locked, keep OWNER Planos navigable, and render only a safe placeholder or authorized recovery selector in its content area.
- [x] Gate event-stream and overview-loading effects and operational child/modal rendering while restricted.
- [x] Run focused access/layout and recovery tests; confirm all pass.

### Task 2: Verify behavior and preserve unrelated failures

**Files:**
- Test: existing recovery/access tests and full suite.

- [x] Run focused tests, `npm run typecheck`, and `npm run build`.
- [x] Run the full test suite and report any failures separately from this change.
- [x] Inspect `git diff --check` and `git status`; preserve all unrelated local changes and do not commit, push, or deploy.
