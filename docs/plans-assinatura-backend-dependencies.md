# Planos e assinatura: contratos auditados e dependências

Escopo desta implementação: somente frontend do Dashboard, na branch `feat/dashboard-mvp`. Nenhuma chamada de pagamento foi executada; Billing API, Dashboard API, Landing Page, credenciais e configurações de ambiente não foram alteradas.

## Contratos disponíveis na Dashboard API consultada

Os contratos abaixo foram conferidos no checkout local `Ceruti_API-dashboard-mvp`, em `src/modules/dashboard/adapters/http/dashboard.routes.ts`, `src/modules/dashboard/usecases/dashboard-queries.service.ts`, `src/modules/dashboard/usecases/dashboard-financial-ledger.ts` e `src/modules/dashboard/repository/dashboard-read.repository.ts`.

| Método e caminho | Capacidade | Limites importantes |
| --- | --- | --- |
| `GET /dashboard/billing/summary` | Resumo do contrato, capacidade, preço histórico, datas de acesso, status de pagamento e próxima cobrança | Requer `BILLING_READ`; os campos financeiros podem ser desconhecidos ou não aplicáveis. Não é catálogo de preços nem cotação de alteração. |
| `GET /dashboard/billing/payments?limit=&cursor=` | Histórico financeiro paginado, máximo 100 e padrão 25 | Cursor opaco. A projeção atual inclui `canPay: false`, `paymentUrl: null`, `receiptUrl: null`; não é um fluxo de pagamento. |
| `GET /dashboard/billing/charges?limit=&cursor=` | Cobranças pendentes/vencidas que possuem ID de pagamento Asaas | Mesma paginação. A projeção exige verificação do link (`LINK_VERIFICATION_REQUIRED`) e não habilita pagamento pelo Dashboard. A fatura só é aberta se a URL vier em HTTPS de domínio Asaas aprovado. |

Os três endpoints usam autenticação de sessão e organização resolvida no servidor a partir do contexto autenticado e `x-organization-id`. O cliente existente do Dashboard envia o bearer e esse header. O filtro por situação, forma de pagamento e período nesta interface é aplicado aos itens já carregados; o histórico é carregado página a página e não é baixado integralmente.

## Capacidades sem contrato ativo confirmado

Não foram encontrados nas rotas públicas consultadas da Dashboard API operações para cotar/confirmar mudança de plano de contratos ativos, programar/cancelar mudança, adicionar/reduzir vagas, detalhar cobrança por ID, obter QR Code/PIX copia e cola, confirmar pagamento, trocar forma de pagamento, alterar renovação ou cancelar contrato. O checkout da Landing Page é de nova contratação; esta implementação não o reutiliza para alterar contrato existente.

O frontend existente possui uma experiência de recuperação financeira em `RestrictedDashboard.tsx` que chama `/dashboard/billing/recovery/*`. Essas rotas não aparecem no arquivo de rotas públicas do checkout da Dashboard API auditado nesta tarefa; portanto, foram mantidas fora da integração da página regular e não são declaradas como verificadas aqui. A implementação de recuperação e suas regras de idempotência não foram alteradas.

Para concluir as operações financeiras desejadas, o backend precisa fornecer contratos autenticados e organizacionais para: catálogo público para contratos ativos; cotação e confirmação idempotente de upgrade/downgrade com política de efetivação; alterações programadas e cancelamento; cotação/contratação/redução de capacidade; detalhes e meios de pagamento elegíveis; operações seguras de gestão da forma de pagamento/renovação/cancelamento; e status auditável pós-checkout. Cada resposta deve expor estados de autorização, conflito, expiração, processamento e vínculo com a organização.

## Autorização a validar no backend

A tela regular continua disponível apenas para `OWNER`. Nas rotas lidas, `BILLING_READ` é validado por modo de acesso e `FULL` libera a capability sem verificar papel `OWNER` nessa camada. O Dashboard não oferece a navegação financeira a `SELLER`, mas a validação de papel para leituras financeiras e, especialmente, para futuras mutações precisa ser garantida na API. O frontend não é uma fronteira de autorização.

## Divergência de capacidade/preço

O resumo diferencia vagas do contrato, vagas do item faturado e valores preservados no snapshot histórico. Quando `capacityStatus` retorna `OVER_CAPACITY` ou `ITEM_QUANTITY_MISMATCH`, a tela mantém os fatos reportados e orienta suporte. Nenhuma quantidade ou preço é recalculado localmente para corrigir divergência.
