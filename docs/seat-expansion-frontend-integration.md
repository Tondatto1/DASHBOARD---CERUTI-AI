# Billing API: expansão de licenças (contrato verificado)

Fonte verificada: repositório `eEIevn/Agent_Billing_API`, commit `dc5031d240453ab050109bcb3d751660b273ae2b`.

`docs/seat-expansion.md` não existe nesse commit. O contrato abaixo foi extraído das rotas `src/modules/dashboard/adapters/http/dashboard.routes.ts`, do `SeatExpansionRepository`, do `SeatExpansionUseCase`, do schema Drizzle e dos testes de rotas e casos de uso presentes no mesmo commit. Não foi criado endpoint adicional.

## Rotas e autorização

As três operações usam a sessão autenticada, o header `x-organization-id` e a organização resolvida pelo DashboardSessionAdapter. O backend exige `OWNER` e capacidade `BILLING_READ`; o frontend oculta a ação para SELLER. A resposta é `{ ok: true, data: ... }`.

| Operação | Contrato |
| --- | --- |
| `POST /dashboard/billing/seats/quote` | Body `{ additionalSeats: integer }`, de 1 a 500. O total contratado não pode passar de 500. Não altera contrato nem capacidade. |
| `POST /dashboard/billing/seats/checkout` | Body `{ quoteId: UUID, paymentMethod: "PIX" | "CREDIT_CARD", creditCard?, creditCardHolderInfo? }`. Header obrigatório `Idempotency-Key`, regex `^[A-Za-z0-9][A-Za-z0-9._:-]{7,199}$`. |
| `GET /dashboard/billing/seats/expansions/:expansionId` | Consulta autenticada e limitada à organização selecionada. `expansionId` é UUID. |

Checkout cartão recebe `creditCard` (`holderName`, `number`, `expiryMonth`, `expiryYear`, `ccv`) e `creditCardHolderInfo` (`name`, `email`, `cpfCnpj`, `postalCode`, `addressNumber`, opcional `addressComplement`, `phone`, opcional `mobilePhone`). O contrato não oferece token de cartão nem URL hospedada para essa operação.

## DTO retornado

Cotação, checkout e status retornam o registro de expansão com: `id`, `organizationId`, `contractId`, `plan`, `currentSeats`, `additionalSeats`, `seatsAfterPayment`, `unitMonthlyPrice`, `periodStartsOn`, `periodEndsOn`, `remainingDays`, `periodDays`, `additionalAmount`, `additionalMonthlyEquivalent`, `dueOn`, `quoteValidUntil`, `contractVersion`, `status`, `paymentMethod`, `paymentStatus`, `orderId`, `paymentId`, `invoiceUrl`, `pix`, `appliedAt` e `capacityReviewRequired`.

`pix` é `null` ou `{ payload, encodedImage, expiresAt }`. `dueOn`, início/fim do ciclo e preços são projetados pelo repositório; preço proporcional e equivalente mensal são calculados pelo backend. `quoteValidUntil` vence 15 minutos após emissão.

Status do agregado: `QUOTED`, `CHECKOUT_PENDING`, `PAYMENT_CREATING`, `PAYMENT_PENDING`, `PAYMENT_UNKNOWN`, `PAYMENT_FAILED`, `EXPIRED`, `APPLIED`, `REFUND_PENDING`, `REFUNDED`, `CHARGEBACK`, `CAPACITY_REVIEW_REQUIRED`. Só `APPLIED` significa capacidade disponível. O backend valida pagamento e contrato antes de aplicar capacidade. Estorno/chargeback não remove colaboradores automaticamente.

## Idempotência e erros tratados

A chave de checkout é mantida em memória para a mesma organização, cotação e meio de pagamento. Em timeout ou resultado incerto, o frontend consulta o GET de status da mesma expansão; não reenvia checkout e não gera nova chave/cobrança. Uma nova chave só é criada para uma nova cotação/intenção.

Mensagens específicas cobrem os códigos observados no caso de uso/repositório: `INVALID_ADDITIONAL_SEAT_COUNT`, `SEAT_EXPANSION_CONTRACT_NOT_ELIGIBLE`, `SEAT_EXPANSION_CAPACITY_REVIEW_REQUIRED`, `SEAT_EXPANSION_PRICE_REVIEW_REQUIRED`, `SEAT_EXPANSION_AMOUNT_BELOW_MINIMUM`, `SEAT_EXPANSION_QUOTE_NOT_FOUND`, `SEAT_EXPANSION_QUOTE_UNAVAILABLE`, `SEAT_EXPANSION_QUOTE_EXPIRED`, `SEAT_EXPANSION_CONTRACT_CHANGED`, `SEAT_EXPANSION_PAYMENT_OUTCOME_UNCERTAIN`, `SEAT_EXPANSION_CHECKOUT_IN_PROGRESS`, `SEAT_EXPANSION_PAYMENT_CONFLICT`, `SEAT_EXPANSION_NOT_FOUND`, `PAYMENT_METHOD_NOT_AVAILABLE`, `CREDIT_CARD_DATA_REQUIRED`, `IDEMPOTENCY_KEY_REQUIRED`, `IDEMPOTENCY_CONFLICT`, `ASAAS_CUSTOMER_DOCUMENT_REQUIRED` e `INTERNAL_ERROR`. HTTP 401/403/404/409 e falhas de rede/5xx também recebem tratamento sem repetir escrita automaticamente.

## Atualização do Dashboard

`CAPACITY_CHANGED` aceita os escopos `overview`, `team`, `monitoring` e `billing`. A invalidação é escopada por organização. O status é consultado a cada cinco segundos, com limite de 30 minutos e limpeza do timer ao desmontar/alterar organização. Queries de capacidade, equipe, visão geral, monitoramento e billing só são invalidadas quando o status é `APPLIED` ou chega a invalidação SSE.

