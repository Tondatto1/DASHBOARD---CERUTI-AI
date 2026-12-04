# CRM Pipeline UX Implementation Plan

> **For agentic workers:** Implement natively in the current session, using the existing CRM components and local-only state.

**Goal:** Simplify the CRM pipeline toolbar, filters, and Kanban cards while retaining existing local CRM behavior and visual identity.

**Architecture:** Keep CRM state and filtering in `CRMView`; make `CRMFilterBar` own accessible toolbar/filter popovers; keep card interactions and stage summaries in `CRMKanbanView`. Add a small reusable activity presentation contract that remains unused until the data model supports activities.

**Tech Stack:** React, TypeScript, Tailwind utility classes, Lucide, existing motion components.

**Spec:** User request, “CERUTI DASHBOARD — CRM 1.0: Etapa 1: Refatoração de UX/UI — Funil & Pipeline”.

## Global Constraints

- Frontend/local state only; no backend, database, migrations, integrations, or Agent communication.
- Preserve existing unrelated worktree changes; retain the pre-existing Kanban responsive width edit.
- Keep CRM probability in the model and deal detail modal; omit it from compact cards.
- Do not display activity states until a deal activity field exists.
- Keep Gantt implementation but remove it from the operational selector.

## Files

- `src/components/CRMView.tsx`: pipeline label, view state, active filter chips, and existing modal/action wiring.
- `src/components/crm/CRMFilterBar.tsx`: compact toolbar, accessible filters and overflow menus.
- `src/components/crm/CRMKanbanView.tsx`: compact cards and clearer stage summaries.
- `src/components/crm/CRMActionMenu.tsx`: reusable outside-click/Escape dismissible action menu.
- `src/components/crm/CRMActivityStatus.tsx`: reusable presentation-only future activity component, not currently rendered.

## Tasks

- [ ] Replace always-visible filter controls with an immediate-apply filters popover and individually removable active filter chips.
- [ ] Keep search, Kanban/List, and new-deal actions visible; add the single local “Funil: Comercial” label and group administration actions under an accessible overflow menu.
- [ ] Remove Gantt from operational view state and selector while leaving its component intact.
- [ ] Simplify Kanban deal cards; preserve detail opening, drag-and-drop, stage advancement, WhatsApp/share actions, and add confirmed delete action in a card menu.
- [ ] Improve column heading hierarchy while preserving stage colors, count, total, and direct add-deal action.
- [ ] Add an unused activity status presentation component for future integration without changing `CRMDeal` or showing fictitious statuses.

## Review Focus

- Popovers close on outside click and Escape; menu controls remain keyboard accessible.
- Card menu actions stop propagation and remain excluded from drag/pan initiation.
- Search still includes title, client, farm, city, category, salesperson, and tags.
- Custom date, salesperson, priority, and tag filters retain the existing immediate application semantics.
