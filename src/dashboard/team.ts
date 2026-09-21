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
    phone: { activePhoneE164, requestedPhoneE164, display, status },
    phoneStatusLabel: phoneLabels[status],
    lastUsedAt,
    lastUsedLabel: lastUsedAt ?? 'Sem registros',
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
  return [member.name, member.emailLabel, member.phone.display ?? 'Sem WhatsApp', member.phoneStatusLabel, member.lastUsedLabel].join(' | ');
}

export function teamActions(member: Pick<TeamMember, 'phone'>): string[] {
  return member.phone.status === 'CHANGE_FAILED' ? ['Tentar novamente'] : [];
}
