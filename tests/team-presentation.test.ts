import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TeamMembersTable } from '../src/components/team/TeamSharedLayout.tsx';

import * as team from '../src/dashboard/team.ts';

const noEmailFixture = {
  membershipId: 'member-1',
  name: 'Ana Souza',
  email: null,
  roles: ['SELLER'],
  membershipStatus: 'ACTIVE',
  phone: {
    activePhoneE164: '+5511999990000',
    requestedPhoneE164: '+5511988880000',
    display: '+5511988880000',
    status: 'CHANGE_PENDING',
  },
  lastUsageAt: null,
};

test('parses optional email and phone replacement state', () => {
  const member = team.parseTeamMembersPage({ items: [noEmailFixture], nextCursor: null }).items[0];

  assert.equal(member.emailLabel, 'Sem e-mail cadastrado');
  assert.equal(member.phoneStatusLabel, 'Troca em andamento');
  assert.equal(team.teamPhoneDisplay(member), '+55 (11) 98888-0000');
  assert.equal(member.lastUsedLabel, 'Sem registros');
  assert.equal(member.roleLabel, 'Vendedor');
});

test('shows OWNER as Gestor without changing the internal role', () => {
  const member = team.parseTeamMembersPage({ items: [{ ...noEmailFixture, roles: ['OWNER'] }], nextCursor: null }).items[0];
  assert.equal(member.roleLabel, 'Gestor');
  assert.deepEqual(member.roles, ['OWNER']);
});

test('does not manufacture an email for a member without email', () => {
  const member = team.parseTeamMembersPage({ items: [noEmailFixture], nextCursor: null }).items[0];
  assert.ok(!team.teamRow(member).includes('@ceruti.com.br'));
});

test('puts the logged-in collaborator first and keeps everyone else alphabetically sorted', () => {
  const members = team.parseTeamMembersPage({
    items: [
      { ...noEmailFixture, membershipId: 'marcelo', name: 'Marcelo' },
      { ...noEmailFixture, membershipId: 'owner', name: 'Vendedor 7002', roles: ['OWNER'] },
      { ...noEmailFixture, membershipId: 'cristian', name: 'Cristian' },
      { ...noEmailFixture, membershipId: 'seller', name: 'Guilherme', roles: ['SELLER'] },
    ],
    nextCursor: null,
  }).items;

  const ownerView = team.sortTeamMembersForCurrentUser(members, 'owner');
  assert.deepEqual(ownerView.map((member) => member.membershipId), ['owner', 'cristian', 'seller', 'marcelo']);
  const sellerView = team.sortTeamMembersForCurrentUser(members, 'seller');
  assert.deepEqual(sellerView.map((member) => member.membershipId), ['seller', 'cristian', 'marcelo', 'owner']);
  assert.deepEqual(members.map((member) => member.membershipId), ['marcelo', 'owner', 'cristian', 'seller']);

  const renderedNames = (ownMembershipId: string) => {
    const html = renderToStaticMarkup(React.createElement(TeamMembersTable, {
      members,
      ownMembershipId,
      renderEmail: () => null,
      renderPhone: () => null,
      renderActions: () => null,
    }));
    return [...html.matchAll(/<p class="break-words font-bold text-slate-900">([^<]+)<\/p>/gu)].map((match) => match[1]);
  };
  assert.deepEqual(renderedNames('owner'), ['Vendedor 7002', 'Cristian', 'Guilherme', 'Marcelo']);
  assert.deepEqual(renderedNames('seller'), ['Guilherme', 'Cristian', 'Marcelo', 'Vendedor 7002']);
});

test('monitoring selector member data does not invent a period plan count', () => {
  const member = team.parseTeamMembersPage({ items: [noEmailFixture], nextCursor: null }).items[0];
  assert.equal('plansGenerated' in member, false);
});

test('shows retry only after a failed phone change', () => {
  const member = team.parseTeamMembersPage({
    items: [{ ...noEmailFixture, phone: { ...noEmailFixture.phone, status: 'CHANGE_FAILED' } }],
    nextCursor: null,
  }).items[0];
  const active = team.parseTeamMembersPage({
    items: [{ ...noEmailFixture, phone: { ...noEmailFixture.phone, status: 'ACTIVE', requestedPhoneE164: null, display: '+5511999990000' } }],
    nextCursor: null,
  }).items[0];

  assert.ok(team.teamActions(member).includes('Tentar novamente'));
  assert.ok(!team.teamActions(active).includes('Tentar novamente'));
});

test('last usage uses the real API timestamp', () => {
  const member = team.parseTeamMembersPage({
    items: [{ ...noEmailFixture, lastUsageAt: '2026-09-22T12:00:00.000Z' }],
    nextCursor: null,
  }).items[0];

  assert.match(member.lastUsedLabel, /\d{2}:\d{2}/);
  assert.notEqual(member.lastUsageAt, null);
});

