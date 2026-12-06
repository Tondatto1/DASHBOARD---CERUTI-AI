export type DashboardRole = "OWNER" | "SELLER";
export type DashboardAccessMode = "FULL" | "BILLING_ONLY" | "RECOVERY_ONLY" | "DENIED";
export type DashboardPlan = "monthly" | "semiannual" | "annual";

export interface DashboardPlanCapabilities {
  overview: boolean;
  team: boolean;
  monitoring: boolean;
  automaticScheduling: boolean;
  intelligentCrm: boolean;
}

export interface DashboardOrganizationOption {
  id: string;
  name: string;
  role?: DashboardRole;
}

export interface DashboardOrganization {
  id: string;
  name: string;
  membershipId: string;
  roles: DashboardRole[];
  dashboardAccessMode: DashboardAccessMode;
  accessState?: string;
  operationalAccess?: boolean;
  financialAccess?: boolean;
  recoveryAvailable?: boolean;
  requiresOwner?: boolean;
  plan: DashboardPlan | null;
  capabilities: DashboardPlanCapabilities;
  whatsappStatus?: string;
  whatsappLabel?: string;
}

export interface DashboardSession {
  userId: string;
  user?: { id: string; name: string; email: string };
  currentUserAgentAccessStatus?: string | null;
  managerContact?: null;
  organization: DashboardOrganization;
  availableOrganizations: DashboardOrganizationOption[];
  whatsappStatus?: string;
  whatsappLabel?: string;
}

export type DashboardRecoveryFrequency = "monthly" | "semiannual" | "annual";
export type DashboardRecoveryPaymentMethod = "PIX" | "CREDIT_CARD";

export type DashboardSeatExpansionStatus = "QUOTED" | "CHECKOUT_PENDING" | "PAYMENT_CREATING" | "PAYMENT_PENDING" | "PAYMENT_UNKNOWN" | "PAYMENT_FAILED" | "EXPIRED" | "APPLIED" | "REFUND_PENDING" | "REFUNDED" | "CHARGEBACK" | "CAPACITY_REVIEW_REQUIRED";
export type DashboardSeatExpansionCancellation = {
  result: "canceled" | "already_canceled" | "cancellation_in_progress";
  state: "CANCELED" | "CANCELLATION_IN_PROGRESS";
} | null;
export interface DashboardSeatExpansionCancellationResult {
  id: string;
  status: "EXPIRED";
  paymentStatus: "canceled";
  cancellation: { result: "canceled" | "already_canceled"; state: "CANCELED" };
}
export interface DashboardSeatExpansion {
  id: string;
  organizationId: string;
  contractId: string;
  plan: DashboardPlan;
  currentSeats: number;
  additionalSeats: number;
  seatsAfterPayment: number;
  unitMonthlyPrice: string;
  periodStartsOn: string;
  periodEndsOn: string;
  remainingDays: number;
  periodDays: number;
  additionalAmount: string;
  additionalMonthlyEquivalent: string;
  dueOn: string;
  quoteValidUntil: string;
  contractVersion: number;
  status: DashboardSeatExpansionStatus;
  paymentMethod: DashboardRecoveryPaymentMethod | null;
  paymentStatus: string | null;
  orderId: string | null;
  paymentId: string | null;
  invoiceUrl: string | null;
  pix: { payload: string; encodedImage: string; expiresAt: string } | null;
  appliedAt: string | null;
  capacityReviewRequired: boolean;
  cancellation?: DashboardSeatExpansionCancellation;
}

export interface DashboardRecoveryPlanOption {
  frequency: DashboardRecoveryFrequency;
  contractedSeats: number;
  monthlyAmount: string;
  totalAmount: string;
}

export interface DashboardRecoveryOptions {
  organizationId: string;
  accessMode: "BILLING_ONLY" | "RECOVERY_ONLY";
  recoveryEligible: true;
  currentContract: {
    contractId: string;
    sourceOrderId: string;
    productCode: string;
    frequency: DashboardRecoveryFrequency;
    contractedSeats: number;
    occupiedSeats: number;
  };
  actions: Array<"RENEW_CURRENT" | "CHANGE_PLAN">;
  plans: DashboardRecoveryPlanOption[];
  paymentMethods: DashboardRecoveryPaymentMethod[];
  paymentGuard: { state: "CLEAR" | "REVIEW_REQUIRED" };
}

export interface DashboardRecoveryCheckout {
  paymentMethod?: string;
  paymentFlow?: string;
  invoiceUrl?: string;
  pix?: { qrCodeImage?: string; payload?: string; expirationDate?: string };
  creditCard?: { paymentId?: string; status?: string; hosted?: boolean };
  [key: string]: unknown;
}

export interface DashboardRecoveryAttempt {
  id: string;
  status: string;
  paymentStatus: string;
  projectionStatus: string;
  accessRestored: boolean;
  orderId?: string | null;
  checkout?: DashboardRecoveryCheckout | null;
}

export type DashboardOverviewPeriod = "7d" | "15d" | "30d";
export type DashboardOverviewSelection = DashboardOverviewPeriod | {
  from: string;
  to: string;
};

export interface DashboardAttentionRequiredMember {
  membershipId: string;
  name: string;
  phoneE164: string | null;
  assignmentId: string;
  plansGenerated: 0;
  lastPlanGeneratedAt: string | null;
  reason: "NO_PLAN_GENERATED_IN_LAST_7_DAYS";
}

export interface DashboardAttentionRequired {
  count: number;
  periodDays: 7;
  members: DashboardAttentionRequiredMember[];
}

export interface DashboardOverviewActiveMember {
  membershipId: string;
  name: string;
  phoneE164: string | null;
  plansGenerated: number;
}

export interface DashboardPlanCategoryDetails {
  code: string | null;
  label: string;
  description: string | null;
}

export type DashboardPlanCategory = string | DashboardPlanCategoryDetails;
export type DashboardPlanCategoryMetadata = DashboardPlanCategoryDetails;

export interface DashboardOverview {
  capacity: {
    activeCollaborators: number;
    contractedSeats: number;
    occupiedSeats: number;
    availableSeats: number;
  } | null;
  usage: {
    activeCollaborators: number;
    totalCollaborators: number;
    activityType: "FIELD_PLAN_GENERATED";
    members: DashboardOverviewActiveMember[];
  };
  plans: {
    generatedCount: number;
    previousPeriodCount: number;
    primaryCategory: DashboardPlanCategory | null;
    primaryCategoryMetadata?: DashboardPlanCategoryMetadata;
    byCategory: Array<{
      category: DashboardPlanCategory | null;
      generatedCount: number;
      categoryMetadata?: DashboardPlanCategoryMetadata;
      percentage?: number;
    }>;
  };
  attentionRequired: DashboardAttentionRequired;
}

export type DashboardBillingValueState = "KNOWN" | "UNKNOWN" | "NOT_APPLICABLE";

export interface DashboardBillingFact<T> {
  value: T | null;
  state: DashboardBillingValueState;
}

export type DashboardBillingSeatFact = number | DashboardBillingFact<number>;

