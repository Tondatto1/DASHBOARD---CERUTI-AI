# CRM 1.0 Evolution Implementation Plan

> **For agentic workers:** Implement each phase natively with tests before code. Preserve the current integrated CRM and existing uncommitted work.

**Goal:** Bring the active CRM closer to the supplied design while retaining real API persistence, authorization, and tenant isolation.

**Architecture:** `Dashboard` keeps session and selected organization. `CRMServerView` remains the integration owner and uses `createCrmClient`; focused components own form state and presentation. Mutations use real IDs, idempotency headers, and expected versions where the API requires them.

**Tech Stack:** React 19, TypeScript, Vite, Tailwind 4, node:test, Playwright QA fixtures.

**Spec:** User request of 2026-10-30, “Evolução do CRM 1.0 — Ceruti Dashboard”.

## Global Constraints

- Frontend only; no production, migrations, or contract changes.
- Never substitute `CRMServerView` with `CRMView` or `INITIAL_DEALS`.
- Preserve OWNER/SELLER permissions, selected organization, real events, decimal precision, and the separate OPEN/WON/LOST transition routes.
- Staging mutations require an explicitly authorized QA organization; a local test alone does not prove persistence.
- The designer's prototype code and two image links arrived in chat after the initial audit. The active frontend remains `CRMServerView`; prototype code is visual reference only. The two images show compact CRM boards from other products and were inspected in the in-app browser. An authenticated visual comparison against Ceruti staging remains pending.

## Audit matrix

| Functionality | Current state | Owner | Endpoint | Proposed change | Risk/dependency |
| --- | --- | --- | --- | --- | --- |
| Create deal | API connected, basic form, no quick customer/farm create, technical decimal | `CRMServerView` | `POST /dashboard/crm/deals` | Focused modal with customer/farm creation and BRL entry | Validate actual payload and permissions in QA |
| Customers and farms | List/create/edit exists in Clients tab; first page used in deal form | `CRMServerView`, `createCrmClient` | `GET/POST /dashboard/crm/customers`, `GET/POST /dashboard/crm/customers/:id/farms` | Search independently in composer; keep relationship by returned ID | Pagination, race on selection, OWNER creation rule |
| Details/edit | Single dialog mixes display and forms; real events loaded | `DealDialog` | `GET/PATCH /deals/:id`, `GET /deals/:id/events` | Separate read and edit modes; keep event cursor | Version conflicts, incomplete customer/contact data |
| Move/close/reopen | Separate API calls with version; accessible select | `DealDialog`, `StageColumn` | `/movements`, `/close`, `/reopen`, `/win-corrections` | Retain explicit actions and error recovery | SELLER vs OWNER authorization |
| Kanban | Fixed five-column grid, sparse cards, first 100 deals | `StageColumn` | `GET /deals`, `POST /movements` | Horizontal board, readable cards, real metadata only | Page totals cannot use loaded page when cursor exists |
| Tags | CRUD and ID association exist, sparse modal | `CRMServerView`, `TagEditor` | `/tags`, `/deals/:id/tags` | Refine modal and counts from authoritative API if available | No tag-count endpoint evident; avoid page-only totals |
| Stages | OWNER CRUD/reorder/deactivate with explicit replacement exists | `StageConfiguration` | `/pipelines/:id/stages`, `/stages/:id`, `/stages/order`, `/deactivate` | Improve modal and confirm migration | Live count requires server aggregate |
| Executive metrics | Real commercial, salesperson, pipeline summary endpoints | `CommercialPanel` | `/metrics/commercial`, `/metrics/salespeople`, `/metrics/pipeline-summary` | Match composition and explain unavailable metrics | Period filters limited by API; do not derive from paged deals |
| Session/roles | Dashboard gates capability and remounts by org ID | `Dashboard`, `crmViewAccess` | `/dashboard/session`, all CRM calls | Preserve | Live refresh/tenant QA required |
| Styling/responsive | Tailwind token `#00a83e`, Inter; CRM dialogs use fixed max height | CRM components, `src/index.css` | None | Responsive overflow, focus, Escape, reduced motion | Designer assets unavailable locally |

## Tasks

### Task 1: New deal and linked records

**Files:** `src/components/crm/CRMNewDealServerModal.tsx`, `src/dashboard/crm/money.ts`, `src/components/crm/CRMServerView.tsx`, `tests/crm-money.test.ts`.

- [x] Test pt-BR monetary conversion, invalid input, and precision without floating point.
- [x] Implement formatter/parser and run focused tests.
- [x] Add controlled composer: independently search customers, page results, create customer/farm using returned IDs, reset farm when customer changes, preserve draft, and block duplicate submission.
- [x] Wire to the current API client and reload server deals after success.
- [ ] Run full tests, typecheck, build, and QA persistence flow when authorized fixture is available.

### Task 2: Details and editing

**Files:** `src/components/crm/CRMServerView.tsx`, focused detail/edit components, `tests/crm-view.test.ts`.

- [x] Test view-only rendering; permission enforcement remains covered by current guards and requires authenticated OWNER/SELLER QA.
- [x] Keep real event pagination, versioned save, movement, close, reopen, and correction routes separate.
- [ ] Verify refresh and conflicts in QA.

### Task 3: Kanban

**Files:** `src/components/crm/CRMServerView.tsx`, focused card/column components, `tests/crm-view.test.ts`.

- [x] Test accessible card content from actual record fields and fallback behavior.
- [x] Implement horizontal responsive columns, stage aggregate from API, action buttons, and persisted movement with select fallback.

### Task 4: Tags and stages

**Files:** `src/components/crm/CRMServerView.tsx`, modal components, `tests/crm-api.test.ts`.

- [ ] Preserve real tag IDs and optimistic versions.
- [ ] Refine OWNER administration, explicit destructive confirmation, and server-supported colors.
- [ ] Show count only from an authoritative endpoint or an explicitly complete dataset.

The current integrated client already performs tag CRUD and association by ID, and stage mutations carry expected versions. The administration UI now shows server stage counts where available. A global tag usage count has no dedicated endpoint in the audited client, so the UI explains its absence rather than counting one page.

### Task 5: Executive panel

**Files:** `src/components/crm/CRMServerView.tsx`, metrics presentation component, `tests/crm-view.test.ts`.

- [ ] Map API aggregates to requested metrics, marking unsupported dimensions unavailable.
- [ ] Verify WON classification and avoid revenue received wording.

The panel now maps the available commercial and pipeline aggregates, keeps partial results when an unrelated metric endpoint fails, and discards stale period responses. The active consultant count and priority/responsible aggregate filters remain API dependencies. Authenticated QA is still required for live metric verification.

### Task 6: Responsive QA

**Files:** CRM components and `e2e/crm/crm.spec.mjs`.

- [ ] Verify 1920/1440/1280/768/390 widths, 768px height, keyboard focus, Escape, and reduced motion.
- [ ] Run authenticated QA E2E only against explicitly authorized disposable data and verify persisted state after reload.

## Review Focus

- Decimal commas and thousands separators must not change the amount submitted.
- A farm response from a previous customer selection must not become selectable for the current customer.
- A failed create must retain the entire draft and permit retry with a fresh idempotency key.
- Moving into a final-looking stage must leave `outcome=OPEN` until `/close` succeeds.
- Cursor-based deal pages must not be treated as complete totals.
