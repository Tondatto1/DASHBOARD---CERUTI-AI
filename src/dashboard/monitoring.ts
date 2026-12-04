export type DashboardMonitoringPreset = '7d' | '15d' | '30d';
export type DashboardMonitoringPeriod = DashboardMonitoringPreset | { from: string; to: string };
export type DashboardMonitoringSection = 'plans' | 'activity' | 'objections';
export type MonitoringObjectionSeverity = 'LOW' | 'MEDIUM' | 'HIGH';

export const monitoringMemberPickerLayout = {
  width: 'w-[min(420px,calc(100vw-2rem))]',
  listHeight: 'max-h-[360px]',
  listScroll: 'overflow-y-auto',
} as const;

export function monitoringPeriodKey(period: DashboardMonitoringPeriod) {
  return typeof period === 'string' ? { period } : { period: 'custom' as const, from: period.from, to: period.to };
}

export function monitoringPeriodLabel(period: DashboardMonitoringPeriod) {
  if (typeof period !== 'string') {
    const shortDate = (value: string) => `${value.slice(8, 10)}/${value.slice(5, 7)}/${value.slice(0, 4)}`;
    return `${shortDate(period.from)} – ${shortDate(period.to)}`;
  }
  return `últimos ${period.slice(0, -1)} dias`;
}

export function monitoringPeriodDays(period: DashboardMonitoringPeriod) {
  if (typeof period === 'string') return Number(period.slice(0, -1));
  const from = new Date(`${period.from}T00:00:00.000Z`).getTime();
  const to = new Date(`${period.to}T00:00:00.000Z`).getTime();
  return Math.floor((to - from) / 86_400_000) + 1;
}

export function monitoringPeriodCountLabel(count: number, period: DashboardMonitoringPeriod) {
  if (typeof period !== 'string') return `${count === 1 ? 'plano gerado' : 'planos gerados'} no período`;
  const days = period.slice(0, -1);
  return `${count === 1 ? 'plano gerado' : 'planos gerados'} nos últimos ${days} dias`;
}

export interface DashboardMonitoringObjection {
  category: string | null;
  categoryMetadata?: { code: string | null; label: string; description: string | null };
  occurrences: number;
  lastOccurredAt: string | null;
  severity: MonitoringObjectionSeverity;
}

export interface DashboardMonitoring {
  period: { from: string; to: string; label: string };
  seller: { id: string; name: string; phoneE164: string | null; lastUsageAt: string | null };
  activity: {
    activityType: 'FIELD_PLAN_GENERATED';
    plansGenerated: number;
    activeDays: number;
    periodDays: number;
    averagePlansPerDay: number;
    averagePlansPerActiveDay: number;
  };
  objections: DashboardMonitoringObjection[];
}

export class MonitoringContractError extends Error {
  constructor(message = 'Monitoramento inválido.') {
    super(message);
    this.name = 'MonitoringContractError';
  }
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new MonitoringContractError();
  return value as Record<string, unknown>;
}

function requiredString(value: unknown) {
  if (typeof value !== 'string' || !value.trim()) throw new MonitoringContractError();
  return value;
}

function nullableString(value: unknown): string | null {
  if (value !== null && typeof value !== 'string') throw new MonitoringContractError();
  return value as string | null;
}

function nullableRequiredString(value: unknown): string | null {
  return value === null ? null : requiredString(value);
}

function nonNegativeNumber(value: unknown) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw new MonitoringContractError();
  return value;
}

function nonNegativeInteger(value: unknown) {
  const number = nonNegativeNumber(value);
  if (!Number.isInteger(number)) throw new MonitoringContractError();
  return number;
}

function parseCategoryMetadata(value: unknown) {
  if (value === undefined || value === null) return undefined;
  const source = record(value);
  return {
    code: nullableRequiredString(source.code),
    label: requiredString(source.label),
    description: nullableString(source.description),
  };
}

