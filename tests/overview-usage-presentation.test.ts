import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { Overview } from "../src/components/Overview.tsx";
import type { DashboardOverview } from "../src/auth/api.ts";
import { categoryPresentation, planPeriodComparison } from "../src/dashboard/overview.ts";

function overviewWithMembers(members: Array<{
  membershipId: string;
  name: string;
  phoneE164: string | null;
  plansGenerated: number;
}>): DashboardOverview {
  return {
    capacity: { activeCollaborators: 8, contractedSeats: 10, occupiedSeats: 8, availableSeats: 2 },
    usage: {
      activeCollaborators: members.length,
      totalCollaborators: 8,
      activityType: "FIELD_PLAN_GENERATED",
      members,
    },
    plans: { generatedCount: 8, previousPeriodCount: 4, primaryCategory: null, byCategory: [] },
    attentionRequired: { count: 0, periodDays: 7, members: [] },
  } as unknown as DashboardOverview;
}

function renderUsage(overview: DashboardOverview, plansPeriod: "7d" | "15d" | "30d" = "7d", usagePeriod: "7d" | "15d" | "30d" = "7d", plansFetching = false, usageFetching = false) {
  return renderToStaticMarkup(createElement(Overview, {
    overview,
    overviewStatus: "ready",
    overviewError: null,
    plansPeriod,
    usagePeriod,
    onPlansPeriodChange: () => {},
    onUsagePeriodChange: () => {},
    onRetry: () => {},
    plansFetching,
    usageFetching,
  }));
}

