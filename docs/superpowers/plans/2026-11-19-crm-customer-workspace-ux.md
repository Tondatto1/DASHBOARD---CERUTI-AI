# CRM Customer Workspace UX Implementation Plan

> **For agentic workers:** Work through the checklist in order. Keep all existing local changes and do not commit.

**Goal:** Improve client, farm, contact, and commercial owner workflows in the Dashboard customer workspace while preserving existing API contracts, permissions, and CRM behavior.

**Architecture:** Keep server data loading and mutations in `CRMServerView.tsx`; extract focused UI and pure format/validation helpers into `src/components/crm` and `src/dashboard/crm`. Reuse the existing Tailwind/CSS system and honor reduced motion. Do not change API schemas, API routes, permissions, or dependencies.

**Tech Stack:** React 19, TypeScript, Tailwind CSS, existing Node test runner/tsx, existing Playwright CRM setup where available.

**Spec:** User request, “CERUTI DASHBOARD — Refatoração UX/UI da área de Clientes” (2026-11-19).

## Global Constraints

- Work only on branch `feat/dashboard-mvp` and preserve all existing local changes.
- Frontend only; do not alter Billing API, schema/migrations, production, `.env`, or Nginx.
- Do not deploy, commit, or push.
- Do not add dependencies or change existing CRM API contracts.
- Use only real duplicate candidates and never auto-link records.
- Keep permission and ownership rules as implemented by the API and current frontend.

## Review Focus

- Switching customers or tabs must not silently discard pending form values; test preserved mounted state and explicit cancel behavior.
- Contact phone input must format Brazilian values and preserve valid international values; test both plus invalid values.
- Failed API mutations must leave submitted values available for correction/retry; test error paths.
- Duplicate rendering must be based only on the API result and remain useful under partial candidate data; test empty and populated result sets.
- Narrow viewports and reduced-motion preferences must avoid overflow and disable transitions; verify responsive CSS and reduced-motion rules.

## Implementation map

- `src/components/crm/CRMServerView.tsx`: customer sidebar/detail layout, tabs, and current inline customer/farm/contact forms.
- `src/components/crm/CRMCustomerLifecyclePanel.tsx`: customer assignment, archive/restore, duplicate candidates.
- `src/components/crm/CRMCustomerOwnerCombobox.tsx` (new): accessible eligible-member search and selection.
- `src/components/crm/CRMContactForm.tsx` (new if extraction remains focused): contact form and field-level validation.
- `src/dashboard/crm/phone-input.ts` (new): visual Brazilian phone formatting, E.164 normalization, and validation.
- `src/index.css`: customer workspace transitions, reduced-motion behavior, and responsive detail treatment.
- `tests/crm-customer-lifecycle-panel.test.ts`, new focused unit tests, and `e2e/crm/crm.spec.mjs`: cover rendering, helpers, interactions, and responsive behavior using existing setup.

## Tasks

### Task 1: Hide empty duplicate state and improve candidate presentation

**Files:** Modify `src/components/crm/CRMCustomerLifecyclePanel.tsx`; update `tests/crm-customer-lifecycle-panel.test.ts`.

- [ ] Add failing assertions: no duplicate heading, “Nenhuma correspondência encontrada”, or API-criteria disclaimer when result is empty; candidates show “Encontramos cadastros semelhantes”, display name, available responsible/archive details that are permitted, and an open action; no candidate means no candidate section.
- [ ] Run the focused Node test and confirm it fails for the current heading/messages.
- [ ] Render the duplicate section only for nonempty real API results; do not infer exactness from names; show matching criteria only as helpful evidence, and do not imply linked identity.
- [ ] Re-run focused tests and inspect owner/seller customer lifecycle rendering.

### Task 2: Improve customer workspace layout and accessible tabs

**Files:** Modify `src/components/crm/CRMServerView.tsx`, `src/index.css`; update/add CRM customer UI tests and `e2e/crm/crm.spec.mjs` coverage.

- [ ] Add coverage for responsive sidebar/detail widths, sticky detail heading, tab selection, arrow-key navigation, and state preservation while changing tabs.
- [ ] Run the focused tests and confirm the layout/tab assertions fail on current markup.
- [ ] Use a 300–340px sidebar at roomy desktop widths and a 720–900px responsive detail width; on narrow widths collapse to a full-width selected detail view with a return-to-list control as needed by existing page context. Keep one primary vertical scroller.
- [ ] Implement semantic `tablist`/`tab`/`tabpanel`, roving focus with arrows/Home/End, a moving green active indicator, and subtle content transitions. Keep inactive panels mounted only as needed to preserve pending form state; make switching with pending changes explicit and non-destructive.
- [ ] Add 150–200ms CSS transitions and disable them under `prefers-reduced-motion`.
- [ ] Verify desktop, tablet, and mobile breakpoints in existing browser automation if available.

