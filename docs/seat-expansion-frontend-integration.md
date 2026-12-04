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

O contrato verificado no commit `dc5031d240453ab050109bcb3d751660b273ae2b` documenta cotação, checkout e consulta por `expansionId`, mas não possui operação de cancelamento de expansão. Por isso, a interface não apresenta um botão "Cancelar pedido" nem simula cancelamento local. Uma ação real depende de endpoint e regras de concorrência fornecidos pelo backend.

### Validade do QR Code

A interface usa exclusivamente `pix.expiresAt` para a validade do QR Code, formatado como timestamp no fuso `America/Sao_Paulo`. `dueOn` é o vencimento original do contrato e não é usado como expiração do PIX. O código não calcula um prazo local. O relato de validade em 07/12/2027 não pode ser confirmado como erro de formatação sem o payload da expansão; se `pix.expiresAt` da resposta contiver esse timestamp, a origem está no dado da Billing API e precisa ser conferida no backend/provedor. Nenhuma data arbitrária é aplicada pelo frontend.

O endpoint atual consulta uma expansão conhecida; não há rota documentada para listar expansões pendentes depois de uma recarga completa da página. A recuperação automática cobre fechar e reabrir o modal enquanto a sessão do Dashboard permanece montada.

## Habilitação

O padrão da expansão é habilitado em `production` e `staging`; não é necessário definir variáveis para disponibilizar a funcionalidade. `VITE_DEPLOY_ENV` serve apenas para validar se a expansão está sendo usada em um ambiente suportado. Se não estiver definido, o valor considerado é `production`. Ambiente desconhecido ou valor inválido para a flag desativa a funcionalidade com segurança.

Para desativar emergencialmente antes do build, defina:

```text
VITE_BILLING_SEAT_EXPANSION_ENABLED=false
```

`VITE_DEPLOY_ENV` não determina a URL da API. A seleção da API de staging ou produção continua sendo feita pela configuração de deploy existente; `VITE_API_PROXY_TARGET` segue reservado ao proxy local. Não derive uma URL de API de `VITE_DEPLOY_ENV`.

O checkout por cartão continua exigindo a flag independente `VITE_BILLING_SEAT_EXPANSION_CARD_ENABLED=true`. Não habilitar essa opção sem revisão de segurança e conformidade do checkout transparente. O formulário mantém PAN/CCV somente em estado transitório de componente, sem persistência ou logging; a API, porém, recebe esses dados diretamente. A implementação frontend não comprova conformidade PCI nem substitui auditoria operacional do ambiente/Asaas.

A cotação não retorna uma lista de formas de pagamento elegíveis. Por isso, o frontend mantém PIX como padrão e só oferece cartão quando a flag independente acima está explicitamente habilitada; o checkout continua sujeito à autorização final do backend e pode retornar `PAYMENT_METHOD_NOT_AVAILABLE`. O seletor apresenta os métodos habilitados como opções de radio card, sem dropdown sujeito a corte pelo modal.
