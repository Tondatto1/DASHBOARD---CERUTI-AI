# Dashboard Equipe API Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Integrar a aba Equipe aos contratos reais de `feat/dashboard-mvp` no HEAD `b5b801d`, preservando os estados de acesso e sem criar dados derivados.

**Architecture:** O cliente HTTP continuará centralizado em `src/auth/api.ts`, com validação dos envelopes e tipos derivados das rotas reais. `src/dashboard/team.ts` será a camada pura de projeção, rótulos, conflitos e regras de exclusão; `TeamAccessPanel` cuidará apenas de carregamento, formulários, capacidade e estados visuais. A capacidade será carregada por `GET /dashboard/billing/summary`; tenant e ator continuarão vindo da sessão autenticada e da organização selecionada.

**Tech Stack:** React 19, TypeScript, Vite, Node test runner, `fetch`, Tailwind/Lucide.

**Spec:** Solicitação do usuário nesta tarefa; contratos conferidos em `Ceruti_API-dashboard-mvp` (`feat/dashboard-mvp`, `b5b801d`).

## Global Constraints

- Não inventar request bodies, respostas, códigos de erro, e-mails ou dados de último uso.
- Usar `Idempotency-Key` em toda ação mutável e enviar `email: null` quando o e-mail opcional estiver vazio.
- Não excluir OWNER nem o próprio `membershipId` da sessão.
- Mostrar somente `Sem registros` ou `Ainda não disponível` em “Último uso”.
- Mostrar número solicitado e `Troca em andamento` durante troca pendente; mostrar falha e tentativa novamente nos estados de falha.
- Tratar explicitamente `EMAIL_IN_USE`, `PHONE_IN_USE`, `PHONE_CHANGE_IN_PROGRESS` e `NO_AVAILABLE_AGENT_SEAT`.
- Exibir “Aumentar vagas” sem checkout, chamada de cobrança ou chamada externa.
- Manter o proxy somente em `VITE_API_PROXY_TARGET`; não versionar URL de staging.
- Não alterar API, Agent Campo, VPS, produção, serviços externos, commit, push ou PR.

## Review Focus

- Busca por telefone solicitado em `requestedPhoneE164` deve chegar à API como texto de busca e continuar exibindo o número pendente.
- Identidades sem e-mail devem permanecer sem login Dashboard e sem e-mail fictício.
- Respostas de API com erro HTTP devem preservar o código real para a mensagem específica de conflito.
- Respostas tardias de carregamento não devem substituir uma busca mais recente nem misturar páginas de cursores diferentes.
- Falha de billing summary não deve apagar a listagem de equipe nem induzir capacidade fictícia.

### Task 1: Team contract and HTTP client

**Files:**
- Modify: `src/auth/api.ts`
- Modify: `src/dashboard/team.ts`
- Test: `tests/team-api.test.ts`
- Test: `tests/team-presentation.test.ts`

**Interfaces:**
- `getDashboardBillingSummary(accessToken, organizationId)` consumes the authenticated session context and returns the API billing summary.
- `parseTeamMembersPage` projects the exact API member shape into display-safe labels.
- Pure helpers expose error messages and the OWNER/self removal rule for component use.

- [ ] **Step 1: Write failing tests** for billing summary requests, pending-phone textual search, all four required 409 mappings, safe last-use labels, and OWNER/self removal.
- [ ] **Step 2: Run the focused tests** and confirm RED failures are caused by missing behavior.
- [ ] **Step 3: Implement the minimal API parser/client and pure team helpers** from the API route contracts.
- [ ] **Step 4: Run the focused tests** and confirm GREEN.

### Task 2: Real TeamAccessPanel data and states

**Files:**
- Modify: `src/components/TeamAccessPanel.tsx`
- Test: `tests/team-presentation.test.ts`

**Interfaces:**
- The panel consumes access token, selected organization ID, and current actor membership ID from `GET /dashboard/session` state already held by `Dashboard`.
- The panel calls the team list and billing summary independently, sending a fresh idempotency key per mutation action.

- [ ] **Step 1: Add failing presentation tests** for access status/function labels, pending number, retry state, and visual capacity CTA semantics.
- [ ] **Step 2: Run focused tests and confirm RED.**
- [ ] **Step 3: Replace remaining mock behavior with real list/search/cursor loading and independent capacity loading.**
- [ ] **Step 4: Implement add, e-mail change, phone change/retry, and revocation-pending UI with exact conflict messages.**
- [ ] **Step 5: Run focused tests and confirm GREEN.**

### Task 3: Full verification and scope audit

**Files:**
- Review: all changed frontend files and `.env.example`

- [ ] **Step 1: Run `npm test`.**
- [ ] **Step 2: Run `npm run build`.**
- [ ] **Step 3: Run `npm run typecheck` (or report the repository script mismatch if absent).**
- [ ] **Step 4: Run `git diff --check`.**
- [ ] **Step 5: Inspect status/diff and report RED evidence, files, results, contract adjustments, and unrelated pre-existing changes without committing.**
