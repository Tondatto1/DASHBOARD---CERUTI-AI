# CRM Import Wizard UX Implementation Plan

> **For agentic workers:** Implement natively in this session; the user explicitly requested the redesign, regression tests, and build.

**Goal:** Replace the long CRM import form with an accessible four-step CSV/XLSX wizard while preserving the existing API contract and safe execution behavior.

**Architecture:** Keep the API client and server parsing unchanged. Add pure flow helpers for scoped mappings, localized review labels, bulk choice expansion, and navigation; build the wizard UI from those helpers with sticky header/footer and a scrollable step body.

**Tech Stack:** React, TypeScript, existing Tailwind utility styles, Node test runner with tsx.

**Spec:** User request in the current Codex conversation.

## Global Constraints

- Preserve API endpoints and request/response contracts.
- Do not alter the backend, add UI libraries, or invent import capabilities.
- Keep per-row contract decisions, same-row relationship rules, explicit confirmation, and immutable execute retries.
- Do not add UPDATE, name-based merge, or cross-row dependencies.
- Do not commit, push, merge, or deploy.

## Review Focus

- `External ID` remains a separate optional identity control and never becomes a commercial field mapping.
- A primary entity filters suggestions but preserves required related entities supported by schema.
- Bulk decisions expand to exactly one contract choice per eligible row and entity.
- Conflicts and invalid records remain visible and cannot be classified as valid or executed without resolution.
- Uncertain execute retries retain the same immutable payload and idempotency key.

---

### Task 1: Flow helpers and regressions

**Files:** `src/dashboard/crm/import-flow.ts`, `tests/crm-import-flow.test.ts`.

- [x] Test stage navigation, entity-context mapping, external-ID separation, localized statuses, row-eligibility summaries, and bulk action expansion.
- [x] Verify the new focused cases fail for the missing behavior.
- [x] Implement helpers without changing request contracts.
- [x] Run focused flow tests.

### Task 2: Four-step wizard UI

**Files:** `src/components/crm/CRMServerImportWizard.tsx`.

- [x] Render File, Columns, Review, and Confirmation steps with Back/Continue controls.
- [x] Keep modal header/footer fixed and the step content independently scrollable.
- [x] Limit column suggestions by the selected primary entity while retaining schema-required relationship fields.
- [x] Present row and mapping issues in Portuguese, support safe bulk decisions, and keep individual conflict controls.
- [x] Require an explicit confirmation and preserve execute retry snapshots.

### Task 3: Verification and local QA handoff

- [x] Run `node --import tsx --test tests/crm-import-flow.test.ts tests/crm-import-api.test.ts tests/crm-import-wizard.test.ts`.
- [x] Run `npm.cmd run build`.
- [x] Report unrelated suite/typecheck state separately and give a local frontend validation route.