## Experiência do pagamento PIX

Enquanto a expansão estiver aberta e o status indicar processamento ou pagamento pendente, o frontend consulta `GET /dashboard/billing/seats/expansions/:expansionId` a cada cinco segundos, por até 30 minutos. Fechar e reabrir o modal na mesma sessão mantém o identificador da expansão e consulta novamente seu estado; fechar a janela não cancela a cobrança.

O QR Code e o código copia e cola são exibidos somente no estado `PAYMENT_PENDING`. Em `PAYMENT_UNKNOWN`, a tela orienta a não pagar novamente e permite consultar a mesma expansão. Somente `APPLIED` mostra a conclusão e invalida capacidade, equipe, visão geral, monitoramento e billing. A disponibilidade exibida após aplicação só é mostrada quando o resumo financeiro atualizado confirma a capacidade nova.

### Cancelamento

O contrato verificado no commit `dc5031d240453ab050109bcb3d751660b273ae2b` documenta cotação, checkout e consulta por `expansionId`, mas não possui operação de cancelamento de expansão. Por isso, a interface não apresenta um botão "Cancelar pedido" nem simula cancelamento local. Uma ação real depende de endpoint e regras de concorrência fornecidos pelo backend; o cancelamento será integrado após a publicação desse contrato.

### Validade do QR Code

A interface usa exclusivamente `pix.expiresAt` para a validade do QR Code e formata esse timestamp no fuso `America/Sao_Paulo`. Ela também rotula separadamente `dueOn` como vencimento original do contrato e `periodStartsOn`/`periodEndsOn` como vigência contratual; nenhum desses campos é apresentado como vencimento da cobrança no provedor. O frontend não converte uma dessas datas na outra nem calcula um prazo local. Em homologação real, foi observado `pix.expiresAt` apresentado como 07/12/2027, enquanto o Asaas informou vencimento da cobrança em 07/12/2026. O contrato de expansão usado pelo frontend não expõe um campo separado para o vencimento da cobrança do Asaas. Sem o payload bruto e o vínculo do `paymentId`, não é possível atribuir a divergência ao mapeamento ou ao provedor; a resposta oficial da Billing API precisa ser comparada com a cobrança correspondente no Asaas. O frontend mantém a validade do QR fornecida pelo contrato e não substitui a data por um prazo arbitrário.

O endpoint atual consulta uma expansão conhecida; não há rota documentada para listar expansões pendentes depois de uma recarga completa da página. A recuperação automática cobre fechar e reabrir o modal enquanto a sessão do Dashboard permanece montada.

## Habilitação

O padrão da expansão é habilitado em `production` e `staging`; não é necessário definir variáveis para disponibilizar a funcionalidade. `VITE_DEPLOY_ENV` serve apenas para validar se a expansão está sendo usada em um ambiente suportado. Se não estiver definido, o valor considerado é `production`. Ambiente desconhecido ou valor inválido para a flag desativa a funcionalidade com segurança.

Para desativar emergencialmente antes do build, defina:

```text
VITE_BILLING_SEAT_EXPANSION_ENABLED=false
```

`VITE_DEPLOY_ENV` não determina a URL da API. A seleção da API de staging ou produção continua sendo feita pela configuração de deploy existente; `VITE_API_PROXY_TARGET` segue reservado ao proxy local. Não derive uma URL de API de `VITE_DEPLOY_ENV`.

PIX e cartão são oferecidos quando a expansão está habilitada. A API permanece responsável pela autorização final do método e pode recusar o checkout, por exemplo com `PAYMENT_METHOD_NOT_AVAILABLE`. O formulário de cartão mantém PAN/CCV somente em estado transitório de componente, sem persistência ou logging; a API recebe esses dados diretamente. A implementação frontend não comprova conformidade PCI nem substitui auditoria operacional do ambiente/Asaas.

A cotação não retorna uma lista de formas de pagamento elegíveis. Por isso, o frontend oferece PIX e cartão quando a expansão está habilitada; o checkout continua sujeito à autorização final do backend e pode retornar `PAYMENT_METHOD_NOT_AVAILABLE`. O seletor apresenta os métodos como opções de radio card, sem dropdown sujeito a corte pelo modal.

O link "Ver fatura" na visão geral usa exclusivamente o `invoiceUrl` de resumo associado ao `contract.sourceOrderId`. O histórico recente de pagamentos, o tipo do pagamento e a fatura de expansão não são usados como fallback. A URL continua validada por `safeInvoiceUrl`.

### Cancelamento de cobrança de expansão

O modal permite ao OWNER autorizado solicitar `POST /dashboard/billing/seats/expansions/{expansionId}/cancel` com corpo `{}` e `x-organization-id`. O identificador enviado é o da expansão. O endpoint é idempotente por expansão e não recebe `Idempotency-Key`. O frontend só apresenta cancelamento concluído quando o POST retorna `status: EXPIRED` com `cancellation.state: CANCELED`, ou o endpoint de status confirma essa projeção; `EXPIRED` sem a projeção significa apenas cotação expirada.

Conflitos e resultados incertos consultam o endpoint de status em tentativas limitadas, respeitando `retryAfterSeconds`. O frontend não repete automaticamente o POST e não altera capacidade otimisticamente. O histórico e o resumo financeiro são invalidados apenas após a confirmação de cancelamento. O PIX usa somente `pix.expiresAt` como validade do QR Code; vencimento da cobrança e período contratual são datas distintas.

Enquanto a resposta da expansão está sem `pix.encodedImage`, a tela de pagamento mostra um skeleton. Se a imagem não aparecer dentro do timeout de 10 segundos, a interface apresenta erro e permite consultar novamente o estado da mesma expansão.
