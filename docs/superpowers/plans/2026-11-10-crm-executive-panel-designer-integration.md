# CRM Executive Panel Designer Integration Plan

> **For agentic workers:** Implement natively in the current Dashboard checkout. Do not create commits, push, merge, deploy, or discard existing local changes.

**Goal:** Align the CRM metrics tab with the designer reference while keeping every displayed value sourced from CRM API responses or deterministic calculations over real API records.

**Architecture:** Keep `CRMServerView` as the owner of selected organization, pipeline, date period, API requests, and mutation refreshes. Refine the existing `CRMExecutivePanel` and its pure metric helpers; do not replace its API-backed loader or alter other CRM tabs.

**Tech Stack:** React, TypeScript, Tailwind CSS, native SVG/CSS charts, Node test runner with `tsx`.

**Spec:** User request in this conversation and attached `CRMMetricsTab.tsx` plus screenshots.

## Global Constraints

- Use real CRM API aggregates and records only; no invented goals, data, or percentages.
- Preserve selected organization, pipeline, date range, permissions, mutation refresh, and current API contracts.
- Use `outcome === "WON"` / official API aggregates for won deals; never infer won status from a stage name.
- Keep charts and derived metrics within the same priority-filter scope; distinguish open pipeline from period wins.
- Do not modify unrelated CRM tabs or make commits, pushes, merges, or deploys.

## Review Focus

- Empty or unavailable API data must not render fabricated zero-value charts or progress.
- Null and high-precision decimal amounts must remain safe and use exact integer money arithmetic.
- URGENT and HIGH must map consistently to the designer's high-priority filter and distribution.
- Same-name consultants must remain separate through membership IDs; missing owners must not create fake people.
- Changing organization, pipeline, period, or priority must not retain stale or mismatched aggregates.

---

### Task 1: Lock metric behavior with regression tests

**Files:**
- Modify: `tests/crm-metrics-panel.test.ts`
- Modify: `tests/crm-executive-and-timeline.test.ts`

**Interfaces:** Exercise the existing helpers in `src/dashboard/crm/executive.ts` and the existing `CRMExecutivePanel` render boundary.

- [x] Add failing cases for priority grouping, stage/pipeline scope, exact average/min/max with null values, same-name owner IDs, and official WON-only revenue display.
- [x] Run the focused tests and verify they fail for the current behavior.

### Task 2: Integrate designer charts with real scoped data

**Files:**
- Modify: `src/dashboard/crm/executive.ts`
- Modify: `src/components/crm/CRMExecutivePanel.tsx`

**Interfaces:** Keep current props and endpoint-derived values. Add only pure derivations needed for priority distributions and chart scale.

- [x] Use the same filtered OPEN records for priority distribution, per-stage area chart, mean-ticket bars, and owner workload.
- [x] Aggregate URGENT and HIGH as high priority; retain NORMAL as medium and LOW as low.
- [x] Scale the mean line from the actual filtered mean and maximum; make stage values explicitly non-temporal.
- [x] Keep won values sourced from official commercial aggregates and use neutral progress when no configured target exists.
- [x] Match the designer's header, KPI hierarchy, card arrangement, stage rows, consultant list, green accent, and responsive spacing.

### Task 3: Verify CRM integration and quality

**Files:**
- No API or unrelated tab changes.

- [x] Run focused metric, filter, money, and CRM API tests.
- [x] Run typecheck and production build; record unrelated local failures distinctly. Build passed; typecheck has one unrelated pre-existing test error (`canManageTags` missing in `tests/crm-new-deal-modal.test.ts`).
- [x] Review responsive layout and ensure loading, empty, and error states remain legible.
- [x] Confirm the organization/pipeline/period and mutation refresh flow remains owned by `CRMServerView`.
