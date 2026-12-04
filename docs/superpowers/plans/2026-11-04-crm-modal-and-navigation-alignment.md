# CRM Navigation and Deal Modal Layout Plan

**Goal:** Center and enlarge the Pipeline/Painel navigation labels across equal halves, and apply the approved information hierarchy to the integrated opportunity edit modal.

**Architecture:** Keep the existing server-backed CRM components and state transitions. Limit changes to presentation in `CRMServerView` and `CRMServerDealDetailModal`; do not change API requests, save orchestration, modal state, or organization permissions.

**Tech Stack:** React, TypeScript, Tailwind CSS, existing Lucide icons.

**Spec:** User-approved layout direction in the current conversation.

## Global Constraints

- Preserve the integrated CRM and all existing API-backed operations.
- Keep the two-row navigation arrangement and separate administrative actions row.
- Preserve modal keyboard behavior, scroll containment, and sticky header/footer.
- Keep pipeline-stage movement and owner transfer as separate operations where the API requires it.

## Review Focus

- Equal-width tabs must keep each label centered at desktop and mobile widths.
- Moving the stage selector must not turn it into a field saved by the general PATCH.
- Date, probability, and stage controls must remain usable in the narrower commercial column.
- Footer save/cancel behavior and draft state must remain unchanged.
- Responsive modal margins and internal scrolling must remain intact.

---

### Task 1: CRM section navigation

**Files:**
- Modify: `src/components/crm/CRMServerView.tsx`

Make the two tab buttons equal-width and center their icon/label group, retaining Panel on the left and Pipeline on the right, the active pale-green surface, green underline, and accessible current-page state.

### Task 2: Opportunity edit modal information layout

**Files:**
- Modify: `src/components/crm/CRMServerDealDetailModal.tsx`

Keep the title full-width; group customer/farm on the left and commercial inputs on the right. Align value/priority, make close-date input align to the grid, move stage next to probability, and place owner responsibility inside commercial data while retaining its separate save action. Keep tags full-width and remove the technical version text from the edit footer only. Preserve all existing state and API handlers.
