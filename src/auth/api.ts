export type DashboardRole = "OWNER" | "SELLER";
export type DashboardAccessMode = "FULL" | "BILLING_ONLY" | "RECOVERY_ONLY" | "DENIED";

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
  whatsappStatus?: string;
  whatsappLabel?: string;
}

export interface DashboardSession {
  userId: string;
  currentUserAgentAccessStatus?: string;
  organization: DashboardOrganization;
  availableOrganizations: DashboardOrganizationOption[];
  whatsappStatus?: string;
  whatsappLabel?: string;
}

export type DashboardOverviewPeriod = "7d" | "15d" | "30d";
export type DashboardOverviewSelection = DashboardOverviewPeriod | {
  from: string;
  to: string;
};

export interface DashboardAttentionRequired {
  membershipId: string;
  lastUsedAt: string | null;
}

export interface DashboardOverview {
  capacity: {
    activeCollaborators: number;
    contractedSeats: number;
    occupiedSeats: number;
    availableSeats: number;
  };
  usage: {
    activeCollaborators: number;
  };
  plans: {
    generatedCount: number;
    previousPeriodCount: number;
    primaryCategory: string | null;
    byCategory: Array<{
      category: string;
      generatedCount: number;
    }>;
  };
  attentionRequired: DashboardAttentionRequired[];
}

