import type { DashboardOverviewSelection } from '../auth/api';
import { monitoringPeriodKey, type DashboardMonitoringPeriod, type DashboardMonitoringSection } from './monitoring';

export type DashboardScope = 'overview' | 'team' | 'monitoring' | 'billing';

export const dashboardKeys = {
  overview: (organizationId: string, selection?: DashboardOverviewSelection) =>
    ['dashboard', organizationId, 'overview', ...(selection === undefined ? [] : [JSON.stringify(selection)])] as const,
  overviewRequest: (organizationId: string, selection: DashboardOverviewSelection, scope?: string) =>
    ['dashboard', organizationId, 'overview', 'request', JSON.stringify(selection), ...(scope ? [scope] : [])] as const,
  overviewPlans: (organizationId: string, selection: DashboardOverviewSelection, scope?: string) =>
    ['dashboard', organizationId, 'overview', 'plans', JSON.stringify(selection), ...(scope ? [scope] : [])] as const,
  overviewUsage: (organizationId: string, selection: DashboardOverviewSelection, scope?: string) =>
    ['dashboard', organizationId, 'overview', 'usage', JSON.stringify(selection), ...(scope ? [scope] : [])] as const,
  capacity: (organizationId: string) => ['dashboard', organizationId, 'team', 'capacity'] as const,
  billingSummary: (organizationId: string) => ['dashboard', organizationId, 'billing', 'summary'] as const,
  billingScope: (organizationId: string) => ['dashboard', organizationId, 'billing'] as const,
  billingLedger: (organizationId: string, kind: 'charges' | 'payments', cursor?: string) =>
    ['dashboard', organizationId, 'billing', kind, cursor ?? 'first-page'] as const,
  teamCapacity: (organizationId: string) => ['dashboard', organizationId, 'team', 'operational-capacity'] as const,
  team: (organizationId: string) => ['dashboard', organizationId, 'team'] as const,
  teamMembers: (organizationId: string, query: { q?: string; cursor?: string; limit?: number } = {}) =>
    ['dashboard', organizationId, 'team', 'members', query.q ?? '', query.cursor ?? '', query.limit ?? 25] as const,
  monitoringMembers: (organizationId: string) => ['dashboard', organizationId, 'monitoring', 'members'] as const,
  monitoring: (organizationId: string) => ['dashboard', organizationId, 'monitoring'] as const,
  conversationMessages: (organizationId: string, membershipId: string, cursor?: string) =>
    ['dashboard', organizationId, 'conversation-messages', membershipId, cursor ?? 'latest'] as const,
  monitoringRequest: (organizationId: string, membershipId: string, period: DashboardMonitoringPeriod) =>
    ['dashboard', organizationId, 'monitoring', 'request', membershipId, monitoringPeriodKey(period)] as const,
  monitoringSection: (organizationId: string, membershipId: string, section: DashboardMonitoringSection, period?: DashboardMonitoringPeriod) =>
    ['dashboard', organizationId, 'monitoring', membershipId, section, ...(period === undefined ? [] : [monitoringPeriodKey(period)])] as const,
  plans: (organizationId: string, membershipId: string, period: DashboardMonitoringPeriod) =>
    ['dashboard', organizationId, 'monitoring', membershipId, 'plans', monitoringPeriodKey(period)] as const,
  activity: (organizationId: string, membershipId: string, period: DashboardMonitoringPeriod) =>
    ['dashboard', organizationId, 'monitoring', membershipId, 'activity', monitoringPeriodKey(period)] as const,
  objections: (organizationId: string, membershipId: string, period: DashboardMonitoringPeriod) =>
    ['dashboard', organizationId, 'monitoring', membershipId, 'objections', monitoringPeriodKey(period)] as const,
};

export type DashboardQueryKey = ReturnType<typeof dashboardKeys.overview>
  | ReturnType<typeof dashboardKeys.overviewRequest>
  | ReturnType<typeof dashboardKeys.overviewPlans>
  | ReturnType<typeof dashboardKeys.overviewUsage>
  | ReturnType<typeof dashboardKeys.capacity>
  | ReturnType<typeof dashboardKeys.billingSummary>
  | ReturnType<typeof dashboardKeys.billingLedger>
  | ReturnType<typeof dashboardKeys.teamCapacity>
  | ReturnType<typeof dashboardKeys.team>
  | ReturnType<typeof dashboardKeys.teamMembers>
  | ReturnType<typeof dashboardKeys.monitoringMembers>
  | ReturnType<typeof dashboardKeys.monitoring>
  | ReturnType<typeof dashboardKeys.conversationMessages>
  | ReturnType<typeof dashboardKeys.monitoringRequest>
  | ReturnType<typeof dashboardKeys.monitoringSection>
  | ReturnType<typeof dashboardKeys.plans>
  | ReturnType<typeof dashboardKeys.activity>
  | ReturnType<typeof dashboardKeys.objections>;

export type DashboardInvalidationKey = DashboardQueryKey | ReturnType<typeof dashboardKeys.billingScope>;

export function dashboardKeysForScopes(organizationId: string, scopes: readonly DashboardScope[]): DashboardInvalidationKey[] {
  const keys: DashboardInvalidationKey[] = [];
  if (scopes.includes('overview')) keys.push(dashboardKeys.overview(organizationId));
  if (scopes.includes('team')) keys.push(dashboardKeys.team(organizationId), dashboardKeys.monitoringMembers(organizationId), dashboardKeys.capacity(organizationId), dashboardKeys.teamCapacity(organizationId));
  if (scopes.includes('monitoring')) keys.push(dashboardKeys.monitoringMembers(organizationId), dashboardKeys.monitoring(organizationId));
  if (scopes.includes('billing')) keys.push(dashboardKeys.billingScope(organizationId));
  return [...new Map(keys.map((key) => [JSON.stringify(key), key])).values()];
}

export function dashboardKeysInclude(keys: readonly DashboardInvalidationKey[], prefix: readonly unknown[]): boolean {
  return keys.some((key) => prefix.every((part, index) => key[index] === part));
}
