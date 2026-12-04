# CRM 1.0 UX Corrections Implementation Plan

> **For agentic workers:** Implement natively with tests before behavior changes. Preserve the integrated CRM and current uncommitted work.

**Goal:** Repair customer editing and deliver Pipeline/Painel navigation, an executive panel, a commercial list, a timeline Gantt, and organization-wide read filters.

**Architecture:** Keep `CRMServerView` as the session-scoped integration owner. Isolate list, timeline, and executive presentation in focused components; use existing API aggregates for panel totals and paged real records for per-consultant open workloads. Keep all mutations in existing versioned/idempotent handlers.

**Tech Stack:** React 19, TypeScript, Vite, Tailwind, Lucide, node:test.

**Spec:** User request of 2026-11-03, “CRM 1.0 — Correção dos fluxos e fidelidade ao design”. The requested fourth/sixth/eighth designer images are not present in the current attachments; visual work follows the written composition and existing Ceruti tokens until those references arrive.

## Global Constraints

- Frontend only. No backend edits, deployment, merge, production credentials, or mock replacement.
- Preserve OWNER/SELLER read scope, current organization, optimistic versions, and `Idempotency-Key`.
- Distinguish `OPEN`, `WON`, and `LOST`; stage names do not establish revenue.
- API list records omit farm and tags; full detail is available for non-archived records. Enrich only the current loaded page with bounded concurrency and per-version cache when needed.
- The executive API supplies organization-wide open and won aggregates, pipeline stage aggregates, and won amounts by credited seller. Open workload by seller needs complete paged `OPEN` records.
- `createdAt` is the actual creation timestamp; `expectedCloseOn` is a forecast date. Gantt bars must state both meanings and appear only when both dates form a valid interval.

## Review Focus

- Enter in customer search must not submit the edit form.
- Parent data refresh must not remount or reset an unsaved edit.
- Switching a customer must clear only an incompatible farm and explain why.
- Seller can read organization deals and filter by real membership ID, but cannot mutate another seller's deal.
- Pagination and filter changes must not mix old and new organization or owner results.

---

### Task 1: Customer flow

**Files:** `CRMServerDealDetailModal.tsx`, `CRMNewDealServerModal.tsx`, `CRMServerView.tsx`, focused tests.

- [ ] Test edit-mode preservation and farm compatibility.
- [ ] Repair focus and form-submit lifecycle; make search results visible and retain draft.
- [ ] Verify create/patch and refresh callbacks use returned IDs and versions.

### Task 2: Navigation and owner visibility

**Files:** `CRMServerView.tsx`, `CRMServerToolbar.tsx`, tests.

- [ ] Test Pipeline/Painel top navigation and secondary actions.
- [ ] Expose Toda a equipe, Minha carteira and real team memberships to OWNER and SELLER.
- [ ] Keep backend authorization for mutations unchanged.

### Task 3: Executive panel

**Files:** `CRMExecutivePanel.tsx`, `commercial-loader.ts` or a focused roster loader, tests.

- [ ] Test mapping of API metrics and missing data states.
- [ ] Render four cards, stage volume distribution, and consultant workloads from complete data.

### Task 4: List and Gantt

**Files:** `CRMServerListView.tsx`, `CRMServerGanttView.tsx`, `crm/timeline.ts`, tests.

- [ ] Test table fields and permissions using real record DTOs.
- [ ] Test date interval and milestone geometry without inventing dates.
- [ ] Add view-only detail enrichment with bounded requests and cache.

### Task 5: Verification

- [ ] Run focused and full tests, typecheck, build, and diff check.
- [ ] Inspect at 1920/1440/1280/768/390 when a visual/authenticated fixture is available.
- [ ] Run authenticated disposable staging E2E only when credentials and org are explicitly configured.
