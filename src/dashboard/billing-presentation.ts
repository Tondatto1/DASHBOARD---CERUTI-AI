import type {
  DashboardBillingFact,
  DashboardBillingSeatFact,
  DashboardPlan,
} from "../auth/api";

const planLabels: Record<DashboardPlan, string> = {
  monthly: "Mensal",
  semiannual: "Semestral",
  annual: "Anual",
};

const financialLabels: Record<string, string> = {
  PENDING: "Aguardando pagamento",
  ACTIVE: "Contrato ativo",
  PAYMENT_RETRY: "Pagamento em processamento",
  PAST_DUE: "Pagamento em atraso",
  SUSPENDED: "Contrato suspenso",
  CANCELED: "Contrato cancelado",
  EXPIRED: "Contrato encerrado",
  REFUNDED: "Pagamento reembolsado",
  CHARGEBACK: "Pagamento contestado",
};

const accessLabels: Record<string, string> = {
  FULL: "Acesso completo",
  BILLING_ONLY: "Acesso restrito à cobrança",
  RECOVERY_ONLY: "Acesso em recuperação",
  DENIED: "Acesso indisponível",
};

const methodLabels: Record<string, string> = {
  PIX: "PIX",
  CREDIT_CARD: "Cartão de crédito",
  BOLETO: "Boleto bancário",
  BANK_TRANSFER: "Transferência bancária",
};

const paymentLabels: Record<string, string> = {
  pending: "Pendente",
  confirmed: "Confirmado",
  received: "Recebido",
  overdue: "Em atraso",
  refunded: "Reembolsado",
  chargeback: "Contestado",
  canceled: "Cancelado",
  failed: "Não concluído",
  scheduled: "Agendado",
};

export function billingPlanLabel(plan: string | null | undefined) {
  return plan && plan in planLabels ? planLabels[plan as DashboardPlan] : "Plano não identificado";
}

export function billingFrequencyLabel(frequency: string | null | undefined) {
  const labels: Record<string, string> = { monthly: "Mensal", semiannual: "Semestral", annual: "Anual" };
  return frequency ? labels[frequency] ?? null : null;
}

export function isConfirmedBillingPayment(status: string | null | undefined) {
  return status?.toLowerCase() === "confirmed" || status?.toLowerCase() === "received";
}

export function billingFinancialStatusLabel(status: string | null | undefined) {
  return status ? financialLabels[status] ?? "Situação financeira indisponível" : "Situação financeira indisponível";
}

export function billingAccessModeLabel(mode: string | null | undefined) {
  return mode ? accessLabels[mode] ?? "Situação de acesso indisponível" : "Situação de acesso indisponível";
}

export function billingPaymentMethodLabel(method: string | null | undefined) {
  return method ? methodLabels[method] ?? "Forma não identificada" : null;
}

export function billingPaymentStatusLabel(status: string | null | undefined) {
  return status ? paymentLabels[status.toLowerCase()] ?? "Situação do pagamento indisponível" : null;
}

export function billingRenewalLabel(mode: string | null | undefined) {
  if (mode === "MANUAL") return "Pagamento antecipado, sem renovação automática identificada";
  if (mode === "LEGACY_RECURRING") return "Renovação recorrente conforme o contrato";
  return "Condição de renovação indisponível";
}

export function billingSeatCount(fact: DashboardBillingSeatFact | null | undefined): number | null {
  if (typeof fact === "number" && Number.isSafeInteger(fact) && fact >= 0) return fact;
  if (!fact || typeof fact !== "object" || fact.state !== "KNOWN") return null;
  return typeof fact.value === "number" && Number.isSafeInteger(fact.value) && fact.value >= 0 ? fact.value : null;
}

export function formatBillingMoney(amount: string | null | undefined, currency: string | null | undefined) {
  if (!amount || !currency || !/^-?\d+(?:\.\d{1,4})?$/u.test(amount)) return null;
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) return null;
  try {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency }).format(numeric);
  } catch {
    return null;
  }
}

export function formatCivilBillingDate(value: string | null | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(date);
}

export function formatBillingInstant(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

export function knownFact<T>(fact: DashboardBillingFact<T> | null | undefined): T | null {
  return fact?.state === "KNOWN" ? fact.value : null;
}
