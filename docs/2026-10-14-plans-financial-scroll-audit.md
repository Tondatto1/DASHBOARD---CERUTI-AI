# Planos: diagnóstico de rolagem e consistência financeira

Data: 14/10/2026. Escopo: frontend e leitura do código do backend. Não houve acesso ao banco, alteração na Billing API, criação de pagamento ou operação financeira.

## Rolagem: evidência e limite da conclusão

A captura enviada tem duas barras, mas a duplicação não se reproduziu no código atual. As portas localhost:3000 e localhost:3001 serviram a mesma prévia temporária deste checkout, com os componentes reais do Dashboard e dados de teste. A sessão autenticada do navegador do usuário não foi acessada; portanto não é possível atribuir uma causa confirmada à segunda barra da captura, nem atribuí-la à existência de dois servidores. Conferir a árvore DOM e a versão carregada na aba autenticada se persistir depois do recarregamento.

O shell já limita a área autenticada em `App.tsx` com `h-dvh`, mantém a cadeia `h-full min-h-0` até o Dashboard e define `overflow-y-auto` no conteúdo de `main`. A sidebar mantém sua navegação independente; listas/painéis podem ter rolagem local. O suporte é fixo, respeita a safe area e não acrescentou altura ao documento nas medições.

Foi reproduzido um problema distinto: nas telas curtas o footer não consumia o espaço flexível restante e deixava área vazia abaixo. Antes: 295 px após o footer em Equipe e 544 px em Monitoramento, em 1440 × 1000. Correção: `footer` semântico com `mt-auto shrink-0`, mantendo o conteúdo principal como responsável pela rolagem. Nenhum estilo global de overflow no body foi adicionado.

Após a correção, Visão geral, Equipe, Monitoramento, Calendário, CRM e Planos foram carregados no navegador com fixtures, nos três tamanhos:

| Viewport | Altura do documento | Regiões principais de rolagem | Espaço após footer |
| --- | --- | --- | --- |
| 1440 × 1000 | 1000 px | 1 | 32 px de padding |
| 834 × 1112 | 1112 px | 1 | 24 px de padding |
| 390 × 844 | 844 px | 1 | 14 px de padding |

Não houve overflow horizontal. A inspeção comprova o comportamento do shell atual com dados de teste, sem comprovar a sessão ou os dados reais de staging. As métricas e capturas foram salvas nos artefatos locais da tarefa; a prévia temporária foi removida após a inspeção.

## Origem dos campos financeiros

Referências do backend lidas, sem modificação: `Ceruti_API-dashboard-mvp/src/modules/dashboard/repository/dashboard-read.repository.ts` (`getBillingSummary`) e `src/modules/dashboard/usecases/dashboard-billing-summary.ts` (`projectDashboardBillingSummary`).

| Campo da API | Origem persistida / regra do backend |
| --- | --- |
| `contract.id`, `contract.sourceOrderId` | Contrato corrente de `organization_billing_contracts`, produto `agent_campo`, `effective_to IS NULL`; vínculo `source_order_id` |
| `seats.contracted` | `organization_billing_contracts.contracted_seats` |
| `seats.occupied` | Contagem de `agent_access_assignments` da organização, Agent Campo, estados `RESERVED`, `PROVISIONING`, `ACTIVE`, `SUSPENDED`, `CHANGE_PENDING`, `REVOKE_PENDING` |
| `seats.available` | Backend: `max(contracted - occupied, 0)` |
| `seats.capacityStatus` | `ITEM_QUANTITY_MISMATCH` quando `order_items.quantity != organization_billing_contracts.contracted_seats`; excesso de ocupação tem prioridade e usa `OVER_CAPACITY` |
| `pricing.unitMonthlyAmount` | `order_items.unit_monthly_amount` do item do produto contratado |
| `pricing.monthlyEquivalentAmount` | `order_items.monthly_amount` |
| `pricing.cycleTotalAmount` | `order_items.contractual_total_amount` |
| `pricing.contractMonths` | `order_items.contract_months`, sem dedução por datas |
| `contract.plan` | Resolução do backend com `order_items.billing_frequency` e modo de acesso |
| `frequency` | `orders.frequency`, campo legado ainda usado para o rótulo de periodicidade |

O frontend formata as strings monetárias e apresenta as três contagens recebidas. O único cálculo local de vagas é a porcentagem visual de ocupação; não calcula disponibilidade nem multiplica valores para substituir os totais do contrato.

## Cenário informado: 3 vagas, unitário 57, total 114

