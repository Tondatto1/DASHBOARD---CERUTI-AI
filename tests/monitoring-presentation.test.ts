import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { EmptyPanel, ErrorPanel, Monitoring, MonitoringContent, MonitoringPageHeader } from '../src/components/Monitoring.tsx';
import { PeriodSelector } from '../src/components/PeriodSelector.tsx';
import { monitoringErrorState, monitoringMemberPickerLayout, monitoringObjectionSummary, monitoringPeriodKey, monitoringPeriodLabel, type DashboardMonitoring } from '../src/dashboard/monitoring.ts';
import { dashboardKeys } from '../src/dashboard/keys.ts';

const monitoring: DashboardMonitoring = {
  period: { from: '2026-09-19T00:00:00.000Z', to: '2026-09-26T00:00:00.000Z', label: '7 dias' },
  seller: { id: 'member-1', name: 'Ana Souza', phoneE164: '+5511999990000', lastUsageAt: '2026-09-25T12:20:00.000Z' },
  activity: { activityType: 'FIELD_PLAN_GENERATED', plansGenerated: 3, activeDays: 2, periodDays: 7, averagePlansPerDay: 0.4, averagePlansPerActiveDay: 1.5 },
  objections: [
    { category: 'PRICE_AND_BUDGET', occurrences: 3, lastOccurredAt: null, severity: 'HIGH' },
    { category: 'COMPETITION', occurrences: 2, lastOccurredAt: null, severity: 'MEDIUM' },
    { category: 'OTHER', occurrences: 1, lastOccurredAt: null, severity: 'LOW' },
  ],
};

test('aggregates objection occurrences by published severity', () => {
  assert.deepEqual(monitoringObjectionSummary(monitoring.objections), {
    HIGH: 3,
    MEDIUM: 2,
    LOW: 1,
  });
});

test('maps invalid and seller-gone errors to explicit UI states', () => {
  assert.deepEqual(monitoringErrorState({ name: 'MonitoringContractError' }), { kind: 'invalid' });
  assert.deepEqual(monitoringErrorState({ status: 404, code: 'SELLER_NOT_FOUND' }), { kind: 'seller-gone' });
  assert.deepEqual(monitoringErrorState({ status: 500, code: 'API_REQUEST_FAILED' }), { kind: 'error' });
});

test('initial monitoring screen exposes loading without any conversational content', () => {
  const html = renderToStaticMarkup(createElement(Monitoring, {
    accessToken: 'token',
    organizationId: 'org-1',
    monitoringPeriod: '7d',
    onMonitoringPeriodChange: () => {},
  }));

  assert.match(html, /Carregando vendedores/);
  assert.doesNotMatch(html, /structuredSummary|prompt|transcri|histórico|mensagem|título/i);
});

test('error state exposes retry and empty objection state exposes no-records copy', () => {
  const errorHtml = renderToStaticMarkup(createElement(ErrorPanel, {
    error: { kind: 'error' },
    onRetry: () => {},
  }));
  assert.match(errorHtml, /Tentar novamente/);

  const emptyHtml = renderToStaticMarkup(createElement(EmptyPanel));
  assert.match(emptyHtml, /Nenhum membro disponível/);

  const noObjectionsHtml = renderToStaticMarkup(createElement(MonitoringContent, {
    data: { ...monitoring, objections: [] },
  }));
  assert.match(noObjectionsHtml, /Nenhuma objeção registrada neste período/);
});

test('loaded monitoring content renders only aggregate fields and no conversational payload', () => {
  const html = renderToStaticMarkup(createElement(MonitoringContent, { data: monitoring }));
  assert.match(html, /Quantidade de planos gerados/);
  assert.match(html, /Dias com atividade/);
  assert.match(html, /2 de 7 dias/);
  assert.match(html, /Média por dia/);
  assert.match(html, /Média de planos gerados por dia/);
  assert.match(html, /1,5/);
  assert.doesNotMatch(html, /conversas|interações/i);
  assert.match(html, /Mapa de objeções trazidas pelo colaborador/);
  assert.doesNotMatch(html, /structuredSummary|prompt|transcri|histórico|mensagem|título/i);
});

test('renders a missing objection category as Sem categoria', () => {
  const html = renderToStaticMarkup(createElement(MonitoringContent, {
    data: {
      ...monitoring,
      objections: [{
        category: null,
        categoryMetadata: { code: null, label: 'Sem categoria', description: null },
        occurrences: 1,
        lastOccurredAt: '2026-09-18T16:19:34.32115Z',
        severity: 'LOW',
      }],
    } as unknown as DashboardMonitoring,
  }));

  assert.match(html, /Sem categoria/);
});

