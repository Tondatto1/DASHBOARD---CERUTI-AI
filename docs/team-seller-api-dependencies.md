# Dependências da API para a página Equipe do Vendedor

O papel é lido de `DashboardSession.organization.roles` para a organização ativa. `OWNER` continua usando `TeamAccessPanel` e os endpoints administrativos existentes. `SELLER` não monta esse componente e, portanto, não chama `GET /dashboard/team/members`, `GET /dashboard/billing/summary`, nem operações administrativas por membership.

Na política disponível para o frontend, `/dashboard/team/*` é administrativo e retorna 403 para SELLER. `GET /dashboard/session` fornece o usuário autenticado (`id`, nome e e-mail) e a membership/roles da organização ativa, mas não fornece telefone nem diretório de colegas. A UI de SELLER usa somente o nome/e-mail da sessão, identifica o próprio usuário como “Você” e informa que o diretório não está disponível. Não consulta a equipe como OWNER nem tenta contornar o 403.

As operações atuais do frontend são endereçadas por IDs de membership:

- `PATCH /dashboard/team/members/:membershipId/email`
- `PATCH /dashboard/team/members/:membershipId` com telefone
- `DELETE /dashboard/team/members/:membershipId`
- `GET /dashboard/team/members` e rotas correlatas de equipe

Essas rotas pertencem ao fluxo administrativo OWNER. A sessão não disponibiliza telefone próprio e a API ainda não fornece um endpoint de autoedição baseado na identidade autenticada. Por isso, o modal do Vendedor é apenas informativo: campos e salvamento ficam desabilitados, nenhum ID arbitrário é enviado, nenhuma alteração local simula sucesso e nenhum endpoint administrativo é usado.

Para cumprir integralmente a experiência SELLER, a API precisa disponibilizar:

1. Uma listagem de diretório para SELLER que retorne apenas nome e papel dos integrantes da organização, sem e-mail, telefone, status interno, WhatsApp ou dados de cobrança; a membership do próprio usuário deve ser marcada/identificada pelo servidor ou comparável ao ID da própria sessão.
2. Um endpoint `me` seguro, vinculado ao usuário e à membership da organização em `x-organization-id`, para consultar o e-mail e telefone próprios e alterar somente esses campos. O endpoint não deve aceitar `membershipId` de destino no corpo ou path.
3. Resposta explícita para confirmação de e-mail pendente e reutilização do fluxo documentado de troca de número WhatsApp do agente para telefone, com estados e erros de validação/conflito estáveis.

Os nomes acima descrevem capacidades necessárias, não contratos implementados. A página evita chamadas protegidas até que esses endpoints e suas permissões sejam publicados.
