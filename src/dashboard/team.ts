import { formatPhoneE164 } from './phone-format';

export type TeamPhoneStatus =
  | 'RESERVED'
  | 'PROVISIONING'
  | 'ACTIVE'
  | 'SUSPENDED'
  | 'CHANGE_PENDING'
  | 'CHANGE_FAILED'
  | 'PROVISIONING_FAILED'
  | 'REVOKE_PENDING'
  | 'REVOKE_FAILED'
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
  assignmentStatus: string | null;
  phone: {
    activePhoneE164: string | null;
    requestedPhoneE164: string | null;
    display: string | null;
    status: TeamPhoneStatus;
    errorCode?: string;
  } | null;
  phoneStatusLabel: string;
  lastUsageAt: string | null;
  lastUsedLabel: string;
}

export interface TeamMembersPage {
  items: TeamMember[];
  nextCursor: string | null;
}

export class TeamContractError extends Error {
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
    'CHANGE_FAILED', 'PROVISIONING_FAILED', 'REVOKE_PENDING', 'REVOKE_FAILED', 'FAILED', 'REVOKED',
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
  PROVISIONING_FAILED: 'Falha no provisionamento',
  REVOKE_PENDING: 'Revogação em andamento',
  REVOKE_FAILED: 'Falha na revogação',
  FAILED: 'Falha no provisionamento',
  REVOKED: 'Revogado',
};

const membershipLabels: Record<string, string> = {
  ACTIVE: 'Ativo',
  SUSPENDED: 'Suspenso',
  REMOVED: 'Removido',
};

function roleLabel(roles: string[]) {
  if (roles.includes('OWNER')) return 'Gestor';
  if (roles.includes('SELLER')) return 'Vendedor';
  return roles.join(' / ') || 'Sem função';
}

export function formatLastUsageAt(value: string | null, now = new Date()): string {
  if (value === null) return 'Sem registros';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Sem registros';
  const dateKey = (item: Date) => `${item.getFullYear()}-${item.getMonth()}-${item.getDate()}`;
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const time = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(date);
  if (dateKey(date) === dateKey(now)) return `Hoje, ${time}`;
  if (dateKey(date) === dateKey(yesterday)) return `Ontem, ${time}`;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const daysAgo = Math.floor((startOfToday.getTime() - startOfDate.getTime()) / 86_400_000);
  if (daysAgo > 1 && daysAgo <= 6) return `Há ${daysAgo} dias, ${time}`;
  const dateLabel = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
    .format(date).replace('.', '');
  return `${dateLabel}, ${time}`;
}