test("period refetch keeps the page and previous data visible with local card loading", () => {
  const overview = overviewWithMembers([
    { membershipId: 'member-1', name: 'Ana', phoneE164: null, plansGenerated: 2 },
  ]);
  const html = renderUsage(overview, '30d', '7d', true);
  assert.doesNotMatch(html, /overview-skeleton/);
  assert.doesNotMatch(html, /Atualizando este período/);
  assert.match(html, /aria-busy="true"/);
  assert.match(html, /ceruti-skeleton bg-purple-100/);
  assert.match(html, /2 planos gerados/);
  assert.match(html, /vagas contratadas/);
  assert.match(html, /Usaram nos últimos/);
  assert.match(html, /30 dias/);
  assert.match(html, /role="group" aria-label="Período de planos"/);
  assert.match(html, /role="group" aria-label="Período de uso"/);
  assert.match(html, /aria-pressed="true" class="[^\"]*bg-white text-purple-700[^\"]*">30 dias<\/button>/);
  assert.match(html, /bg-white text-blue-700[^\"]*">7 dias<\/button>/);
});

test('plan comparison distinguishes increase, decrease, stability and missing previous data', () => {
  assert.deepEqual(planPeriodComparison(12, 8), { label: '+50%', direction: 'increase' });
  assert.deepEqual(planPeriodComparison(6, 8), { label: '-25%', direction: 'decrease' });
  assert.deepEqual(planPeriodComparison(8, 8), { label: '0%', direction: 'stable' });
  assert.deepEqual(planPeriodComparison(8, 0), { label: 'Sem comparação', direction: 'unavailable' });
  assert.deepEqual(planPeriodComparison(8, null), { label: 'Sem comparação', direction: 'unavailable' });
});

test('a negative plan comparison uses a falling arrow and Ceruti warning color', () => {
  const overview = overviewWithMembers([]);
  overview.plans.generatedCount = 6;
  overview.plans.previousPeriodCount = 8;
  const html = renderOverview(overview);

  assert.match(html, /data-growth-direction="decrease"/);
  assert.match(html, /bg-rose-50 text-rose-700/);
  assert.match(html, /-25%/);
});

function renderOverview(overview: DashboardOverview) {
  return renderUsage(overview);
}

test("usage card preserves API member order and renders active ratio, avatar overflow, and active members", () => {
  const html = renderUsage(overviewWithMembers([
    { membershipId: "a", name: "Ana", phoneE164: "+551100000001", plansGenerated: 2 },
    { membershipId: "b", name: "Beatriz", phoneE164: "+551100000002", plansGenerated: 8 },
    { membershipId: "c", name: "Caio", phoneE164: "+551100000003", plansGenerated: 5 },
    { membershipId: "d", name: "Diana", phoneE164: "+551100000004", plansGenerated: 1 },
    { membershipId: "e", name: "Elio", phoneE164: "+551100000005", plansGenerated: 7 },
    { membershipId: "f", name: "Fernanda", phoneE164: "+551100000006", plansGenerated: 3 },
  ]));

  assert.match(html, /6 de 8/);
  assert.match(html, /75%/);
  assert.doesNotMatch(html, /Ver lista/);
  assert.match(html, /\+2/);
  assert.match(html, /aria-label="4 avatares de colaboradores ativos e mais 2"/);
  assert.match(html, /space-y-2 overflow-visible pr-1 lg:max-h-40 lg:overflow-y-auto/);
  assert.match(html, /\+55 \(11\) 0000-0001/);
  assert.match(html, /8 planos gerados/);
  assert.ok(html.indexOf("Ana") < html.indexOf("Beatriz"));
  assert.ok(html.indexOf("Beatriz") < html.indexOf("Caio"));
  assert.doesNotMatch(html, /Total agregado pela API|interações/);
});

test("usage card renders a clear empty state and a zero-safe percentage for an organization without eligible members", () => {
  const overview = overviewWithMembers([]);
  overview.capacity.activeCollaborators = 0;
  overview.usage.totalCollaborators = 0;

  const html = renderUsage(overview);

  assert.match(html, /aria-label="0 colaboradores ativos"/);
  assert.match(html, /0 de 0/);
  assert.match(html, /Nenhum colaborador com planos gerados para exibir\./);
  assert.match(html, /0%/);
  assert.doesNotMatch(html, /NaN|Infinity|Total agregado pela API/);
});

test('future category details use the API label and description without local translations', () => {
  const category = { code: 'PRICE_AND_BUDGET', label: 'Preço e orçamento', description: 'Detalhes vindos da API.' };
  assert.deepEqual(categoryPresentation(category), { kind: 'value', label: 'Preço e orçamento' });
});

test("usage list filters zero-plan rows, keeps API count, and renders null phone safely", () => {
  const overview = overviewWithMembers([
    { membershipId: "zero", name: "Sem plano", phoneE164: null, plansGenerated: 0 },
    { membershipId: "one", name: "Com plano", phoneE164: null, plansGenerated: 1 },
  ]);
  overview.usage.activeCollaborators = 1;

  const html = renderOverview(overview);

  assert.doesNotMatch(html, /Ver lista/);
  assert.match(html, /Com Plano/);
  assert.match(html, /Telefone não informado/);
  assert.doesNotMatch(html, /Sem plano/);
});

test("usage list shows its empty roster state without replacing the API active count", () => {
  const overview = overviewWithMembers([
    { membershipId: "zero", name: "Sem plano", phoneE164: null, plansGenerated: 0 },
  ]);
  overview.usage.activeCollaborators = 1;

  const html = renderOverview(overview);

  assert.doesNotMatch(html, /Ver lista/);
  assert.match(html, /Nenhum colaborador com planos gerados para exibir\./);
  assert.doesNotMatch(html, /Sem plano/);
});

test("usage title follows the selected 15 and 30 day periods", () => {
  const overview = overviewWithMembers([]);

  assert.match(renderUsage(overview, "7d", "15d"), /Usaram nos últimos <span[^>]*>15 dias/);
  assert.match(renderUsage(overview, "7d", "30d"), /Usaram nos últimos <span[^>]*>30 dias/);
});

test('plans and usage filters render independent selected periods', () => {
  const overview = overviewWithMembers([]);
  const html = renderUsage(overview, '7d', '15d');
  assert.match(html, /Planos de argumentos gerados nos últimos[\s\S]*?7 dias/);
  assert.match(html, /Usaram nos últimos[\s\S]*?15 dias/);
  const plansChanged = renderUsage(overview, '15d', '7d');
  assert.match(plansChanged, /Planos de argumentos gerados nos últimos[\s\S]*?15 dias/);
  assert.match(plansChanged, /Usaram nos últimos[\s\S]*?7 dias/);
});

test("attention card renders API member details and populated last-plan date", () => {
  const overview = overviewWithMembers([]);
  overview.attentionRequired = {
    count: 1,
    periodDays: 7,
    members: [{
      membershipId: "member-attention",
      name: "Dora Nunes",
      phoneE164: null,
      assignmentId: "assignment-1",
      plansGenerated: 0,
      lastPlanGeneratedAt: "2026-09-29T12:00:00.000Z",
      reason: "NO_PLAN_GENERATED_IN_LAST_7_DAYS",
    }],
  };

  const html = renderOverview(overview);

  assert.match(html, /Colaboradores sem planos gerados nos últimos 7 dias/);
  assert.match(html, />1<\/span><span[^>]*>[\s\S]*?pessoa com alerta/);
  assert.match(html, /Nenhum plano gerado nos últimos 7 dias/);
  assert.match(html, /Último plano em 29\/09\/2026/);
  assert.match(html, /1 pendências? ativas?/);
  assert.match(html, /Telefone não informado/);
  assert.doesNotMatch(html, /interação registrada|interações/);
});

test("attention card renders its empty positive state and plural footer", () => {
  const html = renderOverview(overviewWithMembers([]));

  assert.match(html, /Todos os colaboradores geraram pelo menos um plano nos últimos 7 dias\./);
  assert.match(html, /Nenhuma pendência ativa/);
  assert.doesNotMatch(html, /alertas agregados|Sem dados de alertas/);
});

test("attention card uses no-plan fallback when last plan date is null", () => {
  const overview = overviewWithMembers([]);
  overview.attentionRequired = {
    count: 2,
    periodDays: 7,
    members: ["one", "two"].map((membershipId) => ({
      membershipId,
      name: membershipId,
      phoneE164: "+5511999999999",
      assignmentId: `assignment-${membershipId}`,
      plansGenerated: 0 as const,
      lastPlanGeneratedAt: null,
      reason: "NO_PLAN_GENERATED_IN_LAST_7_DAYS" as const,
    })),
  };

  const html = renderOverview(overview);

  assert.match(html, />2<\/span><span[^>]*>[\s\S]*?pessoas com alertas/);
  assert.match(html, /Nenhum plano gerado até o momento/);
  assert.doesNotMatch(html, /Último plano em/);
});

test("usage card shows zero active collaborators when the eligible team has no activity", () => {
  const overview = overviewWithMembers([]);
  const html = renderUsage({
    ...overview,
    usage: { ...overview.usage, totalCollaborators: 8 },
  });

  assert.match(html, /aria-label="0 colaboradores ativos"/);
  assert.match(html, /0 de 8/);
  assert.match(html, /Nenhum colaborador com planos gerados para exibir\./);
  assert.match(html, /0%/);
});
