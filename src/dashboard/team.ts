export type TeamPhoneStatus =
  | 'RESERVED'
  | 'PROVISIONING'
  | 'ACTIVE'
  | 'SUSPENDED'
  | 'CHANGE_PENDING'
  | 'CHANGE_FAILED'
  | 'REVOKE_PENDING'
  | 'FAILED'
  | 'REVOKED';

export interface TeamMember {
  membershipId: string;
  name: string;
  email: string | null;
  emailLabel: string;
  roles: string[];
  membershipStatus: string;
  membershipStatusLabel: string;
  roleLabel: string;
  phone: {
    activePhoneE164: string | null;
    requestedPhoneE164: string | null;
    display: string | null;
    status: TeamPhoneStatus;
  };
  phoneStatusLabel: string;
  lastUsedAt: string | null;
  lastUsedLabel: string;
}

export interface TeamMembersPage {
  items: TeamMember[];
  nextCursor: string | null;
}

class TeamContractError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TeamContractError';
  }
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TeamContractError('Equipe invalida.');
  return value as Record<string, unknown>;
}

function optionalString(value: unknown): string | null {
  return value === null || value === undefined ? null : typeof value === 'string' ? value : (() => { throw new TeamContractError('Equipe invalida.'); })();
}

function phoneStatus(value: unknown): TeamPhoneStatus {
  const statuses: TeamPhoneStatus[] = [
    'RESERVED', 'PROVISIONING', 'ACTIVE', 'SUSPENDED', 'CHANGE_PENDING',
    'CHANGE_FAILED', 'REVOKE_PENDING', 'FAILED', 'REVOKED',
  ];
  if (typeof value !== 'string' || !statuses.includes(value as TeamPhoneStatus)) {
    throw new TeamContractError('Estado de WhatsApp invalido.');
  }
  return value as TeamPhoneStatus;
}

const phoneLabels: Record<TeamPhoneStatus, string> = {
  RESERVED: 'Aguardando provisionamento',
  PROVISIONING: 'Configurando WhatsApp',
  ACTIVE: 'Ativo',
  SUSPENDED: 'Suspenso',
  CHANGE_PENDING: 'Troca em andamento',
  CHANGE_FAILED: 'Falha na troca',
  REVOKE_PENDING: 'Revogação em andamento',
  FAILED: 'Falha no provisionamento',
  REVOKED: 'Revogado',
};

const membershipLabels: Record<string, string> = {
  ACTIVE: 'Ativo',
  REMOVED: 'Removido',
};

function roleLabel(roles: string[]) {
  if (roles.includes('OWNER')) return 'Proprietário';
  if (roles.includes('SELLER')) return 'Vendedor';
  return roles.join(' / ') || 'Sem função';
}

function parseTeamMember(value: unknown): TeamMember {
  const source = record(value);
  const phoneSource = record(source.phone);
  if (
    typeof source.membershipId !== 'string'
    || typeof source.name !== 'string'
    || !Array.isArray(source.roles)
    || source.roles.some((role) => typeof role !== 'string')
    || typeof source.membershipStatus !== 'string'
  ) throw new TeamContractError('Colaborador invalido.');

  const activePhoneE164 = optionalString(phoneSource.activePhoneE164);
  const requestedPhoneE164 = optionalString(phoneSource.requestedPhoneE164);
  const display = optionalString(phoneSource.display);
  const status = phoneStatus(phoneSource.status);
  const email = optionalString(source.email);
  const lastUsedAt = optionalString(source.lastUsedAt);
  return {
    membershipId: source.membershipId,
    name: source.name,
    email,
    emailLabel: email ?? 'Sem e-mail cadastrado',
    roles: source.roles as string[],
    membershipStatus: source.membershipStatus,
    membershipStatusLabel: membershipLabels[source.membershipStatus] ?? source.membershipStatus,
    roleLabel: roleLabel(source.roles as string[]),
    phone: { activePhoneE164, requestedPhoneE164, display, status },
    phoneStatusLabel: phoneLabels[status],
    lastUsedAt,
    lastUsedLabel: lastUsedAt === null ? 'Sem registros' : 'Ainda não disponível',
  };
}

export function parseTeamMembersPage(value: unknown): TeamMembersPage {
  const source = record(value);
  if (!Array.isArray(source.items)) throw new TeamContractError('Lista de equipe invalida.');
  const nextCursor = optionalString(source.nextCursor);
  return {
    items: source.items.map(parseTeamMember),
    nextCursor,
  };
}

export function teamRow(member: TeamMember): string {
  return [member.name, member.emailLabel, teamPhoneDisplay(member), member.roleLabel, member.membershipStatusLabel, member.phoneStatusLabel, member.lastUsedLabel].join(' | ');
}

export function teamPhoneDisplay(member: TeamMember): string {
  const isPhoneChange = member.phone.status === 'CHANGE_PENDING' || member.phone.status === 'CHANGE_FAILED';
  return (isPhoneChange ? member.phone.requestedPhoneE164 : null) ?? member.phone.display ?? 'Sem WhatsApp';
}

export function teamActions(member: Pick<TeamMember, 'phone'>): string[] {
  return member.phone.status === 'CHANGE_FAILED' || member.phone.status === 'FAILED' ? ['Tentar novamente'] : [];
}

export function canRemoveTeamMember(member: Pick<TeamMember, 'membershipId' | 'roles'>, actorMembershipId: string) {
  return member.membershipId !== actorMembershipId && !member.roles.includes('OWNER');
}

export function teamMemberCapabilities(member: TeamMember, actorMembershipId: string) {
  const activeMembership = member.membershipStatus !== 'REMOVED';
  const phoneCanChange = !['PROVISIONING', 'CHANGE_PENDING', 'REVOKE_PENDING', 'REVOKED'].includes(member.phone.status);
  return {
    editEmail: activeMembership,
    editPhone: activeMembership && phoneCanChange,
    remove: canRemoveTeamMember(member, actorMembershipId),
  };
}

export const teamResponsiveLayout = {
  cards: 'md:hidden',
  table: 'hidden md:block',
  tableContent: 'min-w-[960px]',
  tableViewport: 'overflow-x-auto',
  listViewport: 'max-h-[62vh] overflow-y-auto',
} as const;

export function teamErrorMessage(code: string) {
  if (code === 'EMAIL_IN_USE') return 'Este e-mail já está em uso por outra identidade.';
  if (code === 'PHONE_IN_USE') return 'Este WhatsApp já possui um acesso ativo ao Agent Campo.';
  if (code === 'PHONE_CHANGE_IN_PROGRESS') return 'Já existe uma troca de WhatsApp em andamento para este colaborador.';
  if (code === 'NO_AVAILABLE_AGENT_SEAT') return 'Não há vaga disponível para este acesso.';
  if (code === 'SELF_REMOVAL_FORBIDDEN') return 'Você não pode excluir o próprio acesso.';
  if (code === 'OWNER_REMOVAL_FORBIDDEN') return 'O vínculo OWNER não pode ser excluído.';
  if (code === 'EMAIL_CHANGE_MULTI_ORGANIZATION_FORBIDDEN') return 'O e-mail só pode ser alterado para uma identidade com uma única membership.';
  return 'Não foi possível concluir a operação. Tente novamente.';
}
