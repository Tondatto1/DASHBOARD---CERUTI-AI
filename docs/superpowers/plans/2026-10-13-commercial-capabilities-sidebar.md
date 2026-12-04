# Commercial Capabilities Sidebar Implementation Plan

> **For agentic workers:** This plan is being executed natively in the current session as requested.

**Goal:** Consume organization-scoped plan and capability data from `/dashboard/session` and show commercial feature access in desktop and mobile navigation.

**Architecture:** Model the backend contract in `src/auth/api.ts`, normalize missing or unknown plan data safely, and isolate feature labels/access messaging in a pure Dashboard helper. Render the same commercial navigation state in both sidebars and retain the existing tab content and unrelated access flows.

**Tech Stack:** React, TypeScript, lucide-react, Node test runner, Vite.

**Spec:** User request in this task.

## Global Constraints

- Capability booleans from `/dashboard/session` are the only authority for the gated features.
- Monthly includes Overview, Team, Monitoring; Semiannual adds Automatic Scheduling; Annual adds Intelligent CRM.
- Training/EAD and finance/OWNER/SELLER behavior remain independent.
- Do not add Calendar or CRM pages or endpoints; do not change authentication, refresh, or organization selection.
- Do not commit, push, or deploy.

## Review Focus

- Unknown/null plan must not grant Calendar or CRM; check a null plan with both feature capabilities false.
- Missing session/capability values must not reuse previous organization permissions; check API normalization and organization-scoped remount.
- A locked item must remain discoverable and explain its required tier in collapsed, expanded, and mobile sidebars.
- Existing base navigation and Training/EAD remain available independent of commercial feature flags.

### Task 1: Session contract and feature navigation behavior

**Files:** Modify `src/auth/api.ts`; create `src/dashboard/commercial-features.ts`; test `tests/auth-api.test.ts` and create `tests/commercial-features.test.ts`.

- [x] Add failing tests for the three capability combinations, null/unknown plan, missing capability fields, and the plan-specific lock message.
- [x] Run the focused tests and verify they fail because the session drops plan/capabilities and the helper is absent.
- [x] Add backend-shaped types and safe parsing; implement a pure helper driven by capability booleans.
- [x] Re-run focused tests and then the full suite; 210 of 211 tests pass, with one unrelated pre-existing Team UI assertion failing.

### Task 2: Desktop/mobile sidebar

**Files:** Modify `src/components/Dashboard.tsx`; test using the focused helper tests and application checks.

- [x] Add locked/unlocked items in desktop collapsed/expanded and mobile sidebars with accessible lock labels and subtle styling.
- [x] Show a brief upgrade message on locked clicks, navigate only when the returned capability allows it, and key Dashboard by organization ID to reset tab-local state on a new organization.
- [x] Keep existing tabs and Training/EAD untouched.

### Task 3: Verification

- [x] Run `npm test`, `npm run typecheck`, `npm run build`, and `git diff --check`.
- [x] Inspect final diff; report the pre-existing worktree changes and unrelated failing Team UI assertion separately.
