import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CRM_DEAL_INTERACTION_TYPES, buildDealInteractionInput, dealInteractionErrorState, isUncertainDealInteractionCreate } from "../src/dashboard/crm/deal-interactions.ts";
import type { CrmDealInteractionType } from "../src/dashboard/crm/api.ts";
import { CRMDealInteractionItem, CRMDealInteractionsPanel } from "../src/components/crm/CRMDealInteractionsPanel.tsx";

test("interaction filters and form cover the seven API-supported types", () => {
  assert.deepEqual(CRM_DEAL_INTERACTION_TYPES.map(({ value }) => value), [
    "NOTE", "PRODUCT_MENTIONED", "OFFER_MADE", "CALL", "MEETING", "VISIT", "FOLLOW_UP_COMPLETED",
  ] satisfies CrmDealInteractionType[]);
  assert.deepEqual(CRM_DEAL_INTERACTION_TYPES.map(({ label }) => label), [
    "Observação", "Produto mencionado", "Oferta realizada", "Ligação", "Reunião", "Visita", "Follow-up concluído",
  ]);
});

test("API error codes map to feature, permission, and recoverable network states", () => {
  assert.equal(dealInteractionErrorState({ status: 403, code: "CRM_FEATURE_DISABLED" }).kind, "disabled");
  assert.equal(dealInteractionErrorState({ status: 403, code: "CRM_ACTION_FORBIDDEN" }).kind, "forbidden");
  assert.equal(dealInteractionErrorState({ status: 503, code: "CRM_INTERACTION_UNAVAILABLE" }).kind, "error");
  assert.equal(dealInteractionErrorState(new TypeError("fetch failed")).kind, "error");
});

test("uncertain writes and in-progress idempotency conflicts keep the same attempt eligible for retry", () => {
  assert.equal(isUncertainDealInteractionCreate(new TypeError("fetch failed")), true);
  assert.equal(isUncertainDealInteractionCreate({ status: 503, code: "CRM_INTERACTION_RESULT_UNCERTAIN" }), true);
  assert.equal(isUncertainDealInteractionCreate({ status: 409, code: "IDEMPOTENCY_REQUEST_IN_PROGRESS" }), true);
  assert.equal(isUncertainDealInteractionCreate({ status: 400, code: "CRM_VALIDATION_ERROR" }), false);
});

test("only product mentions and offers can carry a product name", () => {
  assert.equal(CRM_DEAL_INTERACTION_TYPES.find(({ value }) => value === "PRODUCT_MENTIONED")?.supportsProduct, true);
  assert.equal(CRM_DEAL_INTERACTION_TYPES.find(({ value }) => value === "OFFER_MADE")?.supportsProduct, true);
  assert.equal(CRM_DEAL_INTERACTION_TYPES.find(({ value }) => value === "NOTE")?.supportsProduct, false);
});

test("builds contract-valid input and only includes an ISO date and allowed product", () => {
  const offer = buildDealInteractionInput({ type: "OFFER_MADE", content: " Apresentei a proposta. ", title: " Oferta ", productName: " Nutri 200 ", occurredAt: "2026-11-19T11:46" });
  assert.deepEqual(offer, { input: { type: "OFFER_MADE", content: "Apresentei a proposta.", title: "Oferta", productName: "Nutri 200", occurredAt: new Date("2026-11-19T11:46").toISOString() }, errors: {} });
  const note = buildDealInteractionInput({ type: "NOTE", content: "Registro", title: "", productName: "ignored", occurredAt: "" });
  assert.deepEqual(note, { input: { type: "NOTE", content: "Registro" }, errors: {} });
});

test("validates required interaction description and API length limits", () => {
  assert.deepEqual(buildDealInteractionInput({ type: "NOTE", content: "  ", title: "t".repeat(241), productName: "", occurredAt: "" }).errors, {
    content: "Informe a descrição da interação.", title: "Use até 240 caracteres.",
  });
  assert.equal(buildDealInteractionInput({ type: "NOTE", content: "x".repeat(10_001), title: "", productName: "", occurredAt: "" }).errors.content, "Use até 10.000 caracteres.");
});

test("timeline exposes compact type and period filters without the redundant description", () => {
  const client = { listDealInteractions: async () => ({ items: [], nextCursor: null }), createDealInteraction: async () => ({ result: {} as never, replayed: false }) };
  const markup = renderToStaticMarkup(React.createElement(CRMDealInteractionsPanel, { client, dealId: "d1", archived: false, canCreate: true }));
  for (const label of ["Todas as interações", "Ofertas", "Ligações", "Reuniões", "Visitas", "Observações", "Produtos mencionados", "Follow-up concluído", "Registrar interação", "Carregando histórico de interações", "Período"]) assert.match(markup, new RegExp(label));
  assert.doesNotMatch(markup, /Ações comerciais já realizadas nesta oportunidade/);
  assert.doesNotMatch(markup, /crm-interaction-from|crm-interaction-to/);
  assert.doesNotMatch(markup, /Registrar interação comercial|<h4[^>]*>Registrar interação<\/h4>/);
});

test("renders the seven interaction types with title, description, author, timestamp, and optional product", () => {
  const labels = ["Observação", "Produto mencionado", "Oferta realizada", "Ligação", "Reunião", "Visita", "Follow-up concluído"];
  const markup = labels.map((_, index) => renderToStaticMarkup(React.createElement(CRMDealInteractionItem, {
    item: { id: `i${index}`, organizationId: "org1", dealId: "d1", authorMembershipId: "m1", author: { membershipId: "m1", userId: "u1", name: "Ana Silva" }, type: CRM_DEAL_INTERACTION_TYPES[index]!.value, title: "Contato realizado", content: "Conversei sobre a oportunidade.", productName: index === 2 ? "Nutri 200" : null, occurredAt: "2026-11-19T14:46:00Z", createdAt: "2026-11-19T14:46:02Z" },
    index, total: labels.length, reduceMotion: true,
  })));
  for (let index = 0; index < markup.length; index++) {
    assert.match(markup[index]!, new RegExp(labels[index]!));
    for (const value of ["Contato realizado", "Conversei sobre a oportunidade.", "Ana Silva", "19 de nov. de 2026"]) assert.match(markup[index]!, new RegExp(value));
  }
  assert.match(markup[2]!, /Nutri 200/);
});

test("archived deals remain readable while creation is unavailable", () => {
  const client = { listDealInteractions: async () => ({ items: [], nextCursor: null }), createDealInteraction: async () => ({ result: {} as never, replayed: false }) };
  const markup = renderToStaticMarkup(React.createElement(CRMDealInteractionsPanel, { client, dealId: "d1", archived: true, canCreate: true }));
  assert.match(markup, /Oportunidade arquivada/);
  assert.doesNotMatch(markup, /Registrar interação/);
});

test("SELLER access without deal ownership does not expose the create control", () => {
  const client = { listDealInteractions: async () => ({ items: [], nextCursor: null }), createDealInteraction: async () => ({ result: {} as never, replayed: false }) };
  const markup = renderToStaticMarkup(React.createElement(CRMDealInteractionsPanel, { client, dealId: "d1", archived: false, canCreate: false }));
  assert.doesNotMatch(markup, /Registrar interação/);
});
