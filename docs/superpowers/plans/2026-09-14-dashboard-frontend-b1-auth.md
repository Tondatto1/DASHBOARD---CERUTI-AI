# Dashboard Frontend B1 Authentication Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Integrate the Vite dashboard frontend with the local B1 identity/session API while preserving the existing visual dashboard and mock metrics.

**Architecture:** Keep the short-lived access token in React memory only and use the API's HttpOnly refresh cookie to restore a session after reload. Centralize relative same-origin API calls in a small typed client, put the authentication guard in `App`, and pass the selected session context into the existing dashboard without changing its main layout. Add optional rendering for organization choices and WhatsApp provisioning status only when those fields are actually returned by the API.

**Tech Stack:** React 19, TypeScript, Vite 6, Fetch API, `tsx --test`, existing Tailwind classes.

**Spec:** Current user request: integrate the local Vite frontend at `http://localhost:3000` with the local API at `http://127.0.0.1:3101`, without changing the API, database, providers, production, main visual layout, commits, or deploy.

## Global Constraints

- Change only the frontend repository `D:\Programacao\Bussiness\IA Agent\Dashboard\DASHBOARD---CERUTI-AI`.
- Use relative `/identity/*` and `/dashboard/*` requests through the Vite development proxy.
- Never persist the password or access token in `localStorage`, cookies created by frontend code, URL parameters, or fixed source credentials.
- Preserve the existing dashboard's mock metrics and main visual layout.
- Do not change the API repository, migrations, database, Resend, Campo, Asaas, production, commits, or deploy.
- Fail closed on missing/expired sessions and never invent or implicitly choose an organization ID.

---

### Task 1: Typed B1 client and contract tests

**Files:**
- Create: `src/auth/api.ts`
- Create: `tests/auth-api.test.ts`

**Interfaces:**
- Produces `login`, `refresh`, `getDashboardSession`, `logout`, `ApiError`, and the `DashboardSession` types used by `App` and `Dashboard`.

- [ ] **Step 1: Write failing tests** for successful login payload parsing, refresh using `credentials: 'include'`, session requests with a bearer and optional `x-organization-id`, generic API error propagation, and logout.
- [ ] **Step 2: Run `node_modules/.bin/tsx.cmd --test tests/auth-api.test.ts` and verify it fails because `src/auth/api.ts` is absent.
- [ ] **Step 3: Implement the minimal typed relative-fetch client**. Store no credentials; make the caller own the in-memory access token; send `credentials: 'include'` on every request; parse the API envelope `{ ok, session }` / `{ ok, data }`; preserve `error.code` for selection handling while exposing a generic login message to the UI.
- [ ] **Step 4: Re-run the focused test and confirm it passes.

### Task 2: Session guard, login flow, refresh restoration, and organization selection

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/components/Login.tsx`
- Create: `src/components/OrganizationSelector.tsx` only if the contract-provided organization list needs a focused component.

**Interfaces:**
- `Login` receives `onLogin(email, password): Promise<void>` and controlled loading/error state.
- `App` owns `accessToken` in memory, calls `refresh` on mount, loads `/dashboard/session`, calls `/identity/logout`, and renders the authenticated dashboard only after a valid session context exists.

- [ ] **Step 1: Add failing tests** covering: login does not persist credentials, expired refresh returns the login screen, successful login loads the dashboard session, logout clears in-memory state, and multiple organizations never select the first organization.
- [ ] **Step 2: Run the focused auth tests and observe the expected failures before implementation.
- [ ] **Step 3: Implement an explicit `loading | unauthenticated | authenticated | organization-selection` state machine**. On reload call `POST /identity/refresh`; on successful refresh load session; on 401 clear memory and show login; on login failure show only `E-mail ou senha inválidos.`; on successful login never retain the password.
- [ ] **Step 4: If the session response contains `availableOrganizations` with more than one item or an error payload supplies that list, render explicit choices and retry `/dashboard/session` with the selected `x-organization-id`. If no list is returned for a 409 selection-required response, stop with a contract-specific generic message and do not choose an ID.
- [ ] **Step 5: Re-run focused tests and confirm the state transitions pass.

### Task 3: Dashboard context and optional WhatsApp status

**Files:**
- Modify: `src/components/Dashboard.tsx`

**Interfaces:**
- `Dashboard` receives the authenticated `DashboardSession` and the existing `onLogout` callback.

- [ ] **Step 1: Add a focused rendering test or contract assertion for an optional `whatsappStatus: 'PROVISIONING'` / `whatsappLabel: 'Configurando'` field.
- [ ] **Step 2: Run the focused test and confirm it fails before the prop/rendering change.
- [ ] **Step 3: Pass organization name, role, and optional WhatsApp status through the existing header/profile area with minimal additive badges. Render “Configurando” when the API provides that status, and do not disable navigation or dashboard entry for it. Keep mock metrics untouched.
- [ ] **Step 4: Re-run the focused test and confirm it passes.

### Task 4: Vite local proxy

**Files:**
- Modify: `vite.config.ts`

- [ ] **Step 1: Add a config assertion or inspectable proxy test showing `/identity` and `/dashboard` target `http://127.0.0.1:3101`.
- [ ] **Step 2: Run the assertion before the config change and observe the expected failure.
- [ ] **Step 3: Add Vite `server.proxy` entries for `/identity` and `/dashboard` with the loopback target and `changeOrigin: false`; keep the existing HMR/watch behavior unchanged.
- [ ] **Step 4: Run the assertion and then start Vite to verify the proxy responds locally.

### Task 5: Full verification and manual B1 smoke

**Files:**
- No additional production files.

- [ ] **Step 1: Inspect `git diff --name-only` and confirm only frontend files from this plan are touched; preserve pre-existing `Public/favicon.png` and `package-lock.json` changes.
- [ ] **Step 2: Run `node_modules/.bin/tsx.cmd --test tests/auth-api.test.ts`, `npm run lint`, `npm run build`, and `git diff --check`.
- [ ] **Step 3: Start/verify the local API at `127.0.0.1:3101` and Vite at `localhost:3000` without changing the API repository.
- [ ] **Step 4: Manually exercise OWNER login, reload, logout, SELLER login, WhatsApp `Configurando`, wrong password, unknown email, and multi-organization behavior when seeded by the B1 scenario.
- [ ] **Step 5: Report changed files, proxy target, test evidence, manual flow results, and the exact current API contract gaps for organization-list discovery and WhatsApp status.