test('last usage renders Hoje, Ontem and older calendar dates', () => {
  const now = new Date(2026, 8, 22, 12, 30);
  assert.match(team.formatLastUsageAt(new Date(2026, 8, 22, 9, 5).toISOString(), now), /^Hoje, 09:05$/);
  assert.match(team.formatLastUsageAt(new Date(2026, 8, 21, 18, 7).toISOString(), now), /^Ontem, 18:07$/);
  assert.match(team.formatLastUsageAt(new Date(2026, 8, 19, 8, 6).toISOString(), now), /^Há 3 dias, 08:06$/);
  assert.match(team.formatLastUsageAt(new Date(2026, 8, 10, 8, 6).toISOString(), now), /set.*2026, 08:06/i);
});

test('does not fall back to the old usage timestamp property', () => {
  const parsed = team.parseTeamMembersPage({
    items: [{ ...noEmailFixture, lastUsageAt: undefined, lastUsedAt: '2026-09-22T12:00:00.000Z' }],
    nextCursor: null,
  });
  assert.equal(parsed.items[0].lastUsageAt, null);
  assert.equal(parsed.items[0].lastUsedLabel, 'Sem registros');
});

test('maps the required API conflicts to actionable messages', () => {
  assert.equal(typeof team.teamErrorMessage, 'function');
  const errorMessage = team.teamErrorMessage as (code: string) => string;
  assert.match(errorMessage('EMAIL_IN_USE'), /e-mail/i);
  assert.match(errorMessage('PHONE_IN_USE'), /WhatsApp/i);
  assert.match(errorMessage('PHONE_CHANGE_IN_PROGRESS'), /andamento/i);
  assert.match(errorMessage('NO_AVAILABLE_AGENT_SEAT'), /vaga/i);
});

test('does not allow removing OWNER or the logged-in membership', () => {
  const seller = team.parseTeamMembersPage({ items: [noEmailFixture], nextCursor: null }).items[0];
  const owner = team.parseTeamMembersPage({ items: [{ ...noEmailFixture, roles: ['OWNER'] }], nextCursor: null }).items[0];

  assert.equal(typeof team.canRemoveTeamMember, 'function');
  const canRemove = team.canRemoveTeamMember as (member: typeof seller, actorMembershipId: string) => boolean;
  assert.equal(canRemove(seller, seller.membershipId), false);
  assert.equal(canRemove(owner, 'other-actor'), false);
  assert.equal(canRemove(seller, 'other-actor'), true);
});

test('labels revocation pending and keeps retry for failed access', () => {
  const pending = team.parseTeamMembersPage({
    items: [{ ...noEmailFixture, phone: { ...noEmailFixture.phone, status: 'REVOKE_PENDING' } }],
    nextCursor: null,
  }).items[0];
  const failed = team.parseTeamMembersPage({
    items: [{ ...noEmailFixture, phone: { ...noEmailFixture.phone, status: 'FAILED' } }],
    nextCursor: null,
  }).items[0];

  assert.equal(pending.phoneStatusLabel, 'Revogação em andamento');
  assert.ok(team.teamActions(failed).includes('Tentar novamente'));
});

test('exposes inline email and WhatsApp editing only when the API rules allow it', () => {
  const active = team.parseTeamMembersPage({ items: [{
    ...noEmailFixture,
    phone: { ...noEmailFixture.phone, requestedPhoneE164: null, status: 'ACTIVE' },
  }], nextCursor: null }).items[0];
  const changing = team.parseTeamMembersPage({
    items: [{ ...noEmailFixture, phone: { ...noEmailFixture.phone, status: 'CHANGE_PENDING' } }],
    nextCursor: null,
  }).items[0];
  const revoking = team.parseTeamMembersPage({
    items: [{ ...noEmailFixture, phone: { ...noEmailFixture.phone, status: 'REVOKE_PENDING' } }],
    nextCursor: null,
  }).items[0];

  assert.equal(typeof team.teamMemberCapabilities, 'function');
  const capabilities = team.teamMemberCapabilities as (member: typeof active, actorId: string) => {
    editEmail: boolean; editPhone: boolean; remove: boolean;
  };
  assert.deepEqual(capabilities(active, 'actor-2'), { editEmail: true, editPhone: true, remove: true });
  assert.deepEqual(capabilities(changing, 'actor-2'), { editEmail: true, editPhone: false, remove: true });
  assert.deepEqual(capabilities(revoking, 'actor-2'), { editEmail: true, editPhone: false, remove: true });
});

test('provides responsive list classes for cards, a readable scrolling table and a bounded list viewport', () => {
  assert.equal(typeof team.teamResponsiveLayout, 'object');
  const layout = team.teamResponsiveLayout as Record<string, string>;
  assert.match(layout.cards, /lg:hidden/);
  assert.match(layout.table, /hidden lg:block/);
  assert.match(layout.tableViewport, /overflow-x-auto/);
  assert.match(layout.tableContent, /min-w/);
  assert.match(layout.listViewport, /max-h/);
  assert.match(layout.listViewport, /overflow-y-auto/);
});
