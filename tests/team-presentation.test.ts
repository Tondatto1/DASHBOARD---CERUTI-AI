import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseTeamMembersPage, teamActions, teamRow } from '../src/dashboard/team.ts';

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
  lastUsedAt: null,
};

test('parses optional email and phone replacement state', () => {
  const member = parseTeamMembersPage({ items: [noEmailFixture], nextCursor: null }).items[0];

  assert.equal(member.emailLabel, 'Sem e-mail cadastrado');
  assert.equal(member.phoneStatusLabel, 'Troca em andamento');
  assert.equal(member.phone.display, '+5511988880000');
});

test('does not manufacture an email for a member without email', () => {
  const member = parseTeamMembersPage({ items: [noEmailFixture], nextCursor: null }).items[0];
  assert.ok(!teamRow(member).includes('@ceruti.com.br'));
});

test('shows retry only after a failed phone change', () => {
  const member = parseTeamMembersPage({
    items: [{ ...noEmailFixture, phone: { ...noEmailFixture.phone, status: 'CHANGE_FAILED' } }],
    nextCursor: null,
  }).items[0];
  const active = parseTeamMembersPage({
    items: [{ ...noEmailFixture, phone: { ...noEmailFixture.phone, status: 'ACTIVE', requestedPhoneE164: null, display: '+5511999990000' } }],
    nextCursor: null,
  }).items[0];

  assert.ok(teamActions(member).includes('Tentar novamente'));
  assert.ok(!teamActions(active).includes('Tentar novamente'));
});