export interface DashboardBillingPaymentRecord {
  id: string;
  status: string;
  type: string;
  amount: string;
  paymentMethod: string;
  dueDate: string | null;
  paidAt: string | null;
  paidOn?: string | null;
  invoiceUrl: string | null;
  createdAt?: string | null;
}

export interface DashboardBillingLatestPayment {
  id: string;
  status: string;
  type: string;
  amount: string;
  paymentMethod: string;
  dueOn: string | null;
  paidAt: string | null;
  paidOn: string | null;
  invoiceUrl: string | null;
  createdAt?: string | null;
}

export interface DashboardBillingLedgerItem {
  id: string;
  orderId: string;
  amount: string;
  currency: "BRL";
  dueOn: string | null;
  paymentMethod: string;
  status: string;
  type: string;
  paymentFlow: string;
  paidAt: string | null;
  paidOn: string | null;
  recordedAt: string | null;
  invoiceUrl: string | null;
  receiptUrl: string | null;
  canPay: false;
  paymentUrl: null;
  paymentAvailability: "LINK_VERIFICATION_REQUIRED" | "UNAVAILABLE";
}

export interface DashboardBillingLedgerPage {
  items: DashboardBillingLedgerItem[];
  nextCursor: string | null;
}

export interface DashboardBillingSummary {
  orderId: string | null;
  productCode: string | null;
  contractedSeats: number | null;
  financialStatus: string | null;
  dashboardAccessMode: string | null;
  graceEndsAt: string | null;
  delinquencyEndsAt: string | null;
  paidUntil: string | null;
  recoveryEndsAt: string | null;
  frequency: string | null;
  unitMonthlyAmount: string | null;
  monthlyAmount: string | null;
  nextDueDate: string | null;
  invoiceUrl: string | null;
  occupiedSeats: number | null;
  availableSeats: number | null;
  contract: {
    id: string | null;
    sourceOrderId: string | null;
    productCode: string | null;
    plan: DashboardPlan | null;
    planResolution: "KNOWN" | "UNKNOWN";
    planResolutionReason?: "NO_CURRENT_CONTRACT" | "MISSING_OR_UNSUPPORTED_BILLING_FREQUENCY";
    capabilities: DashboardPlanCapabilities;
    financialStatus: string | null;
    dashboardAccessMode: string | null;
    periodStartsAt: DashboardBillingFact<string>;
    periodStartsOn: DashboardBillingFact<string>;
    periodStartSemantics?: string | null;
    periodEndsAt: DashboardBillingFact<string>;
    periodEndSemantics: "EXCLUSIVE_ACCESS_BOUNDARY" | "UNKNOWN";
    periodEndSource?: "orders.access_ends_at" | "organization_billing_contracts.paid_until" | null;
    renewalMode: "MANUAL" | "LEGACY_RECURRING" | "UNKNOWN";
    renewalStatus: "KNOWN" | "UNKNOWN";
    supportRequired: boolean;
  };
  seats: {
    contracted: DashboardBillingSeatFact;
    occupied: DashboardBillingSeatFact;
    available: DashboardBillingSeatFact;
    capacityStatus: "CONSISTENT" | "OVER_CAPACITY" | "ITEM_QUANTITY_MISMATCH" | "UNKNOWN";
    inconsistencies: string[];
  };
  pricing: {
    currency: string;
    billingBasis: "PER_COLLABORATOR_MONTHLY_EQUIVALENT";
    unitMonthlyAmount: DashboardBillingFact<string>;
    monthlyEquivalentAmount: DashboardBillingFact<string>;
    cycleTotalAmount: DashboardBillingFact<string>;
    contractMonths: DashboardBillingFact<number>;
    catalogVersion: DashboardBillingFact<string>;
  };
  payment: {
    paymentFlow: string | null;
    paymentMethod: string | null;
    billingMode: "PREPAID_SINGLE_PAYMENT" | "LEGACY_RECURRING" | "UNKNOWN";
    paymentStatus: DashboardBillingFact<string>;
    paidAt: DashboardBillingFact<string>;
    paidOn: DashboardBillingFact<string>;
    latestPayment: DashboardBillingLatestPayment | { value: null; state: "UNKNOWN" };
    payments: DashboardBillingFact<DashboardBillingPaymentRecord[]>;
    paymentHistoryTruncated: boolean;
    nextCharge: DashboardBillingFact<{
      amount: string;
      dueOn: string | null;
      status: string;
      invoiceUrl: string | null;
    }>;
  };
}

export interface DashboardTeamCapacity {
  contractedSeats: number | null;
  occupiedSeats: number;
  availableSeats: number | null;
}

