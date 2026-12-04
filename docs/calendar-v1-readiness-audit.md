# Calendar V1: auditoria para múltiplos provedores e Agent Campo

Auditoria de código local em 18/10/2026. Backend consultado somente em `Ceruti_API-dashboard-mvp`, branch informada por `git branch --show-current` como `feat/dashboard-mvp`. Não houve consulta a staging, produção, credenciais ou banco. O estado da configuração Microsoft no ambiente implantado não foi verificado.

## Estado confirmado do V1

| Tema | Evidência no código | Consequência |
| --- | --- | --- |
| Conexões | `drizzle/0055_calendar_module.sql` define `UNIQUE (organization_id, membership_id)`. `completeConnection` faz `ON CONFLICT` desse par e troca `provider`/`provider_subject`, removendo fontes se a conta mudar. | Google e Outlook simultâneos para a mesma membership **não** são suportados. Conectar outro provedor substitui o atual. |
| Fontes | `calendar_sources` possui `UNIQUE (connection_id, provider_calendar_id)` e FK composta de organização/membership/conexão. OAuth cria somente `primary`; sync manual escolhe a primeira fonte (`ORDER BY source.id LIMIT 1`). | O schema permite várias fontes por conexão, mas a descoberta, seleção e sincronização independente não existem no V1. |
| Eventos | `calendar_events` vincula cada evento a uma fonte, usa `UNIQUE (source_id, provider_event_id)` e FK composta; a consulta obtém provedor pela conexão. | A identidade da fonte está preservada no banco, mas `EventDTO` não expõe `sourceId`. |
| Jobs | `calendar_sync_jobs` possui `connection_id`, `source_id`, chave de idempotência e índice único parcial de job ativo por conexão. | O V1 coalesce jobs da conexão, mas `GET /sync/me` mostra apenas o job mais recente, sem `jobId`. |
| OAuth | State com hash único, verifier cifrado, expiração de 10 minutos e consumo atômico. OAuth valida membership/organização/provedor, escopo somente leitura e autorização atual. | O fluxo está vinculado ao proprietário; novos escopos exigem consentimento explícito posterior. |
| Isolamento | Rotas protegidas exigem sessão, organização, membership ativa e capacidade comercial. Queries de eventos/conexões usam `organization_id`; mutações são `/me`. | OWNER, MANAGER e SELLER elegíveis podem ler eventos compartilháveis; somente a própria membership administra a conexão. |
| Privacidade | Constraint de título nulo para evento privado; `eventView` retorna `Ocupado` e omite recorrência/atualização privadas. Logs de sync estruturados contêm código, estágio, job e duração, sem payload do provedor ou tokens. | A API não expõe o título privado, embora a UI deva manter a mesma disciplina. |
| Provedores | Há clientes Google e Microsoft no código e rotas OAuth para ambos. Credenciais são verificadas ao iniciar OAuth. Não existe endpoint de capacidades por provedor. | A presença do código não prova Microsoft configurado no ambiente. O frontend V1 só anuncia a conexão Google já validada em staging. |

### Defeito de limite temporal observado

`getCalendarRange` envia limites locais RFC3339 com `to` exclusivo. Em `CalendarRepository.listEvents`, `utcDateExclusive(input.to)` converte esse instante em data UTC e adiciona um dia quando não é meia-noite UTC. Para `19/10/2026 00:00 -03:00`, o instante é `19/10 03:00Z`; a consulta all-day passa a usar `20/10` como limite exclusivo e pode devolver um evento que começa em 19/10, embora a interface mostre 12–18/10. A mesma função participa da limpeza de eventos de sincronização completa. A interface agora aplica sobreposição com as datas locais solicitadas, mantendo eventos que atravessam o período. A correção da consulta e da limpeza do backend requer teste PostgreSQL de fuso positivo/negativo e virada de mês antes de alterar o repositório.

## Contrato futuro proposto (sem implementação)

Versionar as rotas novas, preservando as rotas V1 até a migração dos clientes. Respostas continuam com `{ ok, data }`, autorização da sessão e `x-organization-id`; identificadores retornados devem ser opacos e todos os filtros subordinados à organização atual.

