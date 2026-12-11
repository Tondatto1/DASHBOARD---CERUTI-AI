import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TeamAccessPanel } from '../src/components/TeamAccessPanel.tsx';
import { Monitoring } from '../src/components/Monitoring.tsx';
import { parseTeamMembersPage } from '../src/dashboard/team.ts';
import { dashboardDataCache } from '../src/dashboard/cache.ts';
import { dashboardKeys } from '../src/dashboard/keys.ts';
import type { DashboardMonitoring } from '../src/dashboard/monitoring.ts';
import { readFileSync } from 'node:fs';

const member = parseTeamMembersPage({
  items: [{
    membershipId: 'member-1', name: 'Cristian Silva', email: 'cristian@example.com', roles: ['SELLER'], membershipStatus: 'ACTIVE',
    assignmentStatus: 'ACTIVE', lastUsageAt: null,
    phone: { activePhoneE164: '+5511951211193', requestedPhoneE164: null, display: '+5511951211193', status: 'ACTIVE' },
  }], nextCursor: null,
}).items[0];

test('team remount immediately renders the cached roster and capacity', async () => {
  dashboardDataCache.clear();
  await dashboardDataCache.fetch(dashboardKeys.teamMembers('org-cache-ui', { limit: 25 }), async () => ({ items: [member], nextCursor: null }));
  await dashboardDataCache.fetch(dashboardKeys.capacity('org-cache-ui'), async () => ({ contractedSeats: 3, occupiedSeats: 1, availableSeats: 2 }));
  const html = renderToStaticMarkup(createElement(TeamAccessPanel, {
    accessToken: 'token', organizationId: 'org-cache-ui', actorMembershipId: 'actor', activeCollaborators: 1,
    openAddRequest: 0, consumedAddRequest: 0, onConsumeAddRequest: () => {}, onIncreaseSeats: () => {},
  }));
  assert.match(html, /Cristian Silva/);
  assert.match(html, /Vagas disponíveis<\/p><p[^>]*>2<\/p>/);
  assert.match(html, /1\/3[\s\S]*?Vagas ocupadas/);
  assert.doesNotMatch(html, /Carregando colaboradores/);
  dashboardDataCache.clear();
});

test('monitoring remount immediately renders cached members and cached period sections', async () => {
  dashboardDataCache.clear();
  const membersKey = dashboardKeys.monitoringMembers('org-monitor-cache');
  await dashboardDataCache.fetch(membersKey, async () => [member]);
  const data: DashboardMonitoring = {
    period: { from: '2026-09-28T00:00:00.000Z', to: '2026-10-05T00:00:00.000Z', label: '7 dias' },
    seller: { id: 'member-1', name: 'Cristian Silva', phoneE164: '+5511951211193', lastUsageAt: null },
    activity: { activityType: 'FIELD_PLAN_GENERATED', plansGenerated: 1, activeDays: 1, periodDays: 7, averagePlansPerDay: 0.14, averagePlansPerActiveDay: 1 },
    objections: [],
  };
  await Promise.all([
    dashboardDataCache.fetch(dashboardKeys.plans('org-monitor-cache', 'member-1', '7d'), async () => data),
    dashboardDataCache.fetch(dashboardKeys.activity('org-monitor-cache', 'member-1', '7d'), async () => data),
    dashboardDataCache.fetch(dashboardKeys.objections('org-monitor-cache', 'member-1', '7d'), async () => data),
  ]);
  const html = renderToStaticMarkup(createElement(Monitoring, {
    accessToken: 'token', organizationId: 'org-monitor-cache', monitoringPeriod: '7d', onMonitoringPeriodChange: () => {},
  }));
  assert.match(html, /Cristian Silva/);
  assert.match(html, /0,1 \/ dia/);
  assert.match(html, /role="group" aria-label="Período do Monitoramento"/);
  assert.match(html, /aria-pressed="true"[^>]*>7 dias<\/button>/);
  assert.equal(html.match(/aria-label="Período do Monitoramento"/g)?.length, 1);
  assert.doesNotMatch(html, /<select|Período geral|Período de planos|Período de atividade|Período de objeções/);
  assert.doesNotMatch(html, /Carregando vendedores/);
  dashboardDataCache.clear();
});

