import assert from 'node:assert/strict';
import { test } from 'node:test';

import { countPendingTeamRevocations, teamCapacityPresentation } from '../src/dashboard/team-capacity-presentation.ts';
import { loadAllTeamMembers, parseTeamMembersPage, teamMemberCapabilities, type TeamMember } from '../src/dashboard/team.ts';

function member(name: string, status: TeamMember['phone']['status']): TeamMember {
  return {
    membershipId: name,
    name,
    email: null,
    emailLabel: 'Sem e-mail cadastrado',
    roles: ['SELLER'],
    membershipStatus: status === 'REVOKE_PENDING' ? 'SUSPENDED' : 'ACTIVE',
    membershipStatusLabel: status === 'REVOKE_PENDING' ? 'Suspenso' : 'Ativo',
    roleLabel: 'Vendedor',
    assignmentStatus: null,
    phone: { activePhoneE164: null, requestedPhoneE164: null, display: null, status },
    phoneStatusLabel: status,
    lastUsageAt: null,
    lastUsedLabel: 'Sem registros',
  };
}

test('uses API seat totals and explains active collaborators separately from pending revocations', () => {
  assert.deepEqual(teamCapacityPresentation({
    occupiedSeats: 3,
    contractedSeats: 3,
    activeCollaborators: 2,
    pendingRevocations: 1,
    availableSeats: 0,
  }), {
    occupiedLabel: '3/3',
    activeAndPendingLabel: '2 colaboradores ativos · 1 revogação pendente',
    pendingRevocationLabel: '1 revogação pendente',
    availableLabel: '0 vagas disponíveis',
    unavailableMessage: 'Uma vaga será liberada quando a remoção do colaborador for confirmada pelo agente.',
  });
});

test('uses singular collaborator copy and plural pending copy', () => {
  const presentation = teamCapacityPresentation({
    occupiedSeats: 2,
    contractedSeats: 2,
    activeCollaborators: 1,
    pendingRevocations: 2,
    availableSeats: 0,
  });

  assert.equal(presentation.activeAndPendingLabel, '1 colaborador ativo · 2 revogações pendentes');
  assert.equal(presentation.pendingRevocationLabel, '2 revogações pendentes');
  assert.equal(presentation.unavailableMessage, 'Vagas serão liberadas quando as remoções dos colaboradores forem confirmadas pelos agentes.');
});

test('keeps the general no-seat message when no revocation is pending', () => {
  const presentation = teamCapacityPresentation({
    occupiedSeats: 1,
    contractedSeats: 1,
    activeCollaborators: 1,
    pendingRevocations: 0,
    availableSeats: 0,
  });

  assert.equal(presentation.pendingRevocationLabel, null);
  assert.equal(presentation.unavailableMessage, 'Não há vagas disponíveis para adicionar outro colaborador.');
});

test('shows an available-seat count and does not claim a seat will be freed', () => {
  const presentation = teamCapacityPresentation({
    occupiedSeats: 1,
    contractedSeats: 3,
    activeCollaborators: 1,
    pendingRevocations: 1,
    availableSeats: 2,
  });

  assert.equal(presentation.availableLabel, '2 vagas disponíveis');
  assert.equal(presentation.unavailableMessage, null);
});

test('shows a newly available seat after a revocation has completed', () => {
  const presentation = teamCapacityPresentation({
    occupiedSeats: 2,
    contractedSeats: 3,
    activeCollaborators: 2,
    pendingRevocations: 0,
    availableSeats: 1,
  });

  assert.equal(presentation.occupiedLabel, '2/3');
  assert.equal(presentation.pendingRevocationLabel, null);
  assert.equal(presentation.availableLabel, '1 vaga disponível');
  assert.equal(presentation.unavailableMessage, null);
});

test('does not attribute zero availability to revocations when that count is unavailable', () => {
  const presentation = teamCapacityPresentation({
    occupiedSeats: null,
    contractedSeats: null,
    activeCollaborators: null,
    pendingRevocations: null,
    availableSeats: 0,
  });

  assert.equal(presentation.occupiedLabel, '—/—');
  assert.equal(presentation.activeAndPendingLabel, 'Total de colaboradores ativos indisponível');
  assert.equal(presentation.pendingRevocationLabel, null);
  assert.equal(presentation.unavailableMessage, 'Não há vagas disponíveis para adicionar outro colaborador.');
});

test('counts revocation-pending statuses without treating other provisioning states as revocations', () => {
  assert.equal(countPendingTeamRevocations([
    member('suspended', 'REVOKE_PENDING'),
    member('provisioning', 'PROVISIONING'),
    member('active', 'ACTIVE'),
    member('revoked', 'REVOKED'),
  ]), 1);
});

test('counts pending revocations across the complete paginated organization list', async () => {
  const members = await loadAllTeamMembers(async (cursor) => cursor
    ? { items: [member('pending-2', 'REVOKE_PENDING')], nextCursor: null }
    : { items: [member('active', 'ACTIVE')], nextCursor: 'page-2' });

  assert.equal(countPendingTeamRevocations(members), 1);
});

test('shows provisioning failures clearly and keeps failed revocations counted as occupied seats', () => {
  const result = parseTeamMembersPage({
    items: [
      {
        membershipId: 'failed-activation', name: 'Cristian', email: null, roles: ['SELLER'],
        membershipStatus: 'ACTIVE', assignmentStatus: 'FAILED',
        phone: {
          activePhoneE164: null, requestedPhoneE164: null, display: '+5511999990000',
          status: 'PROVISIONING_FAILED', errorCode: 'AGENT_ASSIGNMENT_STATE_INVALID',
        },
        lastUsageAt: null,
      },
      {
        membershipId: 'failed-revocation', name: 'Ana', email: null, roles: ['SELLER'],
        membershipStatus: 'SUSPENDED', assignmentStatus: 'REVOKE_PENDING',
        phone: {
          activePhoneE164: '+5511988880000', requestedPhoneE164: null, display: '+5511988880000',
          status: 'REVOKE_FAILED', errorCode: 'AGENT_TIMEOUT',
        },
        lastUsageAt: null,
      },
    ],
    nextCursor: null,
  });

  assert.equal(result.items[0].phoneStatusLabel, 'Falha no provisionamento');
  assert.equal(result.items[0].phone.errorCode, 'AGENT_ASSIGNMENT_STATE_INVALID');
  assert.equal(result.items[1].phoneStatusLabel, 'Falha na revogação');
  assert.equal(result.items[1].phone.errorCode, 'AGENT_TIMEOUT');
  assert.equal(countPendingTeamRevocations(result.items), 1);
  assert.equal(teamMemberCapabilities(result.items[0], 'owner').editPhone, false);
  assert.equal(teamMemberCapabilities(result.items[1], 'owner').editPhone, false);
});
