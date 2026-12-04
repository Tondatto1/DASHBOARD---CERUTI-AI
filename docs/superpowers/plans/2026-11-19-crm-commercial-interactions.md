# CRM Commercial Interactions Implementation Plan

> **For agentic workers:** Follow this plan task by task. The user explicitly authorized implementation in the Dashboard checkout.

**Goal:** Add a responsive, accessible commercial interaction timeline and manual recording flow to the opportunity detail modal, backed by the public Dashboard CRM API.

**Architecture:** Keep the existing “Histórico comercial” and “Ações comerciais” panels. Extract interaction history into a focused component and add typed public-API methods to the existing CRM client. Keep pipeline events and scheduled activities separate. Gate creation by feature availability, role permissions, and deal archival state.

**Tech Stack:** React 19, TypeScript, Tailwind CSS, Motion for React (already installed), Lucide, Node test runner with `tsx`.

**Spec:** User request in the current conversation; Billing API source contract is `docs/crm-deal-interactions.md` at commit `89364c4` and must be verified before choosing DTO and filter names.

## Global Constraints

- Modify only the Dashboard frontend on the current branch; preserve all existing worktree changes.
- Do not change Billing API, Agent Campo, schema, migrations, production, `.env`, or Nginx.
- Do not deploy, commit, or push.
- Use only public `/dashboard/crm/deals/{dealId}/interactions` proxy routes, never `/internal/agent-campo/...`.
- Reuse existing auth, selected-organization header, RBAC, Motion, and design components.
- Keep interactions append-only and do not mutate deal, pipeline, payment, order, or revenue state.
- Reuse one `Idempotency-Key` per logical create attempt and its retries.
- Respect `prefers-reduced-motion` and preserve mobile modal behavior.

## Review Focus

- Contract query/body/envelope and cursor are copied exactly from the Billing API document and exercised by API-client tests.
- Authorization distinguishes read and create, including archived deals and SELLER/OWNER behavior.
- Uncertain POST results retain the key and form values; success is shown only after API confirmation.
- Changing deal or organization during a pending read/create cannot leak or apply stale data.
- Interaction history remains distinct from pipeline events and scheduled activities.

---

### Task 1: Verify the Billing API contract and Dashboard feature-flag source

**Files:**
- Read: `docs/crm-deal-interactions.md` at Billing API commit `89364c4`.
- Inspect: `src/auth/api.ts`, Dashboard config and CRM API conventions.

**Interfaces:**
- Record exact response envelope and interaction fields, create body, supported server filters, cursor semantics, error codes, and public feature-flag wiring before implementation.

- [ ] Read the source contract and write down the supported request/response fields and query parameters.
- [ ] Confirm how the public flag is supplied to this frontend and how disabled/permission errors are represented.
- [ ] If the source cannot be read, stop contract-dependent implementation and report the missing source rather than inventing schema.

### Task 2: Add typed public interaction API methods

**Files:**
- Modify: `src/dashboard/crm/api.ts`
- Test: `tests/crm-interactions-api.test.ts`

**Interfaces:**
- Consume exact Task 1 contract.
- Produce typed list, detail, and create methods under the existing `/dashboard/crm/deals/:id/interactions` proxy prefix, with explicit create idempotency key.

- [ ] Test exact URL/query encoding, organization header, authorization, opaque cursor forwarding, create body and supplied idempotency key.
- [ ] Implement the three methods without changing current CRM method contracts.
- [ ] Test repeat submission using the same explicit key.

### Task 3: Build the commercial interaction timeline and create form

**Files:**
- Create: `src/components/crm/CRMDealInteractionsPanel.tsx`
- Create: `src/dashboard/crm/deal-interactions.ts` (presentation/filter helpers only as warranted)
- Test: `tests/crm-deal-interactions.test.ts`

**Interfaces:**
- Consume the typed client and exact Task 1 contract.
- Render all seven types, actor/time/product, empty/loading/error/permission/disabled states, contract-supported filters, cursor pagination, and create confirmation.

- [ ] Test all seven type labels/icons, filters, date range, empty/error/loading, create fields and idempotency retry behavior.
- [ ] Implement compact animated timeline, server-backed filters, “Carregar mais”, and on-demand create form.
- [ ] Preserve form contents and stable attempt key on uncertain failures; reset only after confirmed success.

### Task 4: Integrate in the existing opportunity detail modal

**Files:**
- Modify: `src/components/crm/CRMServerDealDetailModal.tsx`
- Modify: `src/components/crm/CRMServerView.tsx`
- Test: `tests/crm-deal-detail-modal.test.ts`

**Interfaces:**
- Preserve the existing “Histórico comercial” and “Ações comerciais” navigation.
- Keep `dealEvents` only for pipeline event history if used elsewhere; never show them as interaction history.
- Allow archived deal reads when authorized and hide/disable create on archived deals.

- [ ] Test panel switching, archived read-only state, create permission visibility, and mobile markup.
- [ ] Replace the event-list content of the history panel with the interactions component, retaining the existing panel location and accessible focus behavior.
- [ ] Verify public feature flag, role, and organization state are propagated without broadening access.

### Task 5: Verify regression coverage

**Files:**
- Relevant CRM test files under `tests/`.

- [ ] Run focused interaction/modal tests.
- [ ] Run `npm run typecheck`, `npm test`, and `npm run build`.
- [ ] Inspect `git diff` and status; confirm only Dashboard files for this feature changed and no prior local edits were discarded.
- [ ] Report local verification separately from Staging homologation requirements.