export interface AccessSession {
  accessToken: string;
  accessExpiresAt: string;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
    public readonly details?: unknown,
    public readonly retryAfter: string | null = null,
    public readonly requestId: string | null = null,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export type AuthSessionLifecycleHandlers = {
  onAccessTokenRefreshed?: (session: AccessSession) => void;
  onSessionExpired?: () => void;
};

let activeAccessToken: string | null = null;
let accessTokenRotations = new Map<string, string>();
let authSessionGeneration = 0;
let refreshInFlight: { generation: number; promise: Promise<AccessSession> } | null = null;
let authSessionLifecycleHandlers: AuthSessionLifecycleHandlers = {};

export function registerAuthSessionLifecycleHandlers(handlers: AuthSessionLifecycleHandlers) {
  authSessionLifecycleHandlers = handlers;
  return () => {
    if (authSessionLifecycleHandlers === handlers) authSessionLifecycleHandlers = {};
  };
}

export function getCurrentAccessToken() {
  return activeAccessToken;
}

function resetAuthSessionTokens() {
  authSessionGeneration++;
  activeAccessToken = null;
  accessTokenRotations = new Map();
  refreshInFlight = null;
}

function expireAuthSession(generation: number) {
  if (authSessionGeneration !== generation) return;
  resetAuthSessionTokens();
  authSessionLifecycleHandlers.onSessionExpired?.();
}

function resolveLatestAccessToken(token: string) {
  let current = token;
  const seen = new Set<string>();
  while (accessTokenRotations.has(current) && !seen.has(current)) {
    seen.add(current);
    current = accessTokenRotations.get(current)!;
  }
  return current;
}

function rememberAccessToken(session: AccessSession, previousToken?: string | null) {
  if (previousToken && previousToken !== session.accessToken) {
    for (const [oldToken, nextToken] of accessTokenRotations) {
      if (resolveLatestAccessToken(nextToken) === previousToken) accessTokenRotations.set(oldToken, session.accessToken);
    }
    accessTokenRotations.set(previousToken, session.accessToken);
  }
  activeAccessToken = session.accessToken;
}

function isSessionAuthenticationError(error: unknown) {
  const apiError = error as Partial<ApiError> | null;
  return apiError?.status === 401 || apiError?.code === "INVALID_SESSION" || apiError?.code === "SESSION_REVOKED";
}

type ApiEnvelope<T> = {
  ok?: boolean;
  session?: T;
  data?: T;
  requestId?: unknown;
  error?: {
    code?: unknown;
    message?: unknown;
    details?: unknown;
    availableOrganizations?: unknown;
    state?: unknown;
    retryAfterSeconds?: unknown;
    providerStatus?: unknown;
    requestId?: unknown;
  };
};

function accessSession(value: unknown): AccessSession {
  const session = value as Partial<AccessSession> | null;
  if (typeof session?.accessToken !== "string" || !session.accessToken) {
    throw new ApiError("Sessao invalida.", 502, "INVALID_API_RESPONSE");
  }
  return {
    accessToken: session.accessToken,
    accessExpiresAt: typeof session.accessExpiresAt === "string" ? session.accessExpiresAt : "",
  };
}

function dashboardSession(value: unknown): DashboardSession {
  const session = value as Partial<DashboardSession> | null;
  const organization = session?.organization as Partial<DashboardOrganization> | undefined;
  const user = session?.user as Partial<NonNullable<DashboardSession['user']>> | undefined;
  if (
    typeof session?.userId !== "string"
    || typeof organization?.id !== "string"
    || typeof organization.name !== "string"
    || typeof organization.membershipId !== "string"
    || !Array.isArray(organization.roles)
    || typeof organization.dashboardAccessMode !== "string"
  ) {
    throw new ApiError("Sessao do dashboard invalida.", 502, "INVALID_API_RESPONSE");
  }

  const availableOrganizations = Array.isArray(session.availableOrganizations)
    ? session.availableOrganizations.flatMap((item) => {
      const option = item as Partial<DashboardOrganizationOption>;
      return typeof option.id === "string" && typeof option.name === "string"
        ? [{
          id: option.id,
          name: option.name,
          ...(option.role === "OWNER" || option.role === "SELLER" ? { role: option.role } : {}),
        }]
        : [];
    })
    : [];

  const plan = organization.plan === "monthly" || organization.plan === "semiannual" || organization.plan === "annual"
    ? organization.plan
    : null;
  const capabilities = organization.capabilities as Partial<DashboardPlanCapabilities> | undefined;
  const sessionCapabilities: DashboardPlanCapabilities = {
    overview: capabilities?.overview === true,
    team: capabilities?.team === true,
    monitoring: capabilities?.monitoring === true,
    automaticScheduling: capabilities?.automaticScheduling === true,
    intelligentCrm: capabilities?.intelligentCrm === true,
  };

  return {
    userId: session.userId,
    ...(typeof user?.id === 'string' && typeof user.name === 'string' && typeof user.email === 'string'
      ? { user: { id: user.id, name: user.name, email: user.email } }
      : {}),
    currentUserAgentAccessStatus: typeof session.currentUserAgentAccessStatus === "string"
      ? session.currentUserAgentAccessStatus
      : session.currentUserAgentAccessStatus === null ? null : undefined,
    ...(session.managerContact === null ? { managerContact: null } : {}),
    organization: {
      id: organization.id,
      name: organization.name,
      membershipId: organization.membershipId,
      roles: organization.roles.filter((role): role is DashboardRole => role === "OWNER" || role === "SELLER"),
      dashboardAccessMode: organization.dashboardAccessMode as DashboardAccessMode,
      ...(typeof organization.accessState === "string" ? { accessState: organization.accessState } : {}),
      ...(typeof organization.operationalAccess === "boolean" ? { operationalAccess: organization.operationalAccess } : {}),
      ...(typeof organization.financialAccess === "boolean" ? { financialAccess: organization.financialAccess } : {}),
      ...(typeof organization.recoveryAvailable === "boolean" ? { recoveryAvailable: organization.recoveryAvailable } : {}),
      ...(typeof organization.requiresOwner === "boolean" ? { requiresOwner: organization.requiresOwner } : {}),
      plan,
      capabilities: sessionCapabilities,
      whatsappStatus: typeof organization.whatsappStatus === "string" ? organization.whatsappStatus : undefined,
      whatsappLabel: typeof organization.whatsappLabel === "string" ? organization.whatsappLabel : undefined,
    },
    availableOrganizations,
    whatsappStatus: typeof session.whatsappStatus === "string" ? session.whatsappStatus : undefined,
    whatsappLabel: typeof session.whatsappLabel === "string" ? session.whatsappLabel : undefined,
  };
}

function dashboardOverview(value: unknown, expectedScope?: { role: DashboardRole; membershipId: string }): DashboardOverview {
  const overview = value as Partial<DashboardOverview> | null;
  const capacity = overview?.capacity as Partial<NonNullable<DashboardOverview["capacity"]>> | null | undefined;
  const usage = overview?.usage as Partial<DashboardOverview["usage"]> | undefined;
  const plans = overview?.plans as Partial<DashboardOverview["plans"]> | undefined;
  const byCategory = plans?.byCategory;
  const usageMembers = usage?.members;
  const isCategoryMetadata = (item: unknown): item is DashboardPlanCategoryMetadata => !!item
    && typeof item === 'object' && !Array.isArray(item)
    && (((item as Record<string, unknown>).code === null) || typeof (item as Record<string, unknown>).code === 'string')
    && typeof (item as Record<string, unknown>).label === 'string'
    && (((item as Record<string, unknown>).description === null) || typeof (item as Record<string, unknown>).description === 'string');
  const isCategory = (item: unknown): item is DashboardPlanCategory => typeof item === 'string'
    || isCategoryMetadata(item);
  const primaryCategoryMetadata = plans?.primaryCategoryMetadata;
  if (
    (capacity !== null && (
      typeof capacity?.activeCollaborators !== "number"
      || typeof capacity.contractedSeats !== "number"
      || typeof capacity.occupiedSeats !== "number"
      || typeof capacity.availableSeats !== "number"
    ))
    || typeof usage?.activeCollaborators !== "number"
    || !Number.isInteger(usage.activeCollaborators)
    || usage.activeCollaborators < 0
    || typeof usage.totalCollaborators !== "number"
    || !Number.isInteger(usage.totalCollaborators)
    || usage.totalCollaborators < 0
    || usage.totalCollaborators < usage.activeCollaborators
    || usage.activityType !== "FIELD_PLAN_GENERATED"
    || !Array.isArray(usageMembers)
    || usageMembers.some((item) => {
      const member = item as Partial<DashboardOverviewActiveMember> | null;
      return typeof member?.membershipId !== "string"
        || !member.membershipId.trim()
        || typeof member.name !== "string"
        || !member.name.trim()
        || (member.phoneE164 !== null && typeof member.phoneE164 !== "string")
        || typeof member.plansGenerated !== "number"
        || !Number.isInteger(member.plansGenerated)
        || member.plansGenerated < 0;
    })
    || typeof plans?.generatedCount !== "number"
    || typeof plans?.previousPeriodCount !== "number"
    || (plans?.primaryCategory !== null && !isCategory(plans?.primaryCategory))
    || (primaryCategoryMetadata != null && !isCategoryMetadata(primaryCategoryMetadata))
    || !Array.isArray(byCategory)
    || byCategory.some((item) => {
      const category = item as Partial<{ category: DashboardPlanCategory | null; generatedCount: number; categoryMetadata?: DashboardPlanCategoryMetadata | null; percentage?: number }> | null;
      return (category?.category !== null && !isCategory(category?.category))
        || typeof category.generatedCount !== "number"
        || (category.categoryMetadata != null && !isCategoryMetadata(category.categoryMetadata))
        || (category.percentage !== undefined && (typeof category.percentage !== 'number' || !Number.isFinite(category.percentage) || category.percentage < 0 || category.percentage > 100));
    })
    || typeof overview?.attentionRequired?.count !== "number"
    || !Number.isInteger(overview.attentionRequired.count)
    || overview.attentionRequired.count < 0
    || overview.attentionRequired.periodDays !== 7
    || !Array.isArray(overview.attentionRequired.members)
    || overview.attentionRequired.count !== overview.attentionRequired.members.length
    || overview.attentionRequired.members.some((item) => {
      const attention = item as Partial<DashboardAttentionRequiredMember> | null;
      return typeof attention?.membershipId !== "string"
        || !attention.membershipId.trim()
        || typeof attention.name !== "string"
        || !attention.name.trim()
        || (attention.phoneE164 !== null && typeof attention.phoneE164 !== "string")
        || typeof attention.assignmentId !== "string"
        || !attention.assignmentId.trim()
        || attention.plansGenerated !== 0
        || (attention.lastPlanGeneratedAt !== null
          && (typeof attention.lastPlanGeneratedAt !== "string" || !Number.isFinite(Date.parse(attention.lastPlanGeneratedAt))))
        || attention.reason !== "NO_PLAN_GENERATED_IN_LAST_7_DAYS";
    })
  ) {
    throw new ApiError("Visão geral inválida.", 502, "INVALID_API_RESPONSE");
  }

  if ((expectedScope?.role === 'SELLER' && (
    !expectedScope.membershipId.trim()
    || capacity !== null
    || usageMembers.some((member) => member.membershipId !== expectedScope.membershipId)
    || overview.attentionRequired.members.some((member) => member.membershipId !== expectedScope.membershipId)
  )) || (expectedScope?.role === 'OWNER' && capacity === null)) {
    throw new ApiError('A API retornou uma visão geral incompatível com o papel da organização ativa.', 502, 'DASHBOARD_SCOPE_MISMATCH');
  }

  return {
    capacity: capacity === null ? null : {
      activeCollaborators: capacity!.activeCollaborators,
      contractedSeats: capacity!.contractedSeats,
      occupiedSeats: capacity!.occupiedSeats,
      availableSeats: capacity!.availableSeats,
    },
    usage: {
      activeCollaborators: usage.activeCollaborators,
      totalCollaborators: usage.totalCollaborators,
      activityType: usage.activityType,
      members: usageMembers.map((item) => ({
        membershipId: item.membershipId,
        name: item.name,
        phoneE164: item.phoneE164,
        plansGenerated: item.plansGenerated,
      })),
    },
    plans: {
      generatedCount: plans.generatedCount,
      previousPeriodCount: plans.previousPeriodCount,
      primaryCategory: plans.primaryCategory ?? null,
      ...(primaryCategoryMetadata ? { primaryCategoryMetadata: { ...primaryCategoryMetadata } } : {}),
      byCategory: byCategory.map((item) => ({
        category: item.category === null || typeof item.category === 'string' ? item.category : { ...item.category },
        generatedCount: item.generatedCount,
        ...(item.categoryMetadata ? { categoryMetadata: { ...item.categoryMetadata } } : {}),
        ...(item.percentage !== undefined ? { percentage: item.percentage } : {}),
      })),
    },
    attentionRequired: {
      count: overview.attentionRequired.count,
      periodDays: overview.attentionRequired.periodDays,
      members: overview.attentionRequired.members.map((item) => ({
        membershipId: item.membershipId,
        name: item.name,
        phoneE164: item.phoneE164,
        assignmentId: item.assignmentId,
        plansGenerated: item.plansGenerated,
        lastPlanGeneratedAt: item.lastPlanGeneratedAt,
        reason: item.reason,
      })),
    },
  };
}

function dashboardBillingSummary(value: unknown): DashboardBillingSummary {
  const summary = value as Partial<DashboardBillingSummary> | null;
  const isCountOrNull = (item: unknown) => item === null
    || (typeof item === "number" && Number.isSafeInteger(item) && item >= 0);
  if (
    !summary
    || !isCountOrNull(summary.contractedSeats)
    || !isCountOrNull(summary.occupiedSeats)
    || !isCountOrNull(summary.availableSeats)
    || !summary.contract || typeof summary.contract !== "object"
    || !summary.seats || typeof summary.seats !== "object"
    || !summary.pricing || typeof summary.pricing !== "object"
    || !summary.payment || typeof summary.payment !== "object"
  ) {
    throw new ApiError("Resumo de cobrança inválido.", 502, "INVALID_API_RESPONSE");
  }
  return summary as DashboardBillingSummary;
}

function dashboardTeamCapacity(value: unknown): DashboardTeamCapacity {
  const capacity = value as Partial<DashboardTeamCapacity> | null;
  const isCountOrNull = (item: unknown) => item === null
    || (typeof item === 'number' && Number.isSafeInteger(item) && item >= 0);
  if (!capacity
    || !isCountOrNull(capacity.contractedSeats)
    || typeof capacity.occupiedSeats !== 'number'
    || !Number.isSafeInteger(capacity.occupiedSeats)
    || capacity.occupiedSeats < 0
    || !isCountOrNull(capacity.availableSeats)) {
    throw new ApiError('Capacidade da equipe inválida.', 502, 'INVALID_API_RESPONSE');
  }
  return capacity as DashboardTeamCapacity;
}

async function requestOnce<T>(path: string, init: RequestInit = {}, accessToken?: string): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("accept", "application/json");
  if (accessToken) headers.set("authorization", `Bearer ${accessToken}`);