Os valores foram fornecidos pelo usuário como cenário real de staging; não foram consultados diretamente no banco nesta tarefa. A origem da diferença está entre as projeções do contrato corrente e do item do pedido, não em uma multiplicação do frontend. O alerta informa precisamente que a quantidade do item difere das 3 vagas do contrato. 114 / 57 corresponde numericamente a duas unidades, mas isso não comprova sozinho que `order_items.quantity` seja 2: é necessário conferir o registro e a integridade dos valores persistidos.

Registros a revisar no staging, usando o `organizationId` selecionado e os IDs `contract.id` / `contract.sourceOrderId` retornados pelo resumo:

1. Contrato corrente `organization_billing_contracts`: `organization_id`, `product_code`, `effective_to`, `contracted_seats`, `source_order_id`, `financial_status`, `dashboard_access_mode`, `paid_until`.
2. Pedido vinculado `orders`: `id`, `customer_id` (coerente com `organizations.billing_customer_id`), `frequency`, `payment_flow`, `access_starts_on`, `access_ends_at`, `first_paid_on`, `first_paid_at`, `first_paid_at_semantics`.
3. Item desse pedido com o mesmo `product_code`: `quantity`, `billing_frequency`, `unit_monthly_amount`, `monthly_amount`, `contractual_total_amount`, `contract_months`, `catalog_version` e snapshot comercial. Verificar se o contrato foi ampliado manualmente para 3 vagas mantendo um item originalmente precificado para outra quantidade, ou se o seed/provisionamento gerou registros inconsistentes.
4. Assignments da organização: confirmar quais três registros consomem vagas segundo a política acima. Suspensão e revogação pendente também consomem capacidade.
5. `order_payments` do pedido: conferir os pagamentos efetivamente registrados e seus estados; totais do pedido e vigência não comprovam pagamento.

Os IDs concretos não foram enviados nem obtidos; não há evidência suficiente para apontar um UUID específico ou afirmar qual registro deve ser alterado. A revisão precisa respeitar o contrato comercial pretendido e os snapshots históricos. Não basta substituir o total por 171 ou retirar o alerta. O frontend conserva 57, 114, 3/3/0 e a mensagem enquanto o backend mantiver esses fatos.

## Vigência estendida e ciclo financeiro

O cenário informado contém modalidade Mensal, acesso desde 18/09/2026 e acesso até 13/11/2026, com extensão administrativa em staging. A interface agora usa **Período de acesso**, **Acesso desde** e **Acesso até**. Nenhum ciclo de dois meses ou pagamento adicional é inferido.

No backend, `contract.periodStartsOn` prioriza `orders.access_starts_on`, depois `first_paid_on`, depois a data civil de um `first_paid_at` com semântica `actual_instant`. `periodEndsAt` usa `orders.access_ends_at` e, na ausência dele, `organization_billing_contracts.paid_until`; `periodEndSource` identifica qual dessas origens foi selecionada. Para contratos pré-pagos, a projeção também exige início confiável para exibir o término.

Revisar as duas datas de término e a precedência: estender apenas `paid_until` não muda a data exibida se `orders.access_ends_at` já existir. O frontend conserva o início civil e formata o término UTC em America/Sao_Paulo. A fronteira de acesso não é tratada como próxima cobrança ou confirmação de pagamento.

Pendências de contrato de API: o resumo não identifica o motivo/origem administrativa da extensão nem fornece um intervalo completo de ciclo financeiro pago separado da vigência atual. Para distinguir concessão administrativa de período pago, o backend precisaria expor essa informação explícita e auditável. `periodEndSource` informa a coluna de origem, não o motivo da extensão. Nenhum campo novo foi inventado no frontend.

## Alterações locais

- Footer no final da área disponível, sem mudar sidebar, header ou widget.
- Comparação de planos usa Calendário Inteligente; `automaticScheduling`, permissions e contratos continuam iguais. Nenhuma integração Google/Outlook foi anunciada ou implementada.
- Forma de pagamento usa o formatador centralizado: `PIX`, sem o prefixo redundante.
- Rótulos de acesso corrigidos, layout e valores preservados.
- Testes cobrem os métodos, o cenário inconsistente 57/114/3, datas e estados de acesso.

## Verificação final

94 testes afetados passaram: Planos, rolagem, layout mobile, sessão/organização, modos financeiros, métodos de pagamento, datas, Equipe, Monitoramento e gates comerciais. Typecheck e build passaram; o build mantém o aviso de chunk acima de 500 kB. `git diff --check` passou. Não foi executada uma consulta ao banco nem um teste autenticado de staging. Sem commit, push ou deploy.
