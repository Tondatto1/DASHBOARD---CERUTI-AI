import type { CrmDealInteractionInput, CrmDealInteractionType } from "./api";

export const CRM_DEAL_INTERACTION_TYPES: Array<{ value: CrmDealInteractionType; label: string; supportsProduct: boolean; icon: "note" | "product" | "offer" | "call" | "meeting" | "visit" | "followUp" }> = [
  { value: "NOTE", label: "Observação", supportsProduct: false, icon: "note" },
  { value: "PRODUCT_MENTIONED", label: "Produto mencionado", supportsProduct: true, icon: "product" },
  { value: "OFFER_MADE", label: "Oferta realizada", supportsProduct: true, icon: "offer" },
  { value: "CALL", label: "Ligação", supportsProduct: false, icon: "call" },
  { value: "MEETING", label: "Reunião", supportsProduct: false, icon: "meeting" },
  { value: "VISIT", label: "Visita", supportsProduct: false, icon: "visit" },
  { value: "FOLLOW_UP_COMPLETED", label: "Follow-up concluído", supportsProduct: false, icon: "followUp" },
];

export function dealInteractionType(type: CrmDealInteractionType) {
  return CRM_DEAL_INTERACTION_TYPES.find((item) => item.value === type) ?? CRM_DEAL_INTERACTION_TYPES[0]!;
}

export type DealInteractionErrorState = { kind: "disabled" | "forbidden" | "error"; message: string };
export type DealInteractionDraft = { type: CrmDealInteractionType; content: string; title: string; productName: string; occurredAt: string };
export type DealInteractionDraftErrors = Partial<Record<"content" | "title" | "productName" | "occurredAt", string>>;

export function buildDealInteractionInput(draft: DealInteractionDraft): { input?: CrmDealInteractionInput; errors: DealInteractionDraftErrors } {
  const errors: DealInteractionDraftErrors = {};
  const content = draft.content.trim();
  const title = draft.title.trim();
  const productName = draft.productName.trim();
  const supportsProduct = dealInteractionType(draft.type).supportsProduct;
  if (!content) errors.content = "Informe a descrição da interação.";
  else if (content.length > 10_000) errors.content = "Use até 10.000 caracteres.";
  if (title.length > 240) errors.title = "Use até 240 caracteres.";
  if (supportsProduct && productName.length > 240) errors.productName = "Use até 240 caracteres.";
  let occurredAt: string | undefined;
  if (draft.occurredAt) {
    const date = new Date(draft.occurredAt);
    if (Number.isNaN(date.getTime())) errors.occurredAt = "Confira a data e o horário informados.";
    else occurredAt = date.toISOString();
  }
  if (Object.keys(errors).length) return { errors };
  return { input: { type: draft.type, content, ...(title ? { title } : {}), ...(supportsProduct && productName ? { productName } : {}), ...(occurredAt ? { occurredAt } : {}) }, errors };
}

export function dealInteractionErrorState(error: unknown): DealInteractionErrorState {
  const api = error as { status?: number; code?: string } | null;
  if (api?.code === "CRM_FEATURE_DISABLED") return { kind: "disabled", message: "O histórico de interações está desabilitado para esta organização." };
  if (api?.status === 401) return { kind: "forbidden", message: "Sua sessão expirou. Entre novamente para consultar o histórico." };
  if (api?.status === 403 || api?.code === "CRM_ACTION_FORBIDDEN") return { kind: "forbidden", message: "Seu perfil não tem acesso a este histórico de interações." };
  if (api?.status === 404 || api?.code === "CRM_DEAL_NOT_FOUND") return { kind: "forbidden", message: "Esta oportunidade não está disponível para sua organização." };
  return { kind: "error", message: "Não foi possível carregar o histórico. Verifique sua conexão e tente novamente." };
}

export function isUncertainDealInteractionCreate(error: unknown) {
  const api = error as { status?: number; code?: string } | null;
  return !api || api.status === undefined || api.status >= 500 || api.code === "CRM_INTERACTION_RESULT_UNCERTAIN" || api.code === "IDEMPOTENCY_REQUEST_IN_PROGRESS";
}