  const response = await fetch(path, {
    ...init,
    headers,
    credentials: "include",
    cache: "no-store",
  });
  const body = await response.json().catch(() => null) as ApiEnvelope<T> | null;
  const error = body?.error;
  if (!response.ok || body?.ok === false) {
    const hasBillingErrorMetadata = typeof error?.state === "string" || typeof error?.retryAfterSeconds === "number" || typeof error?.providerStatus === "string";
    const billingErrorMetadata = hasBillingErrorMetadata ? {
      ...(typeof error?.state === "string" ? { state: error.state } : {}),
      ...(typeof error?.retryAfterSeconds === "number" ? { retryAfterSeconds: error.retryAfterSeconds } : {}),
      ...(typeof error?.providerStatus === "string" ? { providerStatus: error.providerStatus } : {}),
    } : {};
    const errorDetails = error?.details && typeof error.details === "object"
      ? { ...(error.details as Record<string, unknown>), ...billingErrorMetadata }
      : hasBillingErrorMetadata
        ? billingErrorMetadata
        : error?.details ?? (error?.code === "RECOVERY_CAPACITY_EXCEEDED"
      ? {
        ...(typeof (error as Record<string, unknown>).occupiedSeats === "number" ? { occupiedSeats: (error as Record<string, unknown>).occupiedSeats } : {}),
        ...(typeof (error as Record<string, unknown>).requestedSeats === "number" ? { requestedSeats: (error as Record<string, unknown>).requestedSeats } : {}),
      }
      : error?.code === "RECOVERY_ATTEMPT_IN_PROGRESS" && typeof (error as Record<string, unknown>).attemptId === "string"
        ? { attemptId: (error as Record<string, unknown>).attemptId }
        : undefined);
    const detailRequestId = error?.details && typeof error.details === "object"
      ? (error.details as { requestId?: unknown }).requestId
      : undefined;
    const requestId = [error?.requestId, detailRequestId, body?.requestId, response.headers.get("x-request-id")]
      .find((candidate): candidate is string => typeof candidate === "string" && candidate.trim().length > 0) ?? null;
    throw new ApiError(
      typeof error?.message === "string" ? error.message : "Não foi possível concluir a operação.",
      response.status,
      typeof error?.code === "string" ? error.code : "API_REQUEST_FAILED",
      errorDetails ?? (Array.isArray(error?.availableOrganizations)
        ? { availableOrganizations: error.availableOrganizations }
        : undefined),
      response.headers.get("retry-after"),
      requestId,
    );
  }
  if (!body || (body.ok !== true && body.data === undefined && body.session === undefined)) {
    throw new ApiError("Resposta inválida da API.", 502, "INVALID_API_RESPONSE");
  }
  return (body.data ?? body.session) as T;
}