export interface DashboardBillingSummary {
  contractedSeats: number;
  occupiedSeats: number;
  availableSeats: number;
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
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type ApiEnvelope<T> = {
  ok?: boolean;
  session?: T;
  data?: T;
  error?: {
    code?: unknown;
    message?: unknown;
    details?: unknown;
    availableOrganizations?: unknown;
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

  return {
    userId: session.userId,
    currentUserAgentAccessStatus: typeof session.currentUserAgentAccessStatus === "string"
      ? session.currentUserAgentAccessStatus
      : undefined,
    organization: {
      id: organization.id,
      name: organization.name,
      membershipId: organization.membershipId,
      roles: organization.roles.filter((role): role is DashboardRole => role === "OWNER" || role === "SELLER"),
      dashboardAccessMode: organization.dashboardAccessMode as DashboardAccessMode,
      whatsappStatus: typeof organization.whatsappStatus === "string" ? organization.whatsappStatus : undefined,
      whatsappLabel: typeof organization.whatsappLabel === "string" ? organization.whatsappLabel : undefined,
    },
    availableOrganizations,
    whatsappStatus: typeof session.whatsappStatus === "string" ? session.whatsappStatus : undefined,
    whatsappLabel: typeof session.whatsappLabel === "string" ? session.whatsappLabel : undefined,
  };
}

function dashboardOverview(value: unknown): DashboardOverview {
  const overview = value as Partial<DashboardOverview> | null;
  const capacity = overview?.capacity as Partial<DashboardOverview["capacity"]> | undefined;
  const usage = overview?.usage as Partial<DashboardOverview["usage"]> | undefined;
  const plans = overview?.plans as Partial<DashboardOverview["plans"]> | undefined;
  const byCategory = plans?.byCategory;
  if (
    typeof capacity?.activeCollaborators !== "number"
    || typeof capacity.contractedSeats !== "number"
    || typeof capacity.occupiedSeats !== "number"
    || typeof capacity.availableSeats !== "number"
    || typeof usage?.activeCollaborators !== "number"
    || typeof plans?.generatedCount !== "number"
    || typeof plans?.previousPeriodCount !== "number"
    || (plans?.primaryCategory !== null && typeof plans?.primaryCategory !== "string")
    || !Array.isArray(byCategory)
    || byCategory.some((item) => {
      const category = item as Partial<{ category: string; generatedCount: number }> | null;
      return typeof category?.category !== "string" || typeof category.generatedCount !== "number";
    })
    || !Array.isArray(overview?.attentionRequired)
    || overview.attentionRequired.some((item) => {
      const attention = item as Partial<DashboardAttentionRequired> | null;
      return typeof attention?.membershipId !== "string"
        || (attention.lastUsedAt !== null && typeof attention.lastUsedAt !== "string");
    })
  ) {
    throw new ApiError("Visão geral inválida.", 502, "INVALID_API_RESPONSE");
  }

  return {
    capacity: {
      activeCollaborators: capacity.activeCollaborators,
      contractedSeats: capacity.contractedSeats,
      occupiedSeats: capacity.occupiedSeats,
      availableSeats: capacity.availableSeats,
    },
    usage: { activeCollaborators: usage.activeCollaborators },
    plans: {
      generatedCount: plans.generatedCount,
      previousPeriodCount: plans.previousPeriodCount,
      primaryCategory: plans.primaryCategory ?? null,
      byCategory: byCategory.map((item) => ({
        category: item.category,
        generatedCount: item.generatedCount,
      })),
    },
    attentionRequired: overview.attentionRequired.map((item) => ({
      membershipId: item.membershipId,
      lastUsedAt: item.lastUsedAt,
    })),
  };
}

function dashboardBillingSummary(value: unknown): DashboardBillingSummary {
  const summary = value as Partial<DashboardBillingSummary> | null;
  if (
    typeof summary?.contractedSeats !== "number"
    || typeof summary.occupiedSeats !== "number"
    || typeof summary.availableSeats !== "number"
  ) {
    throw new ApiError("Resumo de capacidade inválido.", 502, "INVALID_API_RESPONSE");
  }
  return {
    contractedSeats: summary.contractedSeats,
    occupiedSeats: summary.occupiedSeats,
    availableSeats: summary.availableSeats,
  };
}

async function request<T>(path: string, init: RequestInit = {}, accessToken?: string): Promise<T> {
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
    throw new ApiError(
      typeof error?.message === "string" ? error.message : "Não foi possível concluir a operação.",
      response.status,
      typeof error?.code === "string" ? error.code : "API_REQUEST_FAILED",
      error?.details ?? (Array.isArray(error?.availableOrganizations)
        ? { availableOrganizations: error.availableOrganizations }
        : undefined),
    );
  }
  if (!body || (body.ok !== true && body.data === undefined && body.session === undefined)) {
    throw new ApiError("Resposta inválida da API.", 502, "INVALID_API_RESPONSE");
  }
  return (body.data ?? body.session) as T;
}

export async function login(email: string, password: string) {
  return accessSession(await request<unknown>("/identity/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  }));
}

export async function refresh() {
  return accessSession(await request<unknown>("/identity/refresh", { method: "POST" }));
}

export async function getDashboardSession(accessToken: string, organizationId?: string) {
  const headers = organizationId ? { "x-organization-id": organizationId } : undefined;
  return dashboardSession(await request<unknown>("/dashboard/session", { headers }, accessToken));
}

export async function getDashboardOverview(
  accessToken: string,
  organizationId: string,
  selection: DashboardOverviewSelection,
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
  return dashboardOverview(await request<unknown>(`/dashboard/overview?${params.toString()}`, { headers }, accessToken));
}

export async function getDashboardBillingSummary(accessToken: string, organizationId: string) {
  if (!organizationId.trim()) {
    throw new ApiError("Organização não selecionada.", 409, "ORGANIZATION_SELECTION_REQUIRED");
  }
  return dashboardBillingSummary(await request<unknown>("/dashboard/billing/summary", {
    headers: { "x-organization-id": organizationId },
  }, accessToken));
}

function mutationKey(value?: string) {
  return value?.trim() || crypto.randomUUID();
}

export async function getTeamMembers(
  accessToken: string,
  organizationId: string,
  input: { q?: string; limit?: number; cursor?: string } = {},
): Promise<TeamMembersPage> {
  if (!organizationId.trim()) throw new ApiError("Organização não selecionada.", 409, "ORGANIZATION_SELECTION_REQUIRED");
  const params = new URLSearchParams();
  if (input.q?.trim()) params.set("q", input.q.trim());
  if (input.limit !== undefined) params.set("limit", String(input.limit));
  if (input.cursor) params.set("cursor", input.cursor);
  const suffix = params.toString();
  return parseTeamMembersPage(await request<unknown>(`/dashboard/team/members${suffix ? `?${suffix}` : ""}`, {
    headers: { "x-organization-id": organizationId },
  }, accessToken));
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
  await request<unknown>("/identity/logout", { method: "POST" }, accessToken);
}
import { parseTeamMembersPage, type TeamMember, type TeamMembersPage } from "../dashboard/team";
