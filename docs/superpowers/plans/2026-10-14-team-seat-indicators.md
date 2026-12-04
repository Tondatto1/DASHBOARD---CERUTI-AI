# Team Seat Indicators Implementation Plan

> **For agentic workers:** Implement natively in this session, task by task. Keep the existing Team list, mutation flow, and API contracts intact.

**Goal:** Show backend-reported occupied, contracted, and available seats separately from active collaborators, with an accurate organization-wide pending-revocation count.

**Architecture:** Keep seat capacity and active collaborator totals from existing API aggregates. Fetch all pages from the existing team-members endpoint only to count `REVOKE_PENDING`; never derive occupied seats from those rows. Put copy and pluralization in a small tested presentation helper and refresh metrics through the existing team/overview invalidation flow.

**Tech Stack:** React, TypeScript, Node test runner (`tsx`), existing dashboard cache and API clients.

**Spec:** User request in this conversation, “Corrigir indicadores de vagas e colaboradores — Ceruti Dashboard”.

## Global Constraints

- Frontend repository only; no backend, database, endpoint, contract, deployment, commit, or push changes.
- Preserve the current Team list behavior, including suspended members whose revocation is pending.
- Keep loading and API errors explicit; do not fabricate metric values.
- Preserve the current responsive layout and accessible status announcements.

## Review Focus

- Occupied and available seats must come from the existing billing summary aggregate.
- Active collaborators must come from the existing overview aggregate.
- Count pending revocations across all pages, not only the visible page.
- `RESERVED`, `PROVISIONING`, `ACTIVE`, `SUSPENDED`, `CHANGE_PENDING`, and `REVOKE_PENDING` consume seats per the API domain; `REVOKED`, `FAILED`, and `CHANGE_SUPERSEDED` do not. The UI must not reimplement that seat policy.
- Team and overview invalidation after mutations must refresh displayed metrics.

## Tasks

1. [x] Add focused presentation tests for occupied/contracted counts, active and pending-revocation copy, singular/plural messages, and zero-seat messaging with/without pending revocations. Run these tests and capture the expected RED result.
2. [x] Reuse the existing all-page loader and add a tested presentation helper for pending-revocation counts.
3. [x] Update `TeamAccessPanel` to render backend metrics, retain the available-seat card and unavailable-seat notice, show pending-specific explanation only when pending count is known and nonzero, and reload metrics through existing invalidation subscriptions.
4. [x] Run the focused Team tests, full tests, typecheck, lint, build, and `git diff --check`; inspect the final diff to ensure unrelated local edits remain untouched.