async function renewAccessToken(rejectedToken: string) {
  const latest = resolveLatestAccessToken(rejectedToken);
  if (latest !== rejectedToken) return latest;

  if (!activeAccessToken) activeAccessToken = rejectedToken;
  const generation = authSessionGeneration;
  if (!refreshInFlight || refreshInFlight.generation !== generation) {
    const previousToken = activeAccessToken;
    const promise = requestOnce<unknown>("/identity/refresh", { method: "POST" })
      .then(accessSession)
      .then((session) => {
        if (generation !== authSessionGeneration) throw new ApiError("A sessão mudou durante a renovação.", 401, "SESSION_CONTEXT_CHANGED");
        rememberAccessToken(session, previousToken);
        authSessionLifecycleHandlers.onAccessTokenRefreshed?.(session);
        return session;
      });
    refreshInFlight = { generation, promise };
    void promise.finally(() => {
      if (refreshInFlight?.promise === promise) refreshInFlight = null;
    }).catch(() => undefined);
  }
  const pendingRefresh = refreshInFlight;
  if (!pendingRefresh) throw new ApiError("Não foi possível renovar a sessão.", 401, "INVALID_SESSION");
  return (await pendingRefresh.promise).accessToken;
}

export async function request<T>(path: string, init: RequestInit = {}, accessToken?: string): Promise<T> {
  const requestGeneration = authSessionGeneration;
  const identityRoute = path.startsWith("/identity/");
  let attemptedToken = accessToken ? resolveLatestAccessToken(accessToken) : undefined;
  if (attemptedToken && !activeAccessToken) activeAccessToken = attemptedToken;

  try {
    return await requestOnce<T>(path, init, attemptedToken);
  } catch (initialError) {
    const belongsToActiveSession = attemptedToken === activeAccessToken || Boolean(accessToken && accessTokenRotations.has(accessToken));
    if (authSessionGeneration !== requestGeneration || identityRoute || !attemptedToken || !belongsToActiveSession || !isSessionAuthenticationError(initialError)) throw initialError;

    let renewedToken: string;
    try {
      renewedToken = await renewAccessToken(attemptedToken);
    } catch (refreshError) {
      expireAuthSession(requestGeneration);
      throw refreshError;
    }

    try {
      return await requestOnce<T>(path, init, renewedToken);
    } catch (retryError) {
      if (isSessionAuthenticationError(retryError)) {
        expireAuthSession(requestGeneration);
      }
      throw retryError;
    }
  }
}

