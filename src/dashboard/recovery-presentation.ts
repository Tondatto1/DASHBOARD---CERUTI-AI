import type { DashboardRecoveryAttempt } from "../auth/api";

export function recoveryAttemptMessage(attempt: DashboardRecoveryAttempt) {
  if (attempt.accessRestored && attempt.status === "ACCESS_RESTORED" && attempt.projectionStatus === "COMPLETED") {
    return { kind: "pending" as const, title: "Contrato atualizado; confirmando a sessão", message: "A Billing API concluiu a projeção do contrato. A sessão será atualizada para confirmar a liberação operacional." };
  }
  if (attempt.status === "CAPACITY_RESOLUTION_REQUIRED") {
    return { kind: "attention" as const, title: "A equipe excede a capacidade", message: "O pagamento não removeu vendedores. Fale com o suporte para resolver a capacidade e concluir a ativação." };
  }
  if (attempt.status === "RESOLUTION_REQUIRED") {
    return { kind: "attention" as const, title: "Recuperação precisa de análise", message: "A cobrança foi registrada, mas a organização ainda precisa de uma resolução antes da liberação." };
  }
  if (attempt.status === "PROJECTION_PENDING" || attempt.status === "PAYMENT_CONFIRMED" || attempt.projectionStatus === "PENDING") {
    return { kind: "pending" as const, title: "Pagamento confirmado; atualização pendente", message: "A cobrança foi confirmada. O Dashboard será liberado depois que a atualização do contrato for concluída." };
  }
  if (attempt.status === "PAYMENT_UNKNOWN" || attempt.paymentStatus === "UNKNOWN") {
    return { kind: "pending" as const, title: "Pagamento em confirmação", message: "Ainda não foi possível confirmar o resultado. Acompanhe esta tentativa; não inicie outra cobrança." };
  }
  if (attempt.status === "PAYMENT_PENDING" || attempt.status === "CHECKOUT_PENDING" || attempt.paymentStatus === "PENDING") {
    return { kind: "pending" as const, title: "Pagamento pendente", message: "Conclua o pagamento e aguarde a confirmação da Billing API." };
  }
  if (attempt.status === "PAYMENT_FAILED" || attempt.paymentStatus === "FAILED") {
    return { kind: "error" as const, title: "Pagamento não concluído", message: "A tentativa não confirmou o pagamento. Você pode iniciar uma nova tentativa." };
  }
  return { kind: "pending" as const, title: "Recuperação em andamento", message: "Aguarde a atualização do estado desta tentativa." };
}
