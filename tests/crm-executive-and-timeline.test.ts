import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { consultantWorkload, executivePriorityDistribution, averageBenchmarkPercent, moneyUnits, unitsMoney } from "../src/dashboard/crm/executive.ts";
import { crmTimelineSpan, monthOffset } from "../src/dashboard/crm/timeline.ts";
import { CRMServerGanttView } from "../src/components/crm/CRMServerGanttView.tsx";
import { CRMServerListView } from "../src/components/crm/CRMServerListView.tsx";
import { CRMExecutivePanel } from "../src/components/crm/CRMExecutivePanel.tsx";
import type { CrmDealRecord } from "../src/dashboard/crm/api.ts";

function record(overrides: Record<string, unknown> = {}): CrmDealRecord {
  return { deal: { id: "d1", organizationId: "org-1", pipelineId: "p1", stageId: "s1", ownerMembershipId: "m1", customerId: "c1", farmId: "f1", title: "Safra real", estimatedAmount: "100000.1250", actualAmount: null, currency: "BRL", priority: "HIGH", probabilityOverride: null, expectedCloseOn: "2027-03-12", outcome: "OPEN", closedAt: null, closedByMembershipId: null, creditedMembershipId: null, lostReason: null, source: null, notes: null, version: 1, createdAt: "2026-11-03T12:00:00Z", updatedAt: "2026-11-03T12:00:00Z", archivedAt: null, ...overrides }, stage: { id: "s1", organizationId: "org-1", pipelineId: "p1", name: "Proposta", sortOrder: 0, color: "#00a83e", defaultProbability: 55, isActive: true, version: 1 }, customer: { id: "c1", displayName: "Produtor real" }, farm: { id: "f1", name: "Fazenda Norte", municipality: "Dourados", state: "MS" }, tags: [{ id: "t1", name: "Soja", color: null }] };
}

test("executive workload aggregates every open deal using decimal units", () => {
  const workload = consultantWorkload([record(), record({ id: "d2", estimatedAmount: "0.0001" }), record({ id: "d3", outcome: "WON", estimatedAmount: "5000.0000" })]);
  assert.deepEqual(workload.get("m1"), { count: 2, volume: 1_000_001_251n });
  assert.equal(unitsMoney(moneyUnits("999999999999.9999")), "999999999999.9999");
});

test("executive priority chart groups urgent with high and excludes closed or archived deals", () => {
  const distribution = executivePriorityDistribution([
    record({ priority: "HIGH" }),
    record({ id: "urgent", priority: "URGENT" }),
    record({ id: "normal", priority: "NORMAL" }),
    record({ id: "low", priority: "LOW" }),
    record({ id: "won", outcome: "WON", priority: "HIGH" }),
    record({ id: "archived", archivedAt: "2026-11-05T10:00:00Z", priority: "LOW" }),
  ]);
  assert.deepEqual(distribution, { high: 2, medium: 1, low: 1 });
});

test("ticket average benchmark uses the actual max scale and has no scale for missing values", () => {
  assert.equal(averageBenchmarkPercent([0n, 100n, 300n]), 44.4);
  assert.equal(averageBenchmarkPercent([]), null);
  assert.equal(averageBenchmarkPercent([0n, 0n]), null);
});

test("timeline uses only creation and expected close dates supplied by the API", () => {
  assert.deepEqual(crmTimelineSpan(record()), { start: "2026-11-03", end: "2027-03-12" });
  assert.deepEqual(crmTimelineSpan(record({ createdAt: "2026-11-04T00:30:00Z" })), { start: "2026-11-03", end: "2027-03-12" });
  assert.equal(crmTimelineSpan(record({ expectedCloseOn: null })), null);
  assert.equal(crmTimelineSpan(record({ expectedCloseOn: "2026-01-01" })), null);
  assert.equal(crmTimelineSpan(record({ expectedCloseOn: "2027-02-30" })), null);
  assert.equal(monthOffset("2026-12", 2), "2027-02");
});