export async function login(email: string, password: string) {
  resetAuthSessionTokens();
  const session = accessSession(await requestOnce<unknown>("/identity/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  }));
  rememberAccessToken(session);
  return session;
}

export async function refresh() {
  const previousToken = activeAccessToken;
  const session = accessSession(await requestOnce<unknown>("/identity/refresh", { method: "POST" }));
  rememberAccessToken(session, previousToken);
  return session;
}

export async function getDashboardSession(accessToken: string, organizationId?: string) {
  const headers = organizationId ? { "x-organization-id": organizationId } : undefined;
  return dashboardSession(await request<unknown>("/dashboard/session", { headers }, accessToken));
}

export async function getDashboardOverview(
  accessToken: string,
  organizationId: string,
  selection: DashboardOverviewSelection,
  expectedScope?: { role: DashboardRole; membershipId: string },
) {
  if (!organizationId.trim()) {
    throw new ApiError("Organização não selecionada.", 409, "ORGANIZATION_SELECTION_REQUIRED");
  }
  const params = new URLSearchParams();
  if (typeof selection === "string") {
    if (selection !== "7d" && selection !== "15d" && selection !== "30d") {
      throw new ApiError("Período inválido.", 400, "INVALID_PERIOD");
    }
    params.set("period", selection);
  } else {
    params.set("period", "custom");
    params.set("from", selection.from);
    params.set("to", selection.to);
  }
  const headers = { "x-organization-id": organizationId };
  return dashboardOverview(await request<unknown>(`/dashboard/overview?${params.toString()}`, { headers }, accessToken), expectedScope);
}

export async function getDashboardBillingSummary(accessToken: string, organizationId: string) {
  if (!organizationId.trim()) {
    throw new ApiError("Organização não selecionada.", 409, "ORGANIZATION_SELECTION_REQUIRED");
  }
  return dashboardBillingSummary(await request<unknown>("/dashboard/billing/summary", {
    headers: { "x-organization-id": organizationId },
  }, accessToken));
}

function dashboardBillingLedgerPage(value: unknown): DashboardBillingLedgerPage {
  const page = value as Partial<DashboardBillingLedgerPage> | null;
  const validItem = (item: unknown): item is DashboardBillingLedgerItem => {
    if (!item || typeof item !== "object") return false;
    const payment = item as Partial<DashboardBillingLedgerItem>;
    return typeof payment.id === "string"
      && typeof payment.orderId === "string"
      && typeof payment.amount === "string"
      && payment.currency === "BRL"
      && (payment.dueOn === null || typeof payment.dueOn === "string")
      && typeof payment.paymentMethod === "string"
      && typeof payment.status === "string"
      && typeof payment.type === "string"
      && typeof payment.paymentFlow === "string"
      && (payment.paidAt === null || typeof payment.paidAt === "string")
      && (payment.paidOn === null || typeof payment.paidOn === "string")
      && (payment.recordedAt === null || typeof payment.recordedAt === "string")
      && (payment.invoiceUrl === null || typeof payment.invoiceUrl === "string")
      && (payment.receiptUrl === null || typeof payment.receiptUrl === "string")
      && payment.canPay === false
      && payment.paymentUrl === null
      && (payment.paymentAvailability === "LINK_VERIFICATION_REQUIRED" || payment.paymentAvailability === "UNAVAILABLE");
  };
  if (!page || !Array.isArray(page.items) || !page.items.every(validItem)
    || (page.nextCursor !== null && typeof page.nextCursor !== "string")) {
    throw new ApiError("Histórico financeiro inválido.", 502, "INVALID_API_RESPONSE");
  }
  return page as DashboardBillingLedgerPage;
}

async function getDashboardBillingLedger(kind: "charges" | "payments", accessToken: string, organizationId: string, input: { limit?: number; cursor?: string } = {}) {
  if (!organizationId.trim()) throw new ApiError("Organização não selecionada.", 409, "ORGANIZATION_SELECTION_REQUIRED");
  const params = new URLSearchParams();
  if (input.limit !== undefined) params.set("limit", String(input.limit));
  if (input.cursor) params.set("cursor", input.cursor);
  const query = params.size ? `?${params.toString()}` : "";
  const page = await request<unknown>(`/dashboard/billing/${kind}${query}`, {
    headers: { "x-organization-id": organizationId },
  }, accessToken);
  return dashboardBillingLedgerPage(page);
}

export function getDashboardBillingCharges(accessToken: string, organizationId: string, input: { limit?: number; cursor?: string } = {}) {
  return getDashboardBillingLedger("charges", accessToken, organizationId, input);
}

export function getDashboardBillingPayments(accessToken: string, organizationId: string, input: { limit?: number; cursor?: string } = {}) {
  return getDashboardBillingLedger("payments", accessToken, organizationId, input);
}

const seatExpansionStatuses = new Set<DashboardSeatExpansionStatus>([
  "QUOTED", "CHECKOUT_PENDING", "PAYMENT_CREATING", "PAYMENT_PENDING", "PAYMENT_UNKNOWN", "PAYMENT_FAILED",
  "EXPIRED", "APPLIED", "REFUND_PENDING", "REFUNDED", "CHARGEBACK", "CAPACITY_REVIEW_REQUIRED",
]);
const seatPlanValid = (value: unknown): value is DashboardPlan => value === "monthly" || value === "semiannual" || value === "annual";
const dateOnlyValid = (value: unknown) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(value)
  && Number.isFinite(new Date(`${value}T00:00:00.000Z`).getTime())
  && new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value;
const timestampValid = (value: unknown) => typeof value === "string" && Number.isFinite(Date.parse(value));

export function dashboardSeatExpansion(value: unknown): DashboardSeatExpansion {
  const item = value as Partial<DashboardSeatExpansion> | null;
  const safeCount = (input: unknown, minimum = 0) => Number.isSafeInteger(input) && Number(input) >= minimum;
  const money = (input: unknown) => typeof input === "string" && /^\d+(?:\.\d{1,4})?$/u.test(input);
  const pixValid = item?.pix === null || (!!item?.pix && typeof item.pix.payload === "string"
    && typeof item.pix.encodedImage === "string" && timestampValid(item.pix.expiresAt));
  const paymentMethodValid = item?.paymentMethod === null || item?.paymentMethod === "PIX" || item?.paymentMethod === "CREDIT_CARD";
  const nullableString = (input: unknown) => input === null || typeof input === "string";
  const cancellationValid = item?.cancellation === undefined || item.cancellation === null
    || (!!item.cancellation && typeof item.cancellation === "object"
      && ["canceled", "already_canceled", "cancellation_in_progress"].includes((item.cancellation as { result?: unknown }).result as string)
      && ["CANCELED", "CANCELLATION_IN_PROGRESS"].includes((item.cancellation as { state?: unknown }).state as string));
  if (!item || typeof item.id !== "string" || typeof item.organizationId !== "string" || typeof item.contractId !== "string"
    || !seatPlanValid(item.plan) || !safeCount(item.currentSeats, 1) || !safeCount(item.additionalSeats, 1)
    || !safeCount(item.seatsAfterPayment, 1) || item.seatsAfterPayment !== item.currentSeats + item.additionalSeats
    || !money(item.unitMonthlyPrice) || !dateOnlyValid(item.periodStartsOn) || !dateOnlyValid(item.periodEndsOn)
    || !safeCount(item.remainingDays, 1) || !safeCount(item.periodDays, 1) || item.remainingDays > item.periodDays
    || !money(item.additionalAmount) || !money(item.additionalMonthlyEquivalent) || !dateOnlyValid(item.dueOn)
    || !timestampValid(item.quoteValidUntil) || !safeCount(item.contractVersion, 1)
    || !seatExpansionStatuses.has(item.status as DashboardSeatExpansionStatus) || !paymentMethodValid
    || !nullableString(item.paymentStatus) || !nullableString(item.orderId) || !nullableString(item.paymentId)
    || !nullableString(item.invoiceUrl) || !pixValid || !nullableString(item.appliedAt) || !cancellationValid
    || typeof item.capacityReviewRequired !== "boolean") {
    throw new ApiError("Estado de expansão de licenças inválido.", 502, "INVALID_API_RESPONSE");
  }
  return item as DashboardSeatExpansion;
}

export interface DashboardSeatExpansionCardBody {
  holderName: string; number: string; expiryMonth: string; expiryYear: string; ccv: string;
}
export interface DashboardSeatExpansionHolderBody {
  name: string; email: string; cpfCnpj: string; postalCode: string; addressNumber: string;
  addressComplement?: string; phone: string; mobilePhone?: string;
}

function seatExpansionOrganizationHeaders(organizationId: string) {
  return recoveryOrganizationHeaders(organizationId);
}

export async function quoteDashboardSeatExpansion(accessToken: string, organizationId: string, additionalSeats: number) {
  if (!Number.isSafeInteger(additionalSeats) || additionalSeats < 1 || additionalSeats > 500) {
    throw new ApiError("A quantidade deve ser um número inteiro válido.", 400, "INVALID_ADDITIONAL_SEAT_COUNT");
  }
  const result = await request<unknown>("/dashboard/billing/seats/quote", {
    method: "POST", headers: { ...seatExpansionOrganizationHeaders(organizationId), "content-type": "application/json" },
    body: JSON.stringify({ additionalSeats }),
  }, accessToken);
  return dashboardSeatExpansion(result);
}

export async function checkoutDashboardSeatExpansion(
  accessToken: string,
  organizationId: string,
  input: { quoteId: string; paymentMethod: DashboardRecoveryPaymentMethod; idempotencyKey: string; creditCard?: DashboardSeatExpansionCardBody; creditCardHolderInfo?: DashboardSeatExpansionHolderBody },
) {
  const key = input.idempotencyKey.trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{7,199}$/u.test(key)) throw new ApiError("Uma chave de idempotência válida é obrigatória.", 400, "IDEMPOTENCY_KEY_REQUIRED");
  const result = await request<unknown>("/dashboard/billing/seats/checkout", {
    method: "POST",
    headers: { ...seatExpansionOrganizationHeaders(organizationId), "Idempotency-Key": key, "content-type": "application/json" },
    body: JSON.stringify({ quoteId: input.quoteId, paymentMethod: input.paymentMethod,
      ...(input.creditCard ? { creditCard: input.creditCard } : {}),
      ...(input.creditCardHolderInfo ? { creditCardHolderInfo: input.creditCardHolderInfo } : {}) }),
  }, accessToken);
  return dashboardSeatExpansion(result);
}

export async function getDashboardSeatExpansion(accessToken: string, organizationId: string, expansionId: string, signal?: AbortSignal) {
  if (!expansionId.trim()) throw new ApiError("Identificador da expansão inválido.", 400, "INVALID_EXPANSION_ID");
  const result = await request<unknown>(`/dashboard/billing/seats/expansions/${encodeURIComponent(expansionId)}`, {
    headers: seatExpansionOrganizationHeaders(organizationId), ...(signal ? { signal } : {}),
  }, accessToken);
  return dashboardSeatExpansion(result);
}

export async function cancelDashboardSeatExpansion(accessToken: string, organizationId: string, expansionId: string, signal?: AbortSignal): Promise<DashboardSeatExpansionCancellationResult> {
  if (!expansionId.trim()) throw new ApiError("Identificador da expansão inválido.", 400, "INVALID_EXPANSION_ID");
  const result = await request<unknown>(`/dashboard/billing/seats/expansions/${encodeURIComponent(expansionId)}/cancel`, {
    method: "POST",
    headers: { ...seatExpansionOrganizationHeaders(organizationId), "content-type": "application/json" },
    body: JSON.stringify({}),
    ...(signal ? { signal } : {}),
  }, accessToken);
  const item = result as Partial<DashboardSeatExpansionCancellationResult> | null;
  const cancellation = item?.cancellation;
  if (!item || item.id !== expansionId || item.status !== "EXPIRED" || item.paymentStatus !== "canceled"
    || !cancellation || !["canceled", "already_canceled"].includes(cancellation.result)
    || cancellation.state !== "CANCELED") {
    throw new ApiError("Resposta de cancelamento da cobrança inválida.", 502, "INVALID_API_RESPONSE");
  }
  return item as DashboardSeatExpansionCancellationResult;
}

function recoveryOrganizationHeaders(organizationId: string) {
  if (!organizationId.trim()) throw new ApiError("Organização não selecionada.", 409, "ORGANIZATION_SELECTION_REQUIRED");
  return { "x-organization-id": organizationId };
}

function recoveryOptions(value: unknown): DashboardRecoveryOptions {
  const options = value as Partial<DashboardRecoveryOptions> | null;
  const frequencyValid = (frequency: unknown) => frequency === "monthly" || frequency === "semiannual" || frequency === "annual";
  const contract = options?.currentContract;
  const validContract = !!contract && typeof contract.contractId === "string" && typeof contract.sourceOrderId === "string"
    && typeof contract.productCode === "string" && frequencyValid(contract.frequency)
    && Number.isSafeInteger(contract.contractedSeats) && contract.contractedSeats > 0
    && Number.isSafeInteger(contract.occupiedSeats) && contract.occupiedSeats >= 0;
  const validPlans = Array.isArray(options?.plans) && options.plans.every((plan) => !!plan
    && frequencyValid(plan.frequency) && Number.isSafeInteger(plan.contractedSeats) && plan.contractedSeats > 0
    && typeof plan.monthlyAmount === "string" && typeof plan.totalAmount === "string");
  if (!options || typeof options.organizationId !== "string" || options.recoveryEligible !== true
    || (options.accessMode !== "BILLING_ONLY" && options.accessMode !== "RECOVERY_ONLY")
    || !validContract || !validPlans
    || !Array.isArray(options.actions) || options.actions.some((action) => action !== "RENEW_CURRENT" && action !== "CHANGE_PLAN")
    || !Array.isArray(options.paymentMethods) || options.paymentMethods.some((method) => method !== "PIX" && method !== "CREDIT_CARD")
    || (options.paymentGuard?.state !== "CLEAR" && options.paymentGuard?.state !== "REVIEW_REQUIRED")) {
    throw new ApiError("Opções de recuperação inválidas.", 502, "INVALID_API_RESPONSE");
  }
  return options as DashboardRecoveryOptions;
}

function recoveryAttempt(value: unknown): DashboardRecoveryAttempt {
  const attempt = value as Partial<DashboardRecoveryAttempt> | null;
  if (!attempt || typeof attempt.id !== "string" || typeof attempt.status !== "string"
    || typeof attempt.paymentStatus !== "string" || typeof attempt.projectionStatus !== "string"
    || typeof attempt.accessRestored !== "boolean") {
    throw new ApiError("Estado da recuperação inválido.", 502, "INVALID_API_RESPONSE");
  }
  return attempt as DashboardRecoveryAttempt;
}

export async function getDashboardRecoveryOptions(accessToken: string, organizationId: string) {
  return recoveryOptions(await request<unknown>("/dashboard/billing/recovery/options", {
    headers: recoveryOrganizationHeaders(organizationId),
  }, accessToken));
}

export type DashboardRecoveryRequestBody = {
  paymentMethod: DashboardRecoveryPaymentMethod;
  frequency?: DashboardRecoveryFrequency;
  contractedSeats?: number;
  creditCard?: { holderName: string; number: string; expiryMonth: string; expiryYear: string; ccv: string };
  creditCardHolderInfo?: {
    name: string; email: string; cpfCnpj: string; postalCode: string; addressNumber: string;
    addressComplement?: string; phone: string; mobilePhone?: string;
  };
};

async function startDashboardRecovery(
  endpoint: "/renew" | "/change-plan",
  accessToken: string,
  organizationId: string,
  idempotencyKey: string,
  body: DashboardRecoveryRequestBody,
) {
  const key = idempotencyKey.trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{7,199}$/u.test(key)) {
    throw new ApiError("Uma chave de idempotência válida é obrigatória.", 400, "IDEMPOTENCY_KEY_REQUIRED");
  }
  return recoveryAttempt(await request<unknown>(`/dashboard/billing/recovery${endpoint}`, {
    method: "POST",
    headers: { ...recoveryOrganizationHeaders(organizationId), "Idempotency-Key": key, "content-type": "application/json" },
    body: JSON.stringify(body),
  }, accessToken));
}

