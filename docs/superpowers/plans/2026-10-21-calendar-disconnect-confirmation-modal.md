# Calendar Disconnect Confirmation Modal Implementation Plan

> **For agentic workers:** Follow this plan task by task; each task has a focused verification command.

**Goal:** Replace the inline Calendar disconnect prompt with an accessible confirmation modal and provider-aware feedback.

**Architecture:** Reuse `DashboardModal` and `DashboardToast`. Store the exact connection selected from the action menu, send its provider to the API, and keep request failures inside the open modal. Clear the local agenda after the API confirms success.

**Tech Stack:** React, TypeScript, existing Dashboard modal and toast components, Node test runner.

**Spec:** Calendar disconnect confirmation request from 2026-10-21.

## Global Constraints

- Preserve OAuth, Calendar sync, events, permissions, and the existing disconnect route for older clients.
- Do not add dependencies, commit, push, or deploy. The provider-scope API change is justified because the existing DELETE updates every connection for a membership.
- Mention that synced Calendar events are removed from the Dashboard by source deletion; do not imply provider-side events are deleted.
- Recognize both Google Calendar and Microsoft Outlook in copy; the provider-filtered API operation must affect only the selected provider.
- When disconnecting, disable duplicate actions and keep the dialog open on failure; close only after the API confirms `disconnected: true`.
- Success toast uses the existing 4.5 second lifetime.

## Files and Responsibilities

- `src/calendar/api.ts`: validate the disconnect result instead of treating `disconnected: false` as success.
- `Ceruti_API-dashboard-mvp/src/modules/calendar/adapters/http/calendar.routes.ts`, `usecases/calendar.service.ts`, and `repository/calendar.repository.ts`: accept an optional provider scope; keep the existing membership-wide behavior for older clients and filter scoped deletes.
- `src/components/CalendarView.tsx`: own selected connection, guard the single disconnect request, update connection/agenda state, and show result feedback.
- `src/components/calendar/CalendarConnectionActions.tsx`: return the selected connection from “Mais ações”; remove inline confirmation controls.
- `src/components/calendar/CalendarActionMenu.tsx`: restore focus to the trigger before opening a modal from the menu.
- `src/components/calendar/CalendarMemberRow.tsx`: pass the provider-specific selected connection callback.
- `src/components/calendar/CalendarDisconnectDialog.tsx`: central, provider-aware confirmation content, progress, and contextual error.
- `tests/calendar-api.test.ts`: verify true and false disconnect response handling.
- `Ceruti_API-dashboard-mvp/tests/calendar.routes.test.ts`: verify provider scope reaches the disconnect use case.
- `Ceruti_API-dashboard-mvp/tests/calendar.disconnect.repository.test.ts`: verify the repository predicate and selected provider parameter.
- `tests/calendar-view.test.ts`: verify modal integration and absence of inline confirmation.

## Review Focus

- The API reports `disconnected: false`; the frontend must keep the modal open and not show success.
- The user presses Escape or clicks the backdrop during the request; neither may dismiss the modal.
- A Google account email is missing; provider/account copy must remain understandable without inventing an address.
- A disconnected source had synced events; copy must describe local Dashboard removal without suggesting provider-side deletion.
- Current schema still has one connection per membership; enabling simultaneous connections later also requires schema and connection-list/UI support.

## Incremental Tasks

1. Add focused failing tests for false disconnect responses, modal integration, and removal of inline confirmation; run only those test names to confirm the expected failure.
2. Validate `disconnected: true` in the existing API wrapper and throw a contextual API error for a false result.
3. Replace the row-level confirmation with `CalendarDisconnectDialog` using `DashboardModal`, provider/account identification, truthful event copy, initial focus, focus return, Escape cancel, and guarded backdrop close while busy.
4. On confirmation, guard duplicate requests, keep the modal open and show contextual errors on failure, and on success clear selected connection/agenda state and show a provider-specific success toast.
5. Run the focused Calendar tests, Dashboard build, and `git diff --check`; do not stage or commit.

## Acceptance Criteria

- “Desconectar” in “Mais ações” opens a centered accessible dialog identifying provider and account.
- The dialog says Dashboard events synced from this source are removed locally, while provider events are unaffected.
- Cancel/Escape close while idle and focus returns to the action; Tab stays within the modal.
- While a request is in flight, controls are disabled and Escape/backdrop cannot dismiss the dialog.
- A confirmed success closes the dialog, refreshes local connection/agenda state, and shows a 4.5 second provider-specific toast.
- API errors and `disconnected: false` keep the dialog open, preserve the connection, show an inline contextual error, and permit retry.
- The frontend sends the selected provider and the repository filters the mutation by it. The current unique index still allows only one connection per membership; enabling simultaneous connections later requires schema and connection-list/UI support.
- No commit, push, or deploy.
