# CRM Dynamic Import Implementation Plan

> **For agentic workers:** Native implementation in this session, following the user's explicit request.

**Goal:** Add a tenant-scoped CSV/XLSX import wizard to the API-backed CRM with server analysis, preview, explicit per-entity decisions, confirmed execution, and retry-safe idempotency.

**Architecture:** Keep authenticated requests in a focused import client using the existing `request` helper. Add a server import mode to the existing `CRMImportExportModal` and connect it to the server CRM toolbar; keep its legacy local mode intact. Keep file parsing and all write decisions on the backend.

**Tech Stack:** React, TypeScript, existing fetch/auth helper, multipart `FormData`, Node test runner with `tsx`.

**Spec:** User request in the current Codex conversation; backend contract `docs/crm-dynamic-import.md` from the import-core and import-execution API checkouts.

## Global Constraints

- Execution accepts at most 25 data rows, 1 MiB, and 10 seconds.
- Execution supports only `CREATE`, `LINK_EXISTING`, and `SKIP`; updates and merge-by-name are unsupported.
- Execute must resend the file and exact selected worksheet, mapping, choices, namespace, `confirmed=true`, and stable `Idempotency-Key`.
- Retry after an uncertain result must reuse the exact immutable request and key.
- Do not execute automatically after preview; preview data is never accepted as write confirmation.
- Preserve local changes; do not commit, push, merge, deploy, or import real customer data.

## Review Focus

- Switching organizations while the modal is open must not send an old file under the new organization; integration uses the selected CRM client and request lifecycle.
- Multi-sheet XLSX analysis must require a server-returned worksheet selection before preview or execution.
- A network failure after server commit must leave an exact retry available with the same key.
- Invalid rows, duplicate header mappings, and unresolved `LINK_EXISTING` targets must not be reported as successful execution.
- The backend may return only contract-listed errors; UI messages must also handle generic/network/5xx failures without claiming success.

---

### Task 1: Authenticated import API and contract types

**Files:** Create `src/dashboard/crm/imports.ts`; create `tests/crm-import-api.test.ts`.

- [x] Write failing tests for tenant header, multipart requests, execute confirmation/key, and retry request identity.
- [x] Run `node --import tsx --test tests/crm-import-api.test.ts` and confirm expected failures.
- [x] Implement schema/analyze/preview/execute with the shared authenticated `request` helper and explicit typed contract.
- [x] Run focused tests (12/12 passing across the import API and flow tests).

### Task 2: Import wizard in existing CRM modal

**Files:** Modify `src/components/crm/CRMImportExportModal.tsx`; create `src/dashboard/crm/import-flow.ts`; create `tests/crm-import-flow.test.ts`.

- [x] Test file type/size/row limits, mapping serialization, per-entity decisions, and retry snapshot behavior.
- [x] Implement dynamic field mapping, sheet selection, row issues, explicit choices, confirmation, and outcomes in server mode while preserving the legacy modal mode.
- [x] Run focused tests.

### Task 3: CRM navigation integration and verification

**Files:** Modify `src/components/crm/CRMServerView.tsx`, `src/components/crm/CRMServerToolbar.tsx`, tests, and `docs/crm-1-0-ux-api-limits.md`.

- [x] Replace the unavailable-import notice with the modal opened from the server CRM toolbar.
- [x] Refresh current CRM data only after execute success and only while the same client/organization remains selected.
- [x] Run relevant tests, typecheck, lint, and build; report 428/434 full-suite tests passing (six unrelated existing failures), the pre-existing typecheck error, and the staging verification status separately from local verification.