test('Dashboard owns the Monitoring period across tab unmounts without coupling it to Overview', () => {
  const dashboardSource = readFileSync(new URL('../src/components/Dashboard.tsx', import.meta.url), 'utf8');
  const monitoringSource = readFileSync(new URL('../src/components/Monitoring.tsx', import.meta.url), 'utf8');
  const sellerMonitoringSource = readFileSync(new URL('../src/components/SellerMonitoring.tsx', import.meta.url), 'utf8');

  assert.match(dashboardSource, /const \[monitoringPeriod, setMonitoringPeriod\] = useState<DashboardMonitoringPeriod>\("7d"\)/);
  assert.match(dashboardSource, /plansPeriod[\s\S]*usagePeriod[\s\S]*monitoringPeriod/);
  assert.match(dashboardSource, /<SellerMonitoring[^>]*monitoringPeriod=\{monitoringPeriod\}[^>]*onMonitoringPeriodChange=\{setMonitoringPeriod\}/);
  assert.match(sellerMonitoringSource, /monitoringPeriod: DashboardMonitoringPeriod/);
  assert.match(monitoringSource, /monitoringPeriod: DashboardMonitoringPeriod/);
  assert.doesNotMatch(monitoringSource, /useState<DashboardMonitoringPeriod>\('7d'\)/);
});

test('Guilherme stays visible as active with no available seats from the cached API response', async () => {
  dashboardDataCache.clear();
  const organizationId = 'org-guilherme-case';
  const page = parseTeamMembersPage({
    items: [{
      membershipId: 'bcfb1ced-0cd9-4de5-b392-b816f852eb1d', name: 'Guilherme', email: null,
      roles: ['SELLER'], membershipStatus: 'ACTIVE', assignmentStatus: 'ACTIVE', lastUsageAt: null,
      phone: { activePhoneE164: '+5567999431658', requestedPhoneE164: null, display: '+5567999431658', status: 'ACTIVE' },
    }],
    nextCursor: null,
  });
  await dashboardDataCache.fetch(dashboardKeys.teamMembers(organizationId), async () => page);
  await dashboardDataCache.fetch(dashboardKeys.capacity(organizationId), async () => ({ contractedSeats: 3, occupiedSeats: 3, availableSeats: 0 }));
  const html = renderToStaticMarkup(createElement(TeamAccessPanel, {
    accessToken: 'token', organizationId, actorMembershipId: 'actor', activeCollaborators: 3,
    openAddRequest: 0, consumedAddRequest: 0, onConsumeAddRequest: () => {}, onIncreaseSeats: () => {},
  }));
  assert.match(html, /Guilherme/);
  assert.match(html, /bcfb1ced-0cd9-4de5-b392-b816f852eb1d/);
  assert.match(html, /\+55 \(67\) 99943-1658/);
  assert.doesNotMatch(html, /<span[^>]*>Ativo<\/span>/);
  assert.match(html, /3\/3[\s\S]*?Vagas ocupadas/);
  assert.doesNotMatch(html, /3 colaboradores ativos/);
  assert.match(html, />0<\/p>/);
  assert.match(html, /Não há vagas disponíveis para adicionar outro colaborador/);
  assert.doesNotMatch(html, /Carregando colaboradores/);
  dashboardDataCache.clear();
});

test('a suspended member remains visible while assignment revocation is pending', async () => {
  dashboardDataCache.clear();
  const organizationId = 'org-pending-revocation-ui';
  const page = parseTeamMembersPage({
    items: [{
      membershipId: 'seller-pending', name: 'Vendedor 7002', email: null,
      roles: ['SELLER'], membershipStatus: 'SUSPENDED', assignmentStatus: 'REVOKE_PENDING', lastUsageAt: null,
      phone: { activePhoneE164: '+5567987654321', requestedPhoneE164: null, display: '+5567987654321', status: 'REVOKE_PENDING' },
    }],
    nextCursor: null,
  });
  await dashboardDataCache.fetch(dashboardKeys.teamMembers(organizationId), async () => page);
  await dashboardDataCache.fetch(dashboardKeys.capacity(organizationId), async () => ({ contractedSeats: 3, occupiedSeats: 3, availableSeats: 0 }));

  const html = renderToStaticMarkup(createElement(TeamAccessPanel, {
    accessToken: 'token', organizationId, actorMembershipId: 'owner', activeCollaborators: 2,
    openAddRequest: 0, consumedAddRequest: 0, onConsumeAddRequest: () => {}, onIncreaseSeats: () => {},
  }));

  assert.match(html, /Vendedor 7002/);
  assert.match(html, /Suspenso/);
  assert.match(html, /Revogação em andamento/);
  assert.match(html, /3\/3[\s\S]*?Vagas ocupadas/);
  dashboardDataCache.clear();
});

test('logout clears the in-memory dashboard cache and action header shares its cell alignment', () => {
  const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const teamSource = readFileSync(new URL('../src/components/TeamAccessPanel.tsx', import.meta.url), 'utf8');
  const teamLayoutSource = readFileSync(new URL('../src/components/team/TeamSharedLayout.tsx', import.meta.url), 'utf8');
  assert.match(appSource, /const handleLogout[\s\S]*?dashboardDataCache\.clear\(\)/);
  assert.match(teamSource, /TeamMembersTable/);
  assert.match(teamLayoutSource, /last:text-right/);
  assert.match(teamLayoutSource, /<td className="px-4 py-3 pr-6 text-right">\{renderActions\(member\)\}<\/td>/);
});
