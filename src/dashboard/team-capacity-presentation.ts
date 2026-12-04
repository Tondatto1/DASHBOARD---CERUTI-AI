import type { TeamMember } from './team';

export function countPendingTeamRevocations(members: TeamMember[]) {
  return members.filter((member) => member.phone !== null && ['REVOKE_PENDING', 'REVOKE_FAILED'].includes(member.phone.status)).length;
}

function countLabel(count: number, singular: string, plural: string) {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function teamCapacityPresentation(input: {
  occupiedSeats: number | null;
  contractedSeats: number | null;
  activeCollaborators: number | null;
  pendingRevocations: number | null;
  availableSeats: number | null;
}) {
  const activeLabel = input.activeCollaborators === null
    ? 'Total de colaboradores ativos indisponível'
    : countLabel(input.activeCollaborators, 'colaborador ativo', 'colaboradores ativos');
  const pendingLabel = input.pendingRevocations === null || input.pendingRevocations === 0
    ? null
    : countLabel(input.pendingRevocations, 'revogação pendente', 'revogações pendentes');
  const hasNoSeats = input.availableSeats !== null && input.availableSeats <= 0;
  const unavailableMessage = !hasNoSeats
    ? null
    : input.pendingRevocations === 1
      ? 'Uma vaga será liberada quando a remoção do colaborador for confirmada pelo agente.'
      : input.pendingRevocations !== null && input.pendingRevocations > 1
        ? 'Vagas serão liberadas quando as remoções dos colaboradores forem confirmadas pelos agentes.'
        : 'Não há vagas disponíveis para adicionar outro colaborador.';

  return {
    occupiedLabel: `${input.occupiedSeats ?? '—'}/${input.contractedSeats ?? '—'}`,
    activeAndPendingLabel: pendingLabel ? `${activeLabel} · ${pendingLabel}` : activeLabel,
    pendingRevocationLabel: pendingLabel,
    availableLabel: input.availableSeats === null
      ? 'Vagas disponíveis indisponíveis'
      : countLabel(input.availableSeats, 'vaga disponível', 'vagas disponíveis'),
    unavailableMessage,
  };
}
