# Gestão de Acessos Compartilhada — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Native execution in this session. Tasks use checkbox syntax for tracking.

**Goal:** Reutilizar a apresentação do OWNER na Gestão de Acessos do SELLER sem compartilhar endpoints administrativos nem ampliar permissões entre membros.

**Architecture:** Extrair os blocos visuais de capacidade e lista de colaboradores para componentes de apresentação com props tipadas. `TeamAccessPanel` e `SellerTeamPanel` mantêm seus fluxos de dados, buscas e mutações; o SELLER usa contatos individuais somente nas próprias ações e mantém os demais registros em modo leitura.

**Tech Stack:** React, TypeScript, Tailwind, node:test e renderização estática existente nos testes.

**Spec:** Solicitação do usuário “Refatoração — Padronização da Gestão de Acessos (OWNER e SELLER)”, recebida em 2026-11-12.

## Global Constraints

- Preservar o design e comportamento atuais do OWNER.
- Não alterar contratos da API nem chamar endpoints administrativos para autogestão SELLER.
- Restringir as ações SELLER a `membershipId === ownMembershipId`.
- Não fabricar e-mail, WhatsApp ou último uso quando a API omitir esses campos.
- Preservar a organização selecionada e os estados de carregamento, erro, paginação e integração WhatsApp.

## Review Focus

- Projeção reduzida da API: colunas permanecem presentes sem valores inventados; ação própria ainda é isolada por membershipId.
- SELLER com lista filtrada: ação aparece apenas se a própria linha está no resultado.
- Registro inativo: ações pessoais ficam indisponíveis conforme estado da membership.
- Erro parcial de capacidade: diretório de membros continua utilizável.
- Rota OWNER: adição, remoção, edição, polling e atualização de capacidade continuam no fluxo existente.

---

### Task 1: Componentes visuais compartilhados

**Files:**
- Create: `src/components/team/TeamCapacityCard.tsx`
- Create: `src/components/team/TeamMembersView.tsx`
- Test: `tests/team-shared-layout.test.ts`

**Interfaces:**
- `TeamCapacityCard` recebe os rótulos reais de vagas e estados de loading/erro usados pelo Gestor.
- `TeamMembersView` recebe membros, busca, estados da lista, callbacks de paginação, renderizadores de contato e ações, e opcionalmente o membership próprio.

- [ ] Escrever teste de apresentação para as cinco colunas e os mesmos cabeçalho, busca e linhas para OWNER/SELLER.
- [ ] Verificar o teste falhando antes de criar os componentes.
- [ ] Extrair markup e classes do OWNER sem alterar a aparência atual; usar render props para manter a lógica de cada papel.
- [ ] Executar os testes compartilhados e de apresentação de Equipe.

### Task 2: OWNER usa a camada visual compartilhada

**Files:**
- Modify: `src/components/TeamAccessPanel.tsx`
- Test: `tests/team-interactions.test.ts`, `tests/team-presentation.test.ts`

**Interfaces:**
- Fluxos OWNER continuam usando os mesmos serviços, cache, busca, polling, paginação, handlers e modais.
- `TeamMembersView` apenas recebe os dados e callbacks que o OWNER já utiliza.

- [ ] Adicionar cobertura de preservação das ações e estados OWNER no componente extraído.
- [ ] Substituir somente os blocos visuais de capacidade e lista pelo componente compartilhado.
- [ ] Confirmar que a suíte de Equipe OWNER continua passando.

### Task 3: SELLER usa o mesmo layout com permissões próprias

**Files:**
- Modify: `src/components/SellerTeamPanel.tsx`, `src/components/TeamMemberActionsMenu.tsx`, `src/dashboard/team-interactions.ts`
- Test: `tests/seller-team-view.test.ts`, `tests/team-shared-layout.test.ts`

**Interfaces:**
- Dados vêm de `getTeamMembers` e `getDashboardBillingSummary` com a organização da sessão ativa.
- Autogestão continua usando `changeMyTeamEmail` e `changeMyTeamPhone`; nenhum membershipId de destino é enviado.
- O menu recebe permissões explícitas e não renderiza ações para membros que não sejam o próprio SELLER.

- [ ] Escrever testes para campos de busca, dados autorizados, colunas, ações próprias e ausência de ações de terceiros.
- [ ] Integrar a camada compartilhada; manter dados omitidos como indisponíveis sem inventá-los.
- [ ] Executar testes de Equipe, typecheck, build e `git diff --check`; registrar erros preexistentes fora do escopo.