1. `GET /dashboard/calendar/v2/providers`: provedores habilitados **neste ambiente/organização**, com capacidades reais (`read`, `write`, `connect`, `sync`) e motivo público de indisponibilidade. Sem credenciais ou detalhes internos.
2. `GET /dashboard/calendar/v2/members/{membershipId}/connections`: conexões visíveis da membership autorizada, com `connectionId`, provedor, conta, status e última sincronização. Mutação continua restrita à própria membership.
3. `POST /dashboard/calendar/v2/oauth/{provider}/start`: retorna URL do backend e identifica a conexão alvo quando for reconexão; iniciar outro provedor não substitui o anterior. Preservar state/PKCE no backend.
4. `DELETE /dashboard/calendar/v2/connections/{connectionId}`: desconecta somente conexão da membership autenticada, com confirmação no frontend; transação limpa apenas fontes, eventos, jobs e tokens daquela conexão.
5. `GET /dashboard/calendar/v2/connections/{connectionId}/sources`: lista fontes/agendas, fuso, visibilidade, sync e eventual seleção de destino. Descoberta e mutações de fonte exigem autorização específica.
6. `GET /dashboard/calendar/v2/events`: mantém `from/to`, paginação e `membershipId`; acrescenta filtros opcionais `connectionId`/`sourceId`, com validação de pertencimento antes da consulta. Sem filtro, reúne todas as fontes autorizadas. `EventDTO` inclui identificador de fonte opaco para exibição/filtro.
7. `GET /dashboard/calendar/v2/sync/jobs/{jobId}`: retorna estado **daquele job** para o proprietário, com status, tentativas, horário de conclusão e erro público sanitizado. Não inferir sucesso a partir do último job de outra solicitação.
8. `GET /dashboard/calendar/v2/sources/{sourceId}/sync`: estado e última sincronização por fonte; para terceiros, expor somente o mínimo compartilhável.

### Mudanças obrigatórias antes de duas contas simultâneas

- Migration forward-only: trocar a unicidade por `(organization_id, membership_id, provider)` se a regra for uma conta por provedor, ou por identidade de conta estável se múltiplas contas do mesmo provedor forem desejadas. Manter índice/FK compostos, adicionar unicidade adequada para `provider_subject` e revisar a transação de OAuth para não substituir nem limpar outra conexão.
- `GET /connections/me` e `DELETE /connections/me` deixam de identificar uma conexão única. Preservar os endpoints V1 com semântica documentada até a migração; usar `connectionId` explícito no V2.
- Listagem paginada, cache frontend e indicadores devem agrupar por `membershipId`, enquanto ações de sync/reconexão/desconexão são por `connectionId`. Um colaborador com duas contas conta uma vez na métrica de pessoas.
- A política de jobs ativos deve definir se o bloqueio será por conexão ou por fonte. Sync manual e periódica precisam percorrer cada fonte habilitada e atualizar status independente.
- Endpoint de capacidades deve refletir configuração real de OAuth; somente então habilitar Outlook e o filtro `Todos | Google | Outlook` quando houver ambas as fontes.
- Testar limpeza isolada: desconectar Google não apaga eventos, cursor, jobs ou token da conexão Microsoft da mesma membership.

### Mudanças opcionais posteriores

- Descoberta e seleção de calendários secundários por conta.
- Google incremental com sync token, após política de expiração, revarredura e exclusão por fonte. O V1 percorre uma janela completa; Microsoft já usa delta link cifrado e reinicia quando o cursor expira.
- Estado de saúde agregado e métricas operacionais por provedor/fonte, sem payload sensível nos logs.

## Antes do Agent Campo (proposta, sem escrita implementada)

Definir contrato de disponibilidade com organização, membership, fonte(s), intervalo RFC3339, fuso e política para eventos privados (`ocupado` sem detalhes). Definir a agenda de destino por fonte explícita, distinção entre leitura e escrita, resolução de conflitos no servidor, idempotência da criação, autorização da ação pelo agente e trilha de auditoria. Escrita requer consentimento OAuth separado e revogável. Antes de criar/alterar evento, revalidar conexão, escopo, token, membership e janela de disponibilidade; falha ou reconexão deve interromper o agendamento sem afirmar sucesso.

## Checklist de aceite V1 e testes pendentes

- [x] Organização e membership vêm da sessão; ações administrativas pertencem somente ao usuário atual.
- [x] Tipografia, telefone existente, data/hora e navegação visual revisados no frontend.
- [x] Evento all-day do dia após o fim exclusivo não aparece na faixa anterior no frontend.
- [x] Testes unitários frontend e build executados localmente (ver entrega da tarefa).
- [ ] Corrigir os limites all-day no backend para consulta **e** limpeza, com testes PostgreSQL de `+03:00`, `-03:00`, virada de mês e DST quando aplicável.
- [ ] Executar `tests/calendar.postgres.integration.test.ts` em banco **local descartável** via `CALENDAR_TEST_DATABASE_URL`; nesta auditoria a variável estava ausente. O teste já impede host remoto e nome sem `test`.
- [ ] Confirmar credenciais e callback Microsoft no ambiente alvo sem expor segredos; validar OAuth e delta com conta de teste.
- [ ] Acrescentar testes de duas conexões, fonte secundária, paginação, isolamento, privacidade, concorrência, falha transitória, token expirado e desconexão isolada após a migration proposta.
- [ ] Validar integração do frontend com API autenticada em ambiente de teste e fuso real. Nenhuma afirmação operacional sobre Microsoft ou Agent Campo decorre desta auditoria local.
