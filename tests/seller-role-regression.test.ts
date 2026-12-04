import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Overview } from '../src/components/Overview.tsx';
import type { DashboardOverview } from '../src/auth/api.ts';
import { loadMembersForRole, loadMembersWithSelfFallback } from '../src/dashboard/role-scope.ts';
import { initialDashboardTab } from '../src/dashboard/navigation.ts';
import { loadCrmBaseSections } from '../src/dashboard/crm/base-loader.ts';

const own = { membershipId: 'seller-1', name: 'Vendedora Atual', roles: ['SELLER'] as const };
const overview: DashboardOverview = {
  capacity: null,
  usage: { activeCollaborators: 1, totalCollaborators: 1, activityType: 'FIELD_PLAN_GENERATED', members: [{ membershipId: 'seller-1', name: 'Vendedora Atual', phoneE164: null, plansGenerated: 3 }] },
  plans: { generatedCount: 3, previousPeriodCount: 2, primaryCategory: 'Preço', byCategory: [{ category: 'Preço', generatedCount: 3 }] },
  attentionRequired: { count: 0, periodDays: 7, members: [] },
};

function renderOverview(role: 'OWNER' | 'SELLER', options: { plansError?: boolean; usageError?: boolean } = {}) {
  return renderToStaticMarkup(React.createElement(Overview, {
    overview: role === 'OWNER' ? { ...overview, capacity: { activeCollaborators: 4, contractedSeats: 8, occupiedSeats: 6, availableSeats: 2 } } : overview,
    role, membershipId: 'seller-1', overviewStatus: 'ready', overviewError: null,
    plansPeriod: '7d', usagePeriod: '7d', onPlansPeriodChange() {}, onUsagePeriodChange() {}, onRetry() {},
    plansRefreshError: options.plansError, usageRefreshError: options.usageError,
  }));
}

test('OWNER keeps admin tabs from direct URLs while SELLER can open Equipe but is redirected from Plans', () => {
  const capabilities = { automaticScheduling: true, intelligentCrm: true };
  assert.equal(initialDashboardTab('?tab=planos', capabilities, ['OWNER']), 'planos');
  assert.equal(initialDashboardTab('?tab=equipe', capabilities, ['OWNER']), 'equipe');
  assert.equal(initialDashboardTab('?tab=planos', capabilities, ['SELLER']), 'visao-geral');
  assert.equal(initialDashboardTab('?tab=equipe', capabilities, ['SELLER']), 'equipe');
});

test('SELLER cannot reach the administrative plan upgrade shortcut from a locked feature', () => {
  const dashboard = readFileSync(new URL('../src/components/Dashboard.tsx', import.meta.url), 'utf8');
  assert.match(dashboard, /\{isOwner && <button[\s\S]*?setActiveTab\('planos'\)[\s\S]*?Aprimorar plano/u);
  assert.match(dashboard, /Solicite ao Gestor da organização que habilite este recurso/u);
});

test('SELLER uses only the active membership for monitoring, calendar, and CRM rosters', async () => {
  let ownerDirectoryCalls = 0;
  const members = await loadMembersForRole({ roles: ['SELLER'], own }, async () => {
    ownerDirectoryCalls += 1;
    return [{ membershipId: 'other', name: 'Outro' }];
  });
  assert.equal(ownerDirectoryCalls, 0);
  assert.deepEqual(members.map((member) => member.membershipId), ['seller-1']);
});

test('OWNER retains the full organization roster', async () => {
  let ownerDirectoryCalls = 0;
  const organizationMembers = [{ membershipId: 'seller-1', name: 'Vendedora Atual' }, { membershipId: 'seller-2', name: 'Outro vendedor' }];
  const members = await loadMembersForRole({ roles: ['OWNER'], own: { ...own, roles: ['OWNER'] } }, async () => {
    ownerDirectoryCalls += 1;
    return organizationMembers;
  });
  assert.equal(ownerDirectoryCalls, 1);
  assert.deepEqual(members, organizationMembers);
});

test('an OWNER roster 403 falls back to the authenticated membership without blocking individual monitoring', async () => {
  const forbidden = Object.assign(new Error('DASHBOARD_ROLE_FORBIDDEN'), { status: 403, code: 'DASHBOARD_ROLE_FORBIDDEN' });
  const result = await loadMembersWithSelfFallback({ roles: ['OWNER'], own: { ...own, roles: ['OWNER'] } }, async () => { throw forbidden; });
  assert.deepEqual(result.members.map((member) => member.membershipId), ['seller-1']);
  assert.equal(result.error, forbidden);
});

test('a forbidden CRM team widget does not reject the operational CRM sections', async () => {
  const forbidden = Object.assign(new Error('DASHBOARD_ROLE_FORBIDDEN'), { status: 403, code: 'DASHBOARD_ROLE_FORBIDDEN' });
  const result = await loadCrmBaseSections({
    loadDeals: async () => 'deals',
    loadCustomers: async () => 'customers',
    loadTeam: async () => { throw forbidden; },
  });
  assert.equal(result.deals.status, 'fulfilled');
  assert.equal(result.customers.status, 'fulfilled');
  assert.equal(result.team.status, 'rejected');
  assert.equal(result.errors[0], forbidden);
});

test('OWNER overview keeps the organization capacity panel while SELLER sees only personal metrics', () => {
  const ownerHtml = renderOverview('OWNER');
  assert.match(ownerHtml, /Colaboradores ativos/u);

  const sellerHtml = renderOverview('SELLER');
  assert.match(sellerHtml, /Meus planos gerados/u);
  assert.match(sellerHtml, /Minha atividade/u);
  assert.match(sellerHtml, /Minha visão geral/u);
  assert.match(sellerHtml, /Meus planos por categoria/u);
  assert.match(sellerHtml, /lg:grid-cols-2/u);
  assert.doesNotMatch(sellerHtml, /Atividade da equipe|Colaboradores ativos/u);
  assert.doesNotMatch(sellerHtml, /Colaboradores ativos|vagas contratadas|Atividade da equipe/u);
});

test('SELLER overview keeps available cards visible when one period request fails', () => {
  const html = renderOverview('SELLER', { plansError: true });
  assert.match(html, /Meus planos gerados/u);
  assert.match(html, /Minha atividade/u);
  assert.match(html, /último valor disponível/u);
});