function parseTeamMember(value: unknown): TeamMember {
  const source = record(value);
  const phoneSource = source.phone === undefined || source.phone === null ? null : record(source.phone);
  if (
    typeof source.membershipId !== 'string'
    || typeof source.name !== 'string'
    || !Array.isArray(source.roles)
    || source.roles.some((role) => typeof role !== 'string')
    || typeof source.membershipStatus !== 'string'
  ) throw new TeamContractError('Colaborador invalido.');

  const activePhoneE164 = phoneSource ? optionalString(phoneSource.activePhoneE164) : null;
  const requestedPhoneE164 = phoneSource ? optionalString(phoneSource.requestedPhoneE164) : null;
  const display = phoneSource ? optionalString(phoneSource.display) : null;
  const status = phoneSource ? phoneStatus(phoneSource.status) : null;
  const errorCode = phoneSource ? optionalString(phoneSource.errorCode) : null;
  const email = optionalString(source.email);
  const assignmentStatus = optionalString(source.assignmentStatus);
  const rawLastUsageAt = source.lastUsageAt ?? null;
  if (rawLastUsageAt !== null && typeof rawLastUsageAt !== 'string') throw new TeamContractError('Último uso inválido.');
  const lastUsageAt = rawLastUsageAt as string | null;
  if (lastUsageAt !== null && !Number.isFinite(Date.parse(lastUsageAt))) throw new TeamContractError('Data de último uso inválida.');
  return {
    membershipId: source.membershipId,
    name: source.name,
    email,
    emailLabel: Object.prototype.hasOwnProperty.call(source, 'email') ? email ?? 'Sem e-mail cadastrado' : '',
    roles: source.roles as string[],
    membershipStatus: source.membershipStatus,
    membershipStatusLabel: membershipLabels[source.membershipStatus] ?? source.membershipStatus,
    roleLabel: roleLabel(source.roles as string[]),
    assignmentStatus,
    phone: phoneSource ? { activePhoneE164, requestedPhoneE164, display, status: status!, ...(errorCode ? { errorCode } : {}) } : null,
    phoneStatusLabel: Object.prototype.hasOwnProperty.call(source, 'phone')
      ? status ? phoneLabels[status] : 'Não disponibilizado'
      : '',
    lastUsageAt,
    lastUsedLabel: Object.prototype.hasOwnProperty.call(source, 'lastUsageAt') ? formatLastUsageAt(lastUsageAt) : '',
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

export async function loadAllTeamMembers(
  loadPage: (cursor?: string) => Promise<TeamMembersPage>,
): Promise<TeamMember[]> {
  const items: TeamMember[] = [];
  const seenCursors = new Set<string>();
  let cursor: string | undefined;

  do {
    const page = await loadPage(cursor);
    items.push(...page.items);
    if (!page.nextCursor) break;
    if (seenCursors.has(page.nextCursor)) throw new TeamContractError('Cursor de equipe repetido.');
    seenCursors.add(page.nextCursor);
    cursor = page.nextCursor;
  } while (cursor);

  return items;
}

export function sortMonitoringMembers(members: TeamMember[]): TeamMember[] {
  const collator = new Intl.Collator('pt-BR', { sensitivity: 'base' });
  return [...members]
    .filter((member) => member.membershipStatus !== 'REMOVED')
    .sort((left, right) => collator.compare(left.name, right.name) || left.membershipId.localeCompare(right.membershipId));
}

export function sortTeamMembersForCurrentUser(members: TeamMember[], ownMembershipId: string): TeamMember[] {
  const collator = new Intl.Collator('pt-BR', { sensitivity: 'base' });
  return [...members].sort((left, right) => {
    const ownOrder = Number(right.membershipId === ownMembershipId) - Number(left.membershipId === ownMembershipId);
    return ownOrder || collator.compare(left.name, right.name) || left.membershipId.localeCompare(right.membershipId);
  });
}

export function teamRow(member: TeamMember): string {
  return [member.name, member.emailLabel, teamPhoneDisplay(member), member.roleLabel, member.membershipStatusLabel, member.phoneStatusLabel, member.lastUsedLabel].join(' | ');
}

export function teamPhoneDisplay(member: TeamMember): string {
  if (!member.phone) return 'Não disponibilizado';
  const isPhoneChange = member.phone.status === 'CHANGE_PENDING' || member.phone.status === 'CHANGE_FAILED';
  const e164 = (isPhoneChange ? member.phone.requestedPhoneE164 : null) ?? member.phone.activePhoneE164;
  if (e164) return formatPhoneE164(e164) ?? 'Sem WhatsApp';
  return formatPhoneE164(member.phone.display) ?? 'Sem WhatsApp';
}

export function teamActions(member: Pick<TeamMember, 'phone'>): string[] {
  if (!member.phone) return [];
  return member.phone.status === 'CHANGE_FAILED' || member.phone.status === 'FAILED' ? ['Tentar novamente'] : [];
}

export function canRemoveTeamMember(member: Pick<TeamMember, 'membershipId' | 'roles'>, actorMembershipId: string) {
  return member.membershipId !== actorMembershipId && !member.roles.includes('OWNER');
}

export function teamMemberCapabilities(member: TeamMember, actorMembershipId: string) {
  const activeMembership = member.membershipStatus !== 'REMOVED';
  const phoneCanChange = Boolean(member.phone && !['PROVISIONING', 'PROVISIONING_FAILED', 'CHANGE_PENDING', 'REVOKE_PENDING', 'REVOKE_FAILED', 'REVOKED'].includes(member.phone.status));
  return {
    editEmail: activeMembership,
    editPhone: activeMembership && phoneCanChange,
    remove: canRemoveTeamMember(member, actorMembershipId),
  };
}

export const teamResponsiveLayout = {
  cards: 'lg:hidden',
  table: 'hidden lg:block',
  tableContent: 'min-w-[960px]',
  tableViewport: 'overflow-x-auto',
  listViewport: 'max-h-[62vh] overflow-y-auto',
} as const;

export function teamErrorMessage(code: string, apiMessage?: string) {
  if (apiMessage?.trim()) return apiMessage;
  if (code === 'EMAIL_IN_USE') return 'Este e-mail já está em uso por outra identidade.';
  if (code === 'PHONE_IN_USE') return 'Este WhatsApp já possui um acesso ativo ao Agent Campo.';
  if (code === 'PHONE_CHANGE_IN_PROGRESS') return 'Já existe uma troca de WhatsApp em andamento para este colaborador.';
  if (code === 'NO_AVAILABLE_AGENT_SEAT') return 'Não há vaga disponível para este acesso.';
  if (code === 'SELF_REMOVAL_FORBIDDEN') return 'Você não pode excluir o próprio acesso.';
  if (code === 'OWNER_REMOVAL_FORBIDDEN') return 'O vínculo OWNER não pode ser excluído.';
  if (code === 'EMAIL_CHANGE_MULTI_ORGANIZATION_FORBIDDEN') return 'O e-mail só pode ser alterado para uma identidade com uma única membership.';
  return 'Não foi possível concluir a operação. Tente novamente.';
}