function objection(value: unknown): DashboardMonitoringObjection {
  const source = record(value);
  const severity = source.severity;
  if (severity !== 'LOW' && severity !== 'MEDIUM' && severity !== 'HIGH') throw new MonitoringContractError();
  const categoryMetadata = parseCategoryMetadata(source.categoryMetadata);
  return {
    category: nullableRequiredString(source.category),
    ...(categoryMetadata ? { categoryMetadata } : {}),
    occurrences: nonNegativeInteger(source.occurrences),
    lastOccurredAt: nullableString(source.lastOccurredAt),
    severity,
  };
}

export function parseDashboardMonitoring(value: unknown, expectedMembershipId?: string): DashboardMonitoring {
  const source = record(value);
  const period = record(source.period);
  const seller = record(source.seller);
  const activity = record(source.activity);
  const objections = source.objections;
  if (!Array.isArray(objections)) throw new MonitoringContractError();
  const parsedSeller = {
    id: requiredString(seller.id),
    name: requiredString(seller.name),
    phoneE164: nullableString(seller.phoneE164),
    lastUsageAt: nullableString(seller.lastUsageAt),
  };
  if (parsedSeller.lastUsageAt !== null && !Number.isFinite(Date.parse(parsedSeller.lastUsageAt))) throw new MonitoringContractError();
  if (expectedMembershipId && parsedSeller.id !== expectedMembershipId) throw new MonitoringContractError();
  if (activity.activityType !== 'FIELD_PLAN_GENERATED') throw new MonitoringContractError();
  const parsedActivity = {
    activityType: 'FIELD_PLAN_GENERATED' as const,
    plansGenerated: nonNegativeInteger(activity.plansGenerated),
    activeDays: nonNegativeInteger(activity.activeDays),
    periodDays: nonNegativeInteger(activity.periodDays),
    averagePlansPerDay: nonNegativeNumber(activity.averagePlansPerDay),
    averagePlansPerActiveDay: nonNegativeNumber(activity.averagePlansPerActiveDay),
  };
  if (parsedActivity.periodDays < 1 || parsedActivity.activeDays > parsedActivity.periodDays) throw new MonitoringContractError();
  return {
    period: {
      from: requiredString(period.from),
      to: requiredString(period.to),
      label: requiredString(period.label),
    },
    seller: parsedSeller,
    activity: parsedActivity,
    objections: objections.map(objection),
  };
}

export function monitoringSelectionState(sellers: unknown[]) {
  return sellers.length ? { kind: 'ready' as const } : { kind: 'empty' as const };
}

export function monitoringObjectionSummary(objections: DashboardMonitoringObjection[]) {
  return objections.reduce<Record<MonitoringObjectionSeverity, number>>((summary, item) => {
    summary[item.severity] += item.occurrences;
    return summary;
  }, { HIGH: 0, MEDIUM: 0, LOW: 0 });
}

export type MonitoringErrorState =
  | { kind: 'invalid' }
  | { kind: 'seller-gone' }
  | { kind: 'organization-selection' }
  | { kind: 'forbidden' }
  | { kind: 'error' };

export function monitoringErrorState(error: unknown): MonitoringErrorState {
  const candidate = error as { name?: unknown; status?: unknown; code?: unknown } | null;
  if (candidate?.name === 'MonitoringContractError' || candidate?.code === 'INVALID_API_RESPONSE') return { kind: 'invalid' };
  if (candidate?.status === 404 || candidate?.code === 'SELLER_NOT_FOUND') return { kind: 'seller-gone' };
  if (candidate?.status === 409 || candidate?.code === 'ORGANIZATION_SELECTION_REQUIRED') return { kind: 'organization-selection' };
  if (candidate?.status === 403) return { kind: 'forbidden' };
  return { kind: 'error' };
}

export function createLatestMonitoringLoader() {
  let latestRequest = 0;
  return {
    async run<T>(load: () => Promise<T>): Promise<T | undefined> {
      const requestId = ++latestRequest;
      try {
        const result = await load();
        return requestId === latestRequest ? result : undefined;
      } catch (error) {
        if (requestId !== latestRequest) return undefined;
        throw error;
      }
    },
  };
}
