# Dashboard Loading States Implementation Plan

> **For agentic workers:** Native implementation in this task; use TDD and do not commit.

**Goal:** Add a brief initial Ceruti brand transition plus accessible, layout-stable skeletons for API-backed Dashboard data.

**Architecture:** Keep authentication/session and API request lifecycles as the source of truth. Add a small pure presentation-state helper for the initial-only brand loader and pending-data retention, then render shared CSS skeleton primitives in Overview, Team, and only genuinely async Plans sections. Respect reduced motion and existing error states.

**Tech Stack:** React, TypeScript, Tailwind CSS, Node test runner via `npm test`, Vite.

**Spec:** User request in this task.

## Global Constraints

- Do not change API contracts, proxy, VPS, production, or external services.
- Do not use artificial minimum delays or fabricated API data.
- Preserve current error states, search races, and real Team integration.
- Do not commit, push, or create a PR.
- Preserve visible keyboard focus and disable continuous shimmer under `prefers-reduced-motion`.

## Review Focus

- Initial auth/session errors must exit the brand loader and show current error/login routes.
- Subsequent tab, search, mutation, and period changes must not show the initial brand loader again.
- Team search must retain loaded rows while a newer request is pending.
- API failures must render existing retry/error UI, not skeletons indefinitely.
- Static Plans content must not be represented as loading.

### Task 1: Loading presentation state and shared skeletons

**Files:** Create `src/dashboard/loading-presentation.ts`, `tests/loading-presentation.test.ts`; modify `src/index.css`.

- [x] Test initial-only brand loader visibility, retention of ready Team results during search, and reduced-motion animation policy; observe RED.
- [x] Implement the minimum pure state helpers and shared shimmer/skeleton styles.
- [x] Run focused test and confirm GREEN.

### Task 2: Initial brand transition and real-data areas

**Files:** Modify `src/App.tsx`, `src/components/Dashboard.tsx`, `src/components/TeamAccessPanel.tsx`, `src/components/Overview.tsx`, and inspect `src/components/PlansView.tsx` before changing it.

- [x] Render the brand loader only while initial session plus first minimum Overview request is unresolved, with existing terminal routes on error.
- [x] Replace Team loading placeholder with stable capacity/search/table/mobile-card skeletons and `aria-busy`; preserve rows for search refresh.
- [x] Replace Overview loading placeholder with capacity/usage/plans card skeletons.
- [x] Add Plans skeleton only if a real API-dependent loading state exists; do not turn static plan UI into a fake loader.
- [x] Add/adjust focused behavior tests before each production change and observe RED.
- [x] Run focused tests and confirm GREEN.

### Task 3: Full verification

- [x] Run the full local test launcher, `npm run typecheck`, `npm run build`, and `git diff --check` (fall back to local binaries if the global npm shim is unavailable).
- [x] Review final diff and working tree, preserve pre-existing work, and report results without creating a commit.
