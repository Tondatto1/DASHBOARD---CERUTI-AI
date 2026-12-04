import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SellerTeamCapacity, SellerTeamMemberList } from '../src/components/SellerTeamPanel.tsx';
import { canAccessDashboardTab } from '../src/dashboard/navigation.ts';
import { parseTeamMembersPage } from '../src/dashboard/team.ts';
import { dashboardEmailConfirmationToken } from '../src/dashboard/team-email-confirmation.ts';
import { dashboardKeys, dashboardKeysForScopes, dashboardKeysInclude } from '../src/dashboard/keys.ts';
import { readFileSync } from 'node:fs';

test('OWNER and SELLER can navigate to Equipe while only OWNER can access administrative plans', () => {
  assert.equal(canAccessDashboardTab('equipe', ['OWNER']), true);
  assert.equal(canAccessDashboardTab('equipe', ['SELLER']), true);
  assert.equal(canAccessDashboardTab('planos', ['SELLER']), false);
});

test('SELLER can parse a reduced roster response without inventing contacts or administrative controls', () => {
  const page = parseTeamMembersPage({
    items: [
      { membershipId: 'membership-1', name: 'Ana Vendedora', roles: ['SELLER'], membershipStatus: 'ACTIVE' },
      { membershipId: 'membership-2', name: 'Bruno Gestor', roles: ['OWNER'], membershipStatus: 'SUSPENDED' },
    ], nextCursor: null,
  });
  const html = renderToStaticMarkup(React.createElement(SellerTeamMemberList, { members: page.items, ownMembershipId: 'membership-1', onContactAction: () => undefined }));
  assert.match(html, /Ana Vendedora/u);
  assert.match(html, /Bruno Gestor/u);
  assert.match(html, /Vendedor/u);
  assert.match(html, /Gestor/u);
  assert.match(html, /Suspenso/u);
  assert.match(html, /Voc\u00ea/u);
  assert.doesNotMatch(html, /Adicionar colaborador|Remover|Vagas contratadas|Dispon\u00edveis|@|\+55|Editar/u);
  const component = readFileSync(new URL('../src/components/SellerTeamPanel.tsx', import.meta.url), 'utf8');
  assert.match(component, /getTeamMembers/u);
  assert.match(component, /getDashboardTeamCapacity/u);
  assert.doesNotMatch(component, /getDashboardBillingSummary/u);
  assert.doesNotMatch(component, /changeTeamEmail\(|changeTeamPhone\(|addTeamMember|removeTeamMember/u);
});

test('SELLER roster uses all OWNER columns and displays available contact and usage data', () => {
  const page = parseTeamMembersPage({
    items: [
      { membershipId: 'membership-1', name: 'Ana Vendedora', email: 'ana@example.com', roles: ['SELLER'], membershipStatus: 'ACTIVE', phone: { activePhoneE164: '+5511999990000', requestedPhoneE164: null, display: '+5511999990000', status: 'ACTIVE' }, lastUsageAt: '2026-11-12T12:30:00.000Z' },
    ], nextCursor: null,
  });
  const html = renderToStaticMarkup(React.createElement(SellerTeamMemberList, { members: page.items, ownMembershipId: 'membership-1', onContactAction: () => undefined }));
  assert.match(html, /Colaborador/u);
  assert.match(html, /E-mail/u);
  assert.match(html, /WhatsApp/u);
  assert.match(html, /Último uso/u);
  assert.match(html, /Ações/u);
  assert.match(html, /Ana Vendedora/u);
  assert.match(html, /ana@example\.com/u);
  assert.match(html, /\+55 \(11\) 99999-0000/u);
  assert.match(html, /Você/u);
  assert.doesNotMatch(html, /Perfil|Status/u);
});

test('SELLER distinguishes fields omitted by the API from explicitly empty fields', () => {
  const page = parseTeamMembersPage({
    items: [
      { membershipId: 'membership-1', name: 'Ana Vendedora', roles: ['SELLER'], membershipStatus: 'ACTIVE' },
    ], nextCursor: null,
  });
  const html = renderToStaticMarkup(React.createElement(SellerTeamMemberList, { members: page.items, ownMembershipId: 'membership-1' }));
  assert.equal((html.match(/Não retornado pela API/gu) ?? []).length, 6);
  assert.doesNotMatch(html, /Não disponibilizado/u);
});

test('SELLER capacity errors preserve HTTP status and API code instead of looking like an empty summary', async () => {
  const { sellerTeamCapacityErrorMessage } = await import('../src/components/SellerTeamPanel.tsx');
  assert.equal(
    sellerTeamCapacityErrorMessage({ status: 403, code: 'DASHBOARD_ACCESS_RESTRICTED' }),
    'A API não autorizou a leitura da capacidade (HTTP 403 · DASHBOARD_ACCESS_RESTRICTED).',
  );
  assert.equal(
    sellerTeamCapacityErrorMessage({ status: 502, code: 'INVALID_API_RESPONSE' }),
    'A API não conseguiu carregar a capacidade (HTTP 502 · INVALID_API_RESPONSE).',
  );
});

test('SELLER sees contact-change actions only on the row matching its own membership', () => {
  const page = parseTeamMembersPage({
    items: [
      { membershipId: 'membership-1', name: 'Ana Vendedora', roles: ['SELLER'], membershipStatus: 'ACTIVE' },
      { membershipId: 'membership-2', name: 'Bruno Vendedor', roles: ['SELLER'], membershipStatus: 'ACTIVE' },
    ], nextCursor: null,
  });
  const html = renderToStaticMarkup(React.createElement(SellerTeamMemberList, { members: page.items, ownMembershipId: 'membership-1', onContactAction: () => undefined }));
  const component = readFileSync(new URL('../src/components/SellerTeamPanel.tsx', import.meta.url), 'utf8');
  const actions = readFileSync(new URL('../src/dashboard/team-interactions.ts', import.meta.url), 'utf8');
  assert.match(html, /Ações/u);
  assert.match(html, /aria-label="Ações de Ana Vendedora"/u);
  assert.doesNotMatch(html, /Ações de Bruno Vendedor/u);
  assert.match(actions, /Alterar e-mail/u);
  assert.match(actions, /Alterar WhatsApp/u);
  assert.match(component, /changeMyTeamEmail\(accessToken, session\.organization\.id/u);
  assert.match(component, /changeMyTeamPhone\(accessToken, session\.organization\.id/u);
});

test('email confirmation links are accepted only from the API activate route', () => {
  assert.equal(dashboardEmailConfirmationToken('/activate', '?token=confirm%2Btoken'), 'confirm+token');
  assert.equal(dashboardEmailConfirmationToken('/activate/', '?token=%20%20'), null);
  assert.equal(dashboardEmailConfirmationToken('/dashboard', '?token=confirm-token'), null);
});

test('SELLER team search uses the same name, email and WhatsApp fields without sending a server query', () => {
  const component = readFileSync(new URL('../src/components/SellerTeamPanel.tsx', import.meta.url), 'utf8');
  assert.match(component, /Buscar nome, e-mail ou WhatsApp/u);
  assert.match(component, /member\.email/u);
  assert.match(component, /teamPhoneDisplay\(member\)/u);
  assert.doesNotMatch(component, /getTeamMembers\([^\n]*q:/u);
});

test('OWNER and SELLER consume the same responsive team layout components', () => {
  const owner = readFileSync(new URL('../src/components/TeamAccessPanel.tsx', import.meta.url), 'utf8');
  const seller = readFileSync(new URL('../src/components/SellerTeamPanel.tsx', import.meta.url), 'utf8');
  assert.match(owner, /TeamCapacityCard, TeamMembersTable/u);
  assert.match(owner, /<TeamMembersTable/u);
  assert.match(seller, /TeamCapacityCard, TeamContactValue, TeamMembersTable/u);
  assert.match(seller, /<TeamMembersTable/u);
});

test('SELLER capacity uses a separate organization-scoped team cache key invalidated with team data', () => {
  const teamCapacityKey = dashboardKeys.teamCapacity('org-a');
  assert.notDeepEqual(teamCapacityKey, dashboardKeys.capacity('org-a'));
  assert.ok(dashboardKeysInclude([teamCapacityKey], dashboardKeysForScopes('org-a', ['team'])[0]));
  assert.notDeepEqual(teamCapacityKey, dashboardKeys.teamCapacity('org-b'));
});

test('SELLER searches available email and phone values locally', () => {
  const page = parseTeamMembersPage({
    items: [
      { membershipId: 'membership-1', name: 'Ana Vendedora', email: 'ana@example.com', roles: ['SELLER'], membershipStatus: 'ACTIVE', phone: { activePhoneE164: '+5511999990000', requestedPhoneE164: null, display: '+5511999990000', status: 'ACTIVE' }, lastUsageAt: null },
      { membershipId: 'membership-2', name: 'Bruno Vendedor', email: 'bruno@example.com', roles: ['SELLER'], membershipStatus: 'ACTIVE', phone: { activePhoneE164: '+5511988880000', requestedPhoneE164: null, display: '+5511988880000', status: 'ACTIVE' }, lastUsageAt: null },
    ], nextCursor: null,
  });
  const emailHtml = renderToStaticMarkup(React.createElement(SellerTeamMemberList, { members: page.items, ownMembershipId: 'membership-1', query: 'bruno@example.com' }));
  assert.match(emailHtml, /Bruno Vendedor/u);
  assert.doesNotMatch(emailHtml, /Ana Vendedora/u);
  const phoneHtml = renderToStaticMarkup(React.createElement(SellerTeamMemberList, { members: page.items, ownMembershipId: 'membership-1', query: '88880000' }));
  assert.match(phoneHtml, /Bruno Vendedor/u);
  assert.doesNotMatch(phoneHtml, /Ana Vendedora/u);
});

test('SELLER sees only read-only seat totals when team capacity provides them', () => {
  const html = renderToStaticMarkup(React.createElement(SellerTeamCapacity, { contracted: 5, occupied: 3, available: 2 }));
  assert.match(html, /Vagas contratadas/u);
  assert.match(html, /Vagas ocupadas/u);
  assert.match(html, /Vagas disponíveis/u);
  assert.match(html, /Vagas contratadas/u);
  assert.match(html, />3\/5</u);
  assert.match(html, />2</u);
  assert.doesNotMatch(html, /button|alterar|editar|remover/u);
});

test('SELLER capacity keeps unknown contract and availability values visibly unknown', () => {
  const html = renderToStaticMarkup(React.createElement(SellerTeamCapacity, { contracted: null, occupied: 3, available: null }));
  assert.match(html, />3\/—</u);
  assert.match(html, /Vagas disponíveis/u);
  assert.match(html, /leading-none[^>]*>—<\/p>/u);
});

test('SELLER loads capacity from team read and never requests billing summary', () => {
  const component = readFileSync(new URL('../src/components/SellerTeamPanel.tsx', import.meta.url), 'utf8');
  assert.match(component, /getDashboardTeamCapacity/u);
  assert.doesNotMatch(component, /getDashboardBillingSummary/u);
  assert.match(component, /dashboardKeys\.teamCapacity\(session\.organization\.id\)/u);
});