test('renders API category metadata, safe unknown and missing metadata fallbacks, and keeps occurrence proportions', () => {
  const categories = [
    ['PRICE_AND_BUDGET', 'Preço e orçamento', 'Questões relacionadas a preço, orçamento, desconto ou percepção de valor.', 38, 'HIGH'],
    ['COMPETITION', 'Concorrência', 'Comparação com concorrentes.', 20, 'MEDIUM'],
    ['IMPLEMENTATION_COMPLEXITY', 'Complexidade de implementação', 'Dificuldades para implementar.', 15, 'LOW'],
    ['DECISION_PROCESS', 'Processo de decisão', 'Etapas e participantes da decisão.', 10, 'HIGH'],
    ['TRUST_AND_PROOF', 'Confiança e comprovação', 'Necessidade de confiança e evidências.', 8, 'MEDIUM'],
    ['OTHER', 'Outras objeções', 'Objeções de outras categorias.', 5, 'LOW'],
    ['NEW_CATEGORY', 'Categoria não identificada', 'Descrição indisponível.', 2, 'LOW'],
    ['PRICE_AND_BUDGET', null, null, 1, 'LOW'],
    [null, null, null, 1, 'LOW'],
  ] as const;
  const html = renderToStaticMarkup(createElement(MonitoringContent, {
    data: {
      ...monitoring,
      objections: categories.map(([code, label, description, occurrences, severity]) => ({
        category: code,
        categoryMetadata: label ? { code: code!, label, description } : undefined,
        occurrences,
        lastOccurredAt: null,
        severity,
      })),
    } as unknown as DashboardMonitoring,
  }));

  for (const [, label, description] of categories.slice(0, 7)) {
    assert.match(html, new RegExp(label!));
    assert.match(html, new RegExp(description!));
  }
  assert.match(html, /Sem categoria/);
  assert.match(html, /38 ocorrências <span[^>]*>\(38%\)/);
  assert.match(html, /aria-valuenow="38"[^>]*><div[^>]*style="width:38%/);
  assert.doesNotMatch(html, /PRICE_AND_BUDGET|COMPETITION|IMPLEMENTATION_COMPLEXITY|DECISION_PROCESS|TRUST_AND_PROOF|NEW_CATEGORY/);
});

test('renders the monitoring hierarchy with a selected member and restrained visual effects', () => {
  const headerHtml = renderToStaticMarkup(createElement(MonitoringPageHeader, {
    selectedMemberName: monitoring.seller.name,
    lastUsageAt: monitoring.seller.lastUsageAt,
  }));
  const contentHtml = renderToStaticMarkup(createElement(MonitoringContent, { data: monitoring }));

  assert.match(headerHtml, /Colaborador em análise individual/);
  assert.doesNotMatch(headerHtml, /Monitoramento individual/);
  assert.match(headerHtml, /Ana Souza/);
  assert.match(headerHtml, /Último uso/);
  assert.match(headerHtml, /25\/09\/2026/);
  assert.match(contentHtml, /Quantidade de planos gerados/);
  assert.doesNotMatch(`${headerHtml}${contentHtml}`, /hover:scale|hover:shadow|shadow-xl|active:scale/);
});

test('SELLER monitoring renders the own member card without a selector and marks the name as Você', () => {
  const sellerHtml = renderToStaticMarkup(createElement(MonitoringPageHeader, {
    selectedMemberName: 'Guilherme',
    selectedMemberPhone: '+55 (67) 99943-1658',
    isCurrentUser: true,
    statusLabel: 'Ativo',
    lastUsageAt: null,
  } as never));

  assert.match(sellerHtml, /Guilherme\s*<\/span><span[^>]*>·\s*Você/);
  assert.match(sellerHtml, /\+55 \(67\) 99943-1658/);
  assert.doesNotMatch(sellerHtml, /aria-label="Selecionar colaborador|aria-haspopup="listbox"|Minha conta/);
});

test('monitoring member selector stays wide, bounded and scrollable without period plans', () => {
  assert.match(monitoringMemberPickerLayout.width, /420px/);
  assert.match(monitoringMemberPickerLayout.listHeight, /360px/);
  assert.match(monitoringMemberPickerLayout.listScroll, /overflow-y-auto/);
});

test('monitoring last usage label shows the unavailable copy for an API null', () => {
  const html = renderToStaticMarkup(createElement(MonitoringPageHeader, {
    selectedMemberName: 'Ana Souza',
    lastUsageAt: null,
  }));
  assert.match(html, /Último uso/);
  assert.match(html, /Ainda não disponível/);
  assert.doesNotMatch(html, /Última conversa/);
});

test('Monitoring reuses the Overview period selector with its selected preset and calendar affordance', () => {
  const html = renderToStaticMarkup(createElement(PeriodSelector, {
    value: '15d',
    onChange: () => {},
    accent: 'blue',
    ariaLabel: 'Período do Monitoramento',
    className: 'relative',
  }));

  assert.match(html, /role="group" aria-label="Período do Monitoramento"/);
  assert.match(html, /bg-white text-blue-700[^\"]*">15 dias<\/button>/);
  assert.match(html, />7 dias<\/button>/);
  assert.match(html, />30 dias<\/button>/);
  assert.match(html, /lucide-calendar/);
});

test('shared period selector preserves the custom-range calendar label for a custom value', () => {
  const html = renderToStaticMarkup(createElement(PeriodSelector, {
    value: { from: '2026-10-01', to: '2026-10-05' },
    onChange: () => {},
    accent: 'blue',
    ariaLabel: 'Período do Monitoramento',
    className: 'relative',
  }));

  assert.match(html, /5d/);
  assert.match(html, /Escolher janela de tempo personalizada no calendário/);
});

test('monitoring section keys separate organizations, members, sections, presets and custom bounds', () => {
  assert.notDeepEqual(dashboardKeys.plans('org-1', 'member-1', '7d'), dashboardKeys.activity('org-1', 'member-1', '7d'));
  assert.notDeepEqual(dashboardKeys.plans('org-1', 'member-1', '7d'), dashboardKeys.plans('org-2', 'member-1', '7d'));
  assert.notDeepEqual(dashboardKeys.plans('org-1', 'member-1', '7d'), dashboardKeys.plans('org-1', 'member-2', '7d'));
  assert.notDeepEqual(dashboardKeys.objections('org-1', 'member-1', '7d'), dashboardKeys.objections('org-1', 'member-1', '15d'));
  assert.deepEqual(monitoringPeriodKey({ from: '2026-09-01', to: '2026-09-05' }), { period: 'custom', from: '2026-09-01', to: '2026-09-05' });
  assert.equal(monitoringPeriodLabel({ from: '2026-09-01', to: '2026-09-05' }), '01/09/2026 – 05/09/2026');
});