### Task 3: Accessible customer owner combobox

**Files:** Create `src/components/crm/CRMCustomerOwnerCombobox.tsx`; modify `CRMCustomerLifecyclePanel.tsx`; update `tests/crm-customer-lifecycle-panel.test.ts` and focused combobox tests.

- [ ] Add failing interaction coverage for search, active eligible OWNER/SELLER only, current owner emphasis, empty/loading/error states, keyboard arrows/Enter/Escape, save, cancel, API error, and saved feedback.
- [ ] Run focused tests and confirm failures against the native select and absent keyboard interactions.
- [ ] Implement an accessible combobox with popup not clipped by detail overflow and action buttons below the selector. Keep assignment mutation payload, permissions, and existing no-transfer explanation unchanged.
- [ ] Re-run focused tests; confirm failures retain the selected owner and successful assignment still calls existing API contract.

### Task 4: Stateful customer editing with validation and feedback

**Files:** Modify `src/components/crm/CRMServerView.tsx`; add/update customer edit tests and CSS in `src/index.css`.

- [ ] Add failing coverage for open, focus, dirty/invalid save disabling, cancel confirmation on dirty state, retained DOM/value through transition, loading text, success notice, and API failure retention.
- [ ] Implement a controlled or mounted edit form with focused first field, dirty comparison, client-side field errors, disabled unchanged/invalid submit, `Salvando...`, and accessible success/error feedback.
- [ ] Add gentle 150–200ms entry/exit transitions with reduced-motion support while keeping values through close animation.
- [ ] Re-run targeted tests and ensure customer PATCH payload remains unchanged.

### Task 5: Progressive farm list and editor

**Files:** Modify `CRMServerView.tsx`; update/add farm UI tests and e2e coverage.

- [ ] Add failing coverage for initial list-only state, “+ Nova fazenda”, form open/cancel, placeholders, save, edit existing farm, and API error retaining values.
- [ ] Make creation progressive; present compact farm cards with available location and edit action; use placeholders “Ex.: Fazenda Alvorada”, “Ex.: Cuiabá”, “Selecione o estado”.
- [ ] Keep optional municipality/state and existing create/patch body contracts intact.
- [ ] Run focused tests, including empty/list states.

### Task 6: Contact cards, owner selector, phone formatting, and friendly validation

**Files:** Create `src/dashboard/crm/phone-input.ts`; modify `CRMServerView.tsx`; optionally create focused `CRMContactForm.tsx`; add tests.

- [ ] Add failing helper and UI coverage for Brazilian formatting with DDD, explicit international E.164 preservation, malformed telephone, email error, owner selection, create/edit form reveal, API failure retaining input, and loading state.
- [ ] Run focused tests and confirm failure before implementation.
- [ ] Show contact name, role, phone, and email when present. Use placeholders “Ex.: João Ferreira”, “Ex.: joao@fazenda.com.br”, “Ex.: Diretor comercial”; add a Dashboard-consistent responsible picker where the API role allows it.
- [ ] Format Brazilian input visually, normalize to E.164 only for submission, leave explicit international calling codes intact, and display friendly inline errors. Do not add required fields beyond the existing contract.
- [ ] Preserve permission checks and contact owner mutation behavior; re-run targeted tests.

### Task 7: Regression and responsive verification

**Files:** Update relevant existing CRM tests and `e2e/crm/crm.spec.mjs` only as needed.

- [ ] Run focused customer/farm/contact/lifecycle tests and the existing CRM operation regression subset.
- [ ] Run CRM Playwright scenarios at desktop, tablet, and mobile widths if the configured browser/runtime is available; record unavailable coverage accurately.
- [ ] Run the complete existing test suite and typecheck only after focused work is green.
- [ ] Inspect final diff to confirm no changes outside Dashboard frontend/docs/tests and preserve unrelated local edits.

## Completion checklist

- [ ] All tasks have fresh passing verification evidence; report failures or environment limits without overclaiming.
- [ ] Check user requirements 1–13 against implementation and tests.
- [ ] Do not commit, push, deploy, modify production, API, schema, `.env`, or Nginx.
