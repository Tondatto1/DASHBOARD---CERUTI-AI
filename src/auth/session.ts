import type { AccessSession, ApiError, DashboardOrganizationOption, DashboardSession } from "./api";
import { formatFullName, formatShortName, getInitials } from "../dashboard/user-name";

export type SessionResolution =
  | { kind: "authenticated"; session: DashboardSession }
  | { kind: "organization-selection"; organizations: DashboardOrganizationOption[] }
  | { kind: "organization-selection-unavailable" }
  | { kind: "unauthenticated" }
  | { kind: "error" };

export type InitialSessionResolution =
  | { kind: "authenticated"; accessToken: string; session: DashboardSession }
  | { kind: "organization-selection"; accessToken: string; organizations: DashboardOrganizationOption[] }
  | { kind: "organization-selection-unavailable" }
  | { kind: "unauthenticated" }
  | { kind: "error" };

export const GENERIC_LOGIN_ERROR = "E-mail ou senha inválidos.";
export const SELECTED_ORGANIZATION_STORAGE_KEY = "ceruti_selected_organization_id";

export interface SessionStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function readSelectedOrganizationId(storage: SessionStorageLike | undefined) {
  const value = storage?.getItem(SELECTED_ORGANIZATION_STORAGE_KEY)?.trim();
  return value || undefined;
}

export function rememberSelectedOrganizationId(storage: SessionStorageLike | undefined, organizationId: string) {
  const value = organizationId.trim();
  if (value) storage?.setItem(SELECTED_ORGANIZATION_STORAGE_KEY, value);
}

export function clearSelectedOrganizationId(storage: SessionStorageLike | undefined) {
  storage?.removeItem(SELECTED_ORGANIZATION_STORAGE_KEY);
}

export function resolveSessionResponse(session: DashboardSession): SessionResolution {
  if (session.availableOrganizations.length > 1) {
    return { kind: "organization-selection", organizations: session.availableOrganizations };
  }
  return { kind: "authenticated", session };
}

export async function resolveInitialSession(
  refreshSession: () => Promise<AccessSession>,
  loadSession: (accessToken: string) => Promise<DashboardSession>,
): Promise<InitialSessionResolution> {
  let accessToken = "";
  try {
    const access = await refreshSession();
    accessToken = access.accessToken;
    const result = resolveSessionResponse(await loadSession(accessToken));
    if (result.kind === "authenticated") return { kind: "authenticated", accessToken, session: result.session };
    if (result.kind === "organization-selection") return { ...result, accessToken };
    return result;
  } catch (error) {
    const result = resolveSessionError(error);
    if (result.kind === "organization-selection") return { ...result, accessToken };
    if (result.kind === "organization-selection-unavailable") return result;
    if (result.kind === "unauthenticated") return result;
    return { kind: "error" };
  }
}

function organizationOptionsFromDetails(details: unknown): DashboardOrganizationOption[] {
  const available = (details as { availableOrganizations?: unknown } | null)?.availableOrganizations;
  if (!Array.isArray(available)) return [];
  return available.flatMap((item) => {
    const option = item as Partial<DashboardOrganizationOption>;
    return typeof option.id === "string" && typeof option.name === "string"
      ? [{
        id: option.id,
        name: option.name,
        ...(option.role === "OWNER" || option.role === "SELLER" ? { role: option.role } : {}),
      }]
      : [];
  });
}

export function resolveSessionError(error: unknown): SessionResolution {
  const apiError = error as Partial<ApiError> | null;
  if (apiError?.status === 401 || apiError?.code === "INVALID_SESSION" || apiError?.code === "SESSION_REVOKED") {
    return { kind: "unauthenticated" };
  }
  if (apiError?.code === "ORGANIZATION_SELECTION_REQUIRED" || apiError?.code === "DASHBOARD_ORGANIZATION_SELECTION_REQUIRED") {
    const organizations = organizationOptionsFromDetails(apiError.details);
    return organizations.length > 1
      ? { kind: "organization-selection", organizations }
      : { kind: "organization-selection-unavailable" };
  }
  return { kind: "error" };
}

export function loginErrorMessage(_error: unknown) {
  return GENERIC_LOGIN_ERROR;
}

export function whatsappStatusLabel(session: DashboardSession) {
  const explicitLabel = session.whatsappLabel ?? session.organization.whatsappLabel;
  if (explicitLabel) return explicitLabel;
  const status = session.currentUserAgentAccessStatus ?? session.whatsappStatus ?? session.organization.whatsappStatus;
  if (status === "PROVISIONING" || status === "CONFIGURANDO") return "Configurando WhatsApp";
  return undefined;
}

export function dashboardSidebarIdentity(session: DashboardSession) {
  const role = session.organization.roles.includes('OWNER')
    ? 'Gestor'
    : session.organization.roles.includes('SELLER') ? 'Vendedor' : 'Usuário';
  const fullName = formatFullName(session.user?.name) || 'Usuário';
  const displayName = fullName === 'Usuário' ? fullName : formatShortName(fullName);
  const initials = fullName === 'Usuário' ? 'U' : getInitials(fullName);
  return { displayName, fullName, ...(session.user?.email ? { email: session.user.email } : {}), initials, role };
}
