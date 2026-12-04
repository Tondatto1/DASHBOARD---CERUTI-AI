import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CRMFinishedDealsView } from "../src/components/crm/CRMFinishedDealsView";
import type { CrmDealRecord } from "../src/dashboard/crm/api";

function record(id: string, outcome: "WON" | "LOST", overrides: Record<string, unknown> = {}): CrmDealRecord {
  return {
    deal: { id, organizationId: "org-1", pipelineId: "pipeline-1", stageId: "stage-1", ownerMembershipId: "member-1", customerId: "customer-1", farmId: "farm-1", title: `Oportunidade ${id}`, estimatedAmount: "12000.00", actualAmount: outcome === "WON" ? "10000.00" : null, currency: "BRL", priority: "NORMAL", probabilityOverride: null, expectedCloseOn: null, outcome, closedAt: "2026-11-09T20:00:00Z", closedByMembershipId: "member-1", creditedMembershipId: null, lostReason: null, source: null, notes: null, version: 1, createdAt: "2026-10-01T12:00:00Z", updatedAt: "2026-11-09T20:00:00Z", archivedAt: null, ...overrides },
    stage: { id: "stage-1", organizationId: "org-1", pipelineId: "pipeline-1", name: "Negociação", sortOrder: 1, color: null, defaultProbability: 70, isActive: true, version: 1 },
    customer: { id: "customer-1", displayName: "Produtor Aurora" },
    farm: { id: "farm-1", name: "Fazenda Boa Vista", municipality: "Dourados", state: "MS" },
  };
}

function render(records: CrmDealRecord[]) {
  return renderToStaticMarkup(React.createElement(CRMFinishedDealsView, {
    records, team: [{ membershipId: "member-1", name: "Ana Consultora" }] as never,
    outcomeFilter: "ALL", onOutcomeFilter: () => {}, onOpen: () => {},
  }));
}

test("finished deals view renders translated result, real linked fields, and accessible responsive detail actions", () => {
  const markup = render([record("won-1", "WON"), record("lost-1", "LOST")]);
  for (const text of ["Negócios finalizados", "Acompanhe oportunidades ganhas e perdidas e analise seus resultados comerciais.", "Negócios ganhos", "Negócios perdidos", "Valor total ganho", "Taxa de ganho", "R$ 10.000,00", "Valor contratado, não representa recebimento", "50%", "Histórico de negócios", "Negócio", "Cliente", "Resultado", "Valor", "Data de fechamento", "Responsável", "Ganho", "Perdido", "Produtor Aurora", "Fazenda Boa Vista", "Ana Consultora", "09/11/2026", "Abrir detalhes da oportunidade Oportunidade won-1", "sm:grid-cols-2", "lg:grid-cols-4"]) assert.ok(markup.includes(text), `rendered view should include ${text}`);
  assert.doesNotMatch(markup, />WON<|>LOST</);
  assert.doesNotMatch(markup, /O período e o responsável seguem os filtros da barra acima; o período considera a data efetiva de fechamento\./u);
  assert.match(markup, /aria-pressed="true"/);
  assert.match(markup, /<table/);
});

test("finished deals view safely presents absent customer, farm, amount, closure date, and owner", () => {
  const item = record("lost-2", "LOST", { actualAmount: null, estimatedAmount: null, closedAt: null, customerId: null, farmId: null, ownerMembershipId: "missing-member" });
  const withoutLinks = { ...item, customer: null, farm: null };
  const markup = render([withoutLinks]);
  assert.equal(markup.match(/—/gu)?.length, 4);
  assert.doesNotMatch(markup, /Cliente:|Fazenda:/);
});

test("result tabs filter history while indicators remain based on all globally filtered outcomes", () => {
  const markup = renderToStaticMarkup(React.createElement(CRMFinishedDealsView, {
    records: [record("won-1", "WON")], summaryRecords: [record("won-1", "WON"), record("lost-1", "LOST")],
    team: [{ membershipId: "member-1", name: "Ana Consultora" }] as never,
    outcomeFilter: "WON", onOutcomeFilter: () => {}, onOpen: () => {},
  }));
  assert.match(markup, /50%/);
  assert.match(markup, /1 resultado/);
  assert.match(markup, />Ganho</);
  assert.doesNotMatch(markup, />Perdido</);
});

test("finished-deals loading uses compact metric and history skeletons", () => {
  const markup = renderToStaticMarkup(React.createElement(CRMFinishedDealsView, {
    records: [], team: [], outcomeFilter: "ALL", onOutcomeFilter: () => {}, onOpen: () => {}, loading: true,
  }));
  assert.match(markup, /aria-busy="true"/);
  assert.match(markup, /ceruti-skeleton/);
});

test("finished-deals distinguishes no records, filtered empty, and retryable errors", () => {
  const renderState = (props: Record<string, unknown>) => renderToStaticMarkup(React.createElement(CRMFinishedDealsView, {
    records: [], team: [], outcomeFilter: "ALL", onOutcomeFilter: () => {}, onOpen: () => {}, ...props,
  }));
  assert.match(renderState({}), /Nenhum negócio finalizado ainda/);
  assert.match(renderState({ hasFinishedDeals: true, hasActiveFilters: true, onClearFilters: () => {} }), /Nenhum resultado encontrado/);
  assert.match(renderState({ error: "Falha ao carregar", onRetry: () => {} }), /role="alert"/);
  assert.match(renderState({ error: "Falha ao carregar", onRetry: () => {} }), /Tentar novamente/);
});

test("finished-deals never shows an invented percentage or revenue for missing values", () => {
  const markup = render([record("won-no-amount", "WON", { actualAmount: null })]);
  assert.doesNotMatch(markup, /NaN/);
  assert.match(markup, /Há negócio ganho sem valor final informado\./);
  assert.ok((markup.match(/>—</gu) ?? []).length >= 2, "missing won revenue and missing row amount should use an em dash");
  const empty = render([]);
  assert.doesNotMatch(empty, /NaN/);
  assert.match(empty, /Taxa de ganho/);
});