test("List, Gantt, and executive panel render real record fields without invented data", () => {
  const item = record();
  const team = [{ membershipId: "m1", name: "Ana Consultora" }] as never;
  const list = renderToStaticMarkup(React.createElement(CRMServerListView, { records: [item], stages: [item.stage], team, membershipId: "m1", isOwner: false, busy: false, onOpen: () => {}, onEdit: () => {}, onMove: () => {}, onShare: () => {}, onWhatsApp: () => {} }));
  for (const field of ["Safra real", "Produtor real", "Fazenda Norte", "Dourados", "Ana Consultora", "Soja", "55%", "R$ 100.000,13"]) assert.match(list, new RegExp(field.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  const gantt = renderToStaticMarkup(React.createElement(CRMServerGanttView, { records: [item], onOpen: () => {} }));
  assert.match(gantt, /Da criação à previsão de fechamento/);
  assert.match(gantt, /Criado em 2026-11-03/);
  assert.match(gantt, /R\$ 100\.000,13/u);
  const panel = renderToStaticMarkup(React.createElement(CRMExecutivePanel, { metrics: { open: { count: 1, estimatedAmount: "100000.1250", averageEstimatedAmount: "100000.1250" }, closedInPeriod: { wonCount: 0, contractedRevenue: "0" } }, stages: [{ stageId: "s1", stageName: "Proposta", count: 1, estimatedAmount: "100000.1250" }], people: [], records: [item], team, loading: false, period: { from: "2026-11-01", to: "2026-12-01" }, onPeriod: () => {} }));
  assert.match(panel, /Painel executivo de métricas agro/);
  assert.match(panel, /Todos os Negócios/);
  assert.match(panel, /Prioridade Alta/);
  assert.match(panel, /Prioridade Média/);
  assert.match(panel, /Ana Consultora/);
  assert.match(panel, /100%/);
  const unavailable = renderToStaticMarkup(React.createElement(CRMExecutivePanel, { metrics: { open: { count: 1, estimatedAmount: "100000.1250" } }, stages: [], people: [{ ownerMembershipId: "m2", wonCount: 1, contractedRevenue: "500" }], records: [], team, loading: false, workloadError: true, period: { from: "2026-11-01", to: "2026-12-01" }, onPeriod: () => {} }));
  assert.match(unavailable, /Carteiras indisponíveis/);
  assert.doesNotMatch(unavailable, /Consultor não disponível|R\$ 500,00/u);
});

test("executive chart labels describe stage distribution and never infer wins from stage names", () => {
  const openInSalesStage = record({ id: "still-open", stageId: "sales-stage", outcome: "OPEN", estimatedAmount: "82000.00" });
  const panel = renderToStaticMarkup(React.createElement(CRMExecutivePanel, {
    metrics: { open: { count: 1, estimatedAmount: "82000.00", averageEstimatedAmount: "82000.00" }, closedInPeriod: { wonCount: 0, contractedRevenue: "0.00" } },
    stages: [{ stageId: "sales-stage", stageName: "Vendas", count: 1, estimatedAmount: "82000.00" }],
    people: [], records: [openInSalesStage], team: [], loading: false,
    period: { from: "2026-11-01", to: "2026-12-01" }, onPeriod: () => {},
  }));
  assert.match(panel, /Faturamento/);
  assert.match(panel, /Volume aberto por etapa/);
  assert.match(panel, /R\$ 0,00/);
  assert.doesNotMatch(panel, /R\$ 82\.000,00 ganhos/);
  assert.doesNotMatch(panel, /R\$ 500k|width:25%/);
});

test("executive panel displays the API period total without claiming priority-filtered revenue", () => {
  const panel = renderToStaticMarkup(React.createElement(CRMExecutivePanel, {
    metrics: { closedInPeriod: { wonCount: 3, contractedRevenue: "125000.00" } },
    stages: [], people: [], records: [], team: [], loading: false,
    period: { from: "2026-11-01", to: "2026-12-01" }, onPeriod: () => {},
  }));
  assert.match(panel, /R\$ 125\.000,00/);
  assert.match(panel, /3 negócios ganhos/);
});

test("consultants with the same display name stay separated by membership ID", () => {
  const team = [
    { membershipId: "member-a", name: "Consultora Maria" },
    { membershipId: "member-b", name: "Consultora Maria" },
  ] as never;
  const panel = renderToStaticMarkup(React.createElement(CRMExecutivePanel, {
    metrics: { open: { count: 2, estimatedAmount: "300.00", averageEstimatedAmount: "150.00" }, closedInPeriod: { wonCount: 0, contractedRevenue: "0.00" } },
    stages: [], people: [],
    records: [record({ ownerMembershipId: "member-a", estimatedAmount: "100.00" }), record({ id: "d2", ownerMembershipId: "member-b", estimatedAmount: "200.00" })],
    team, loading: false, period: { from: "2026-11-01", to: "2026-12-01" }, onPeriod: () => {},
  }));
  assert.equal((panel.match(/<p title="Consultora Maria" aria-label="Consultora Maria"/g) ?? []).length, 2);
  assert.match(panel, /R\$ 100,00/);
  assert.match(panel, /R\$ 200,00/);
});

test("empty pipeline uses neutral metric states without zero-valued charts or a fabricated sales goal", () => {
  const panel = renderToStaticMarkup(React.createElement(CRMExecutivePanel, {
    metrics: { open: { count: 0, estimatedAmount: "0.00", averageEstimatedAmount: null }, closedInPeriod: { wonCount: 0, contractedRevenue: null } },
    stages: [], people: [], records: [], team: [], loading: false,
    period: { from: "2026-11-01", to: "2026-12-01" }, onPeriod: () => {},
  }));
  assert.match(panel, /Sem negócios em aberto/);
  assert.match(panel, /Faixa da carteira: — a —/);
  assert.match(panel, /Faturamento[\s\S]*?—/);
  assert.doesNotMatch(panel, /Meta:|500k|width:25%/);
});
