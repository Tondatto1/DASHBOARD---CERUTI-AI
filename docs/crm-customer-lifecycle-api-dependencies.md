# Dependências da API para ações de clientes no CRM

A interface atual mantém detalhes e edição nos contratos já existentes de `GET /dashboard/crm/customers` e `PATCH /dashboard/crm/customers/:id`. A lista da API retorna `id`, `displayName`, `personKind` e metadados de versão/data. Ela não retorna responsável comercial, contatos, fazenda resumida, contagem de negócios, estado de atribuição ou `archivedAt`; por isso, a tela não infere esses dados nem marca homônimos como duplicados. Os seis últimos caracteres do ID distinguem visualmente registros sem alterar seus dados.

A API ainda precisa definir e implementar, antes de habilitar as operações:

- Atribuição de responsável do cliente, com papel autorizado, membership ativa, versão/concorrência e política para fazendas/contatos relacionados.
- Arquivamento e restauração, incluindo o estado arquivado na listagem e detalhes.
- O comportamento de negócios abertos e finalizados vinculados ao arquivar: alternativas oferecidas ao usuário, validação, efeito histórico e retorno da mutação. O frontend não inventa essas escolhas.
- Filtragem/paginação de ativos e arquivados, com escopo de carteira para SELLER e carteira global para OWNER.
- DTO resumido opcional com contatos/fazenda/responsável e quantidade de negócios, respeitando autorização e exposição de telefone/e-mail.

Até existir esse contrato, atribuir permanece indisponível para OWNER e arquivar abre somente uma explicação sem confirmação executável. Não há exclusão física nem mutação simulada em estado local. Restaurar não aparece enquanto a API não informar que o cliente está arquivado.

## Visão geral SELLER

A interface reutiliza `GET /dashboard/crm/metrics/commercial?from&to` para volume/quantidade OPEN e ganhos no período, `GET /dashboard/crm/metrics/pipeline-summary` para etapas, `GET /dashboard/crm/activities` para atividades por vencimento, `GET /dashboard/calendar/connections/me` e `/dashboard/calendar/events` para a agenda própria, além de `GET /dashboard/overview` para planos e categorias. O isolamento de SELLER depende da política de autorização da API ativa, conforme o contrato de papel do Dashboard; a interface não busca todas as carteiras para filtrar localmente. A disponibilidade dessa política deve ser confirmada no ambiente integrado antes de liberar a nova tela.

`open` e o resumo por etapa representam estoque atual e não mudam com os filtros temporais. Ganhos, planos e atividades respeitam o período selecionado. O histórico atual de `CrmActivity` não expõe uma data de criação para ordenação cronológica confiável; por isso a seção não se chama “atividades recentes” e é organizada pela data de vencimento.