export function renewDashboardRecovery(accessToken: string, organizationId: string, idempotencyKey: string, body: DashboardRecoveryRequestBody) {
  return startDashboardRecovery("/renew", accessToken, organizationId, idempotencyKey, body);
}

export function changeDashboardRecoveryPlan(accessToken: string, organizationId: string, idempotencyKey: string, body: DashboardRecoveryRequestBody & { frequency: DashboardRecoveryFrequency; contractedSeats: number }) {
  return startDashboardRecovery("/change-plan", accessToken, organizationId, idempotencyKey, body);
}

export async function getDashboardRecoveryAttempt(accessToken: string, organizationId: string, attemptId: string) {
  return recoveryAttempt(await request<unknown>(`/dashboard/billing/recovery/attempts/${encodeURIComponent(attemptId)}`, {
    headers: recoveryOrganizationHeaders(organizationId),
  }, accessToken));
}

export async function getDashboardTeamCapacity(accessToken: string, organizationId: string): Promise<DashboardTeamCapacity> {
  if (!organizationId.trim()) {
    throw new ApiError('Organização não selecionada.', 409, 'ORGANIZATION_SELECTION_REQUIRED');
  }
  return dashboardTeamCapacity(await request<unknown>('/dashboard/team/capacity', {
    headers: { 'x-organization-id': organizationId },
  }, accessToken));
}

function mutationKey(value?: string) {
  return value?.trim() || crypto.randomUUID();
}

function isValidIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export async function getTeamMembers(
  accessToken: string,
  organizationId: string,
  input: { q?: string; limit?: number; cursor?: string; signal?: AbortSignal } = {},
): Promise<TeamMembersPage> {
  if (!organizationId.trim()) throw new ApiError("Organização não selecionada.", 409, "ORGANIZATION_SELECTION_REQUIRED");
  const params = new URLSearchParams();
  if (input.q?.trim()) params.set("q", input.q.trim());
  if (input.limit !== undefined) params.set("limit", String(input.limit));
  if (input.cursor) params.set("cursor", input.cursor);
  const suffix = params.toString();
  return parseTeamMembersPage(await request<unknown>(`/dashboard/team/members${suffix ? `?${suffix}` : ""}`, {
    headers: { "x-organization-id": organizationId },
    signal: input.signal,
  }, accessToken));
}

export async function getDashboardMonitoring(
  accessToken: string,
  organizationId: string,
  membershipId: string,
  period: DashboardMonitoringPeriod,
) {
  if (!organizationId.trim()) {
    throw new ApiError("Organização não selecionada.", 409, "ORGANIZATION_SELECTION_REQUIRED");
  }
  if (!membershipId.trim()) {
    throw new ApiError("Vendedor inválido.", 400, "INVALID_MEMBERSHIP_ID");
  }
  const params = typeof period === 'string'
    ? new URLSearchParams({ period })
    : new URLSearchParams({ period: 'custom', from: period.from, to: period.to });
  if (typeof period === 'string' && period !== "7d" && period !== "15d" && period !== "30d") {
    throw new ApiError("Período inválido.", 400, "INVALID_PERIOD");
  }
  if (typeof period !== 'string' && (!isValidIsoDate(period.from) || !isValidIsoDate(period.to) || period.from > period.to)) {
    throw new ApiError("Período personalizado inválido.", 400, "INVALID_PERIOD");
  }
  return parseDashboardMonitoring(await request<unknown>(
    `/dashboard/team/members/${encodeURIComponent(membershipId)}/monitoring?${params.toString()}`,
    { headers: { "x-organization-id": organizationId } },
    accessToken,
  ), membershipId);
}

export async function listConversationMessages(
  accessToken: string,
  organizationId: string,
  membershipId: string,
  options: { limit?: number; cursor?: string } = {},
) {
  if (!organizationId.trim()) {
    throw new ApiError("Organização não selecionada.", 409, "ORGANIZATION_SELECTION_REQUIRED");
  }
  if (!membershipId.trim()) {
    throw new ApiError("Colaborador inválido.", 400, "INVALID_MEMBERSHIP_ID");
  }
  const limit = options.limit ?? 50;
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new ApiError("Limite de mensagens inválido.", 400, "INVALID_PAGE_SIZE");
  }
  if (options.cursor !== undefined && !options.cursor.trim()) {
    throw new ApiError("Cursor inválido.", 400, "INVALID_CURSOR");
  }
  const params = new URLSearchParams({ limit: String(limit) });
  if (options.cursor) params.set("cursor", options.cursor);
  return parseConversationMessagesPage(await request<unknown>(
    `/dashboard/team/members/${encodeURIComponent(membershipId)}/conversation-messages?${params.toString()}`,
    { headers: { "x-organization-id": organizationId } },
    accessToken,
  ));
}

export async function addTeamMember(
  accessToken: string,
  organizationId: string,
  input: { name: string; phone: string; email?: string | null },
  idempotencyKey?: string,
) {
  return request<unknown>("/dashboard/team/members", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-organization-id": organizationId,
      "idempotency-key": mutationKey(idempotencyKey),
    },
    body: JSON.stringify({
      name: input.name.trim(),
      phone: input.phone.trim(),
      email: input.email?.trim() || null,
    }),
  }, accessToken);
}

export async function changeTeamEmail(
  accessToken: string,
  organizationId: string,
  membershipId: string,
  email: string,
  idempotencyKey?: string,
) {
  return request<unknown>(`/dashboard/team/members/${encodeURIComponent(membershipId)}/email`, {
    method: "PATCH",
    headers: {
      "content-type": "application/json",
      "x-organization-id": organizationId,
      "idempotency-key": mutationKey(idempotencyKey),
    },
    body: JSON.stringify({ email: email.trim() }),
  }, accessToken);
}

export async function changeMyTeamEmail(
  accessToken: string,
  organizationId: string,
  email: string,
  idempotencyKey?: string,
) {
  if (!organizationId.trim()) throw new ApiError("Organização não selecionada.", 409, "ORGANIZATION_SELECTION_REQUIRED");
  return request<unknown>("/dashboard/team/me/email", {
    method: "PATCH",
    headers: {
      "content-type": "application/json",
      "x-organization-id": organizationId,
      "idempotency-key": mutationKey(idempotencyKey),
    },
    body: JSON.stringify({ email: email.trim() }),
  }, accessToken);
}

export async function confirmMyTeamEmail(
  accessToken: string,
  organizationId: string,
  token: string,
  idempotencyKey?: string,
) {
  if (!organizationId.trim()) throw new ApiError("Organização não selecionada.", 409, "ORGANIZATION_SELECTION_REQUIRED");
  return request<unknown>("/dashboard/team/me/email/confirm", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-organization-id": organizationId,
      "idempotency-key": mutationKey(idempotencyKey),
    },
    body: JSON.stringify({ token }),
  }, accessToken);
}

export async function changeMyTeamPhone(
  accessToken: string,
  organizationId: string,
  phone: string,
  idempotencyKey?: string,
) {
  if (!organizationId.trim()) throw new ApiError("Organização não selecionada.", 409, "ORGANIZATION_SELECTION_REQUIRED");
  return request<unknown>("/dashboard/team/me/phone", {
    method: "PATCH",
    headers: {
      "content-type": "application/json",
      "x-organization-id": organizationId,
      "idempotency-key": mutationKey(idempotencyKey),
    },
    body: JSON.stringify({ phone: phone.trim() }),
  }, accessToken);
}

export async function changeTeamPhone(
  accessToken: string,
  organizationId: string,
  membershipId: string,
  phone: string,
  idempotencyKey?: string,
) {
  return request<unknown>(`/dashboard/team/members/${encodeURIComponent(membershipId)}`, {
    method: "PATCH",
    headers: {
      "content-type": "application/json",
      "x-organization-id": organizationId,
      "idempotency-key": mutationKey(idempotencyKey),
    },
    body: JSON.stringify({ phone: phone.trim() }),
  }, accessToken);
}

export async function removeTeamMember(
  accessToken: string,
  organizationId: string,
  membershipId: string,
  idempotencyKey?: string,
) {
  return request<unknown>(`/dashboard/team/members/${encodeURIComponent(membershipId)}`, {
    method: "DELETE",
    headers: {
      "x-organization-id": organizationId,
      "idempotency-key": mutationKey(idempotencyKey),
    },
  }, accessToken);
}

export async function logout(accessToken: string) {
  try {
    await request<unknown>("/identity/logout", { method: "POST" }, accessToken);
  } finally {
    resetAuthSessionTokens();
  }
}
import { parseTeamMembersPage, type TeamMember, type TeamMembersPage } from "../dashboard/team";
import { parseDashboardMonitoring, type DashboardMonitoringPeriod } from "../dashboard/monitoring";
import { parseConversationMessagesPage } from "../dashboard/conversation-messages";
