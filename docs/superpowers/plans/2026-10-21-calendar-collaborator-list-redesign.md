# Calendar Collaborator List Redesign Implementation Plan

> **For agentic workers:** Follow the task sequence below and verify each focused change before continuing.

**Goal:** Improve Calendar collaborator rows and filters while preserving expansion, permissions, sync feedback, and the current full-width page.

**Architecture:** Keep the API contract unchanged. Pass connection collections to the row presentation, render provider status separately from the last successful sync, and retain the existing single current connection for current actions. Use the existing responsive layout and shared toast/modal components.

**Tech Stack:** React, TypeScript, Tailwind CSS, Node test runner, Vite.

**Spec:** Calendar collaborator list UX/UI redesign request from 2026-10-21.

## Global Constraints

- Keep the Calendar page full-width and do not add dependencies.
- Preserve real connection and sync states, counts, OAuth, agenda, filters, toasts, modal, and permissions.
- Keep sync queue and progress messages in toast feedback; allow only the existing compact “Atualizando...” status in a row.
- No API, Agent Campo, billing, or identity changes; no commit, push, or deploy.
- Preserve unrelated dirty worktree changes.

## Review Focus

- Multiple connection DTOs for one collaborator remain visible without replacing each other in the row.
- A connected provider remains distinct from its last successful synchronization time and a failed latest attempt.
- “Sem conexão ativa” includes no connection and reconnect-required states, preserving the current filter count.
- Only the authenticated collaborator retains connect, sync, and disconnect actions.
- Names, phone numbers, connection labels, and row controls wrap at 320px and do not collide with expansion.

## Files and Responsibilities

- `src/components/calendar/CalendarMemberRow.tsx`: compose identity, connection summary, actions, and agenda expansion.
- `src/components/calendar/CalendarConnectionSummary.tsx`: reusable provider/status chips, sync detail, and neutral empty state for a collection of connections.
- `src/components/calendar/CalendarTeamFilters.tsx`: responsive search and neutral filter terminology.
- `src/components/calendar/CalendarSummaryCards.tsx`: clarify the no-calendar count label without changing its value.
- `src/components/CalendarView.tsx`: preserve all connections by membership/provider and choose the existing current connection for actions.
- `src/index.css`: add a short reduced-motion-aware entrance for the expanded agenda panel.
- `tests/calendar-connection-summary.test.ts`, `tests/calendar-member-row.test.ts`, `tests/calendar-team-filters.test.ts`, `tests/calendar-view.test.ts`: cover multi-provider display, row/action hierarchy, labels/counts, and existing permissions.

## Incremental Tasks

1. Add failing presentation tests for multiple provider chips, separated sync state, the neutral empty state, and the new filter labels.
2. Add `CalendarConnectionSummary` to render every connection with status separate from last-success time and compact sync failure/progress detail.
3. Refine `CalendarMemberRow` into identity, connection-summary, and action/expansion groups with responsive wrapping and a neutral no-calendar state.
4. Preserve per-membership connection arrays in `CalendarView`; derive connection and missing-connection counts without changing the current rules or action permissions.
5. Rename visible filter and summary labels while keeping filter ids and displayed counts unchanged.
6. Add reduced-motion-aware expansion entry and run focused Calendar tests, build, viewport review, and `git diff --check`.

## Acceptance Criteria

- Identity, connection status, and actions read as distinct groups at wide and narrow viewports.
- A provider chip says “Conectado” only from the API connection status; sync time remains separate.
- All returned connections for a collaborator can render in the left connection area.
- Missing calendar has explanatory neutral copy; other collaborators never see connect controls.
- The expanded agenda, navigation, event details, and disconnect dialog remain available.
- Search/filter behavior and all counts retain their existing semantics.
- No unrelated files are staged or modified intentionally; no commit, push, or deploy.
