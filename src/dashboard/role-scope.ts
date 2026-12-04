import type { TeamMember } from './team';

export interface ActiveMembershipIdentity {
  membershipId: string;
  name: string;
  roles: readonly string[];
}

export function isOrganizationOwner(roles: readonly string[]) {
  return roles.includes('OWNER');
}

export function teamMemberFromActiveMembership(identity: ActiveMembershipIdentity): TeamMember {
  return {
    membershipId: identity.membershipId,
    name: identity.name.trim() || 'Usuário',
    email: null,
    emailLabel: 'E-mail não informado',
    roles: [...identity.roles],
    membershipStatus: 'ACTIVE',
    membershipStatusLabel: 'Ativo',
    roleLabel: identity.roles.includes('OWNER') ? 'Gestor' : identity.roles.includes('SELLER') ? 'Vendedor' : 'Usuário',
    assignmentStatus: null,
    phone: { activePhoneE164: null, requestedPhoneE164: null, display: null, status: 'FAILED' },
    phoneStatusLabel: 'Não informado',
    lastUsageAt: null,
    lastUsedLabel: 'Sem registros',
  };
}

export async function loadMembersForRole<T extends { membershipId: string }>(
  context: { roles: readonly string[]; own: ActiveMembershipIdentity },
  loadOrganizationMembers: () => Promise<T[]>,
): Promise<T[]> {
  if (isOrganizationOwner(context.roles)) return loadOrganizationMembers();
  if (!context.roles.includes('SELLER') || !context.own.membershipId.trim()) return [];
  return [teamMemberFromActiveMembership({ ...context.own, roles: context.roles }) as unknown as T];
}

export async function loadMembersWithSelfFallback(
  context: { roles: readonly string[]; own: ActiveMembershipIdentity },
  loadOrganizationMembers: () => Promise<TeamMember[]>,
): Promise<{ members: TeamMember[]; error: unknown | null }> {
  try {
    return { members: await loadMembersForRole(context, loadOrganizationMembers), error: null };
  } catch (error) {
    if (!isOrganizationOwner(context.roles)) throw error;
    return { members: [teamMemberFromActiveMembership({ ...context.own, roles: context.roles })], error };
  }
}
