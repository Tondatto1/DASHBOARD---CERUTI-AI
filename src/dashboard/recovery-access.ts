import type { DashboardAccessMode, DashboardRole } from "../auth/api";
import { canAccessDashboardTab, type DashboardTab } from "./navigation";

export type DashboardAccessDisposition = "operational" | "owner-restricted" | "seller-restricted" | "denied";

export function dashboardAccessDisposition(
  accessMode: DashboardAccessMode,
  roles: readonly DashboardRole[],
): DashboardAccessDisposition {
  if (accessMode === "FULL") return "operational";
  if (accessMode === "DENIED") return "denied";
  return roles.includes("OWNER") ? "owner-restricted" : "seller-restricted";
}

export function canLoadDashboardOperationalData(accessMode: DashboardAccessMode): boolean {
  return accessMode === "FULL";
}

type DashboardNavigationItem = {
  id: DashboardTab;
  available: boolean;
  lockedMessage?: string;
  badge?: string;
};

export function restrictDashboardNavigation<T extends DashboardNavigationItem>(
  items: readonly T[],
  roles: readonly DashboardRole[],
  accessMode: DashboardAccessMode,
): T[] {
  if (accessMode !== "BILLING_ONLY" && accessMode !== "RECOVERY_ONLY") return [...items];

  return items
    .filter((item) => canAccessDashboardTab(item.id, roles))
    .map((item) => ({
      ...item,
      available: item.id === "planos" && roles.includes("OWNER"),
      lockedMessage: item.id === "planos" ? undefined : "O plano da organização venceu. Regularize o acesso para liberar este módulo.",
      badge: undefined,
    }));
}

export function canStartRecoveryAttempt(input: {
  paymentMethods: readonly string[];
  paymentGuard: "CLEAR" | "REVIEW_REQUIRED";
  attemptStatus?: string;
  selectedMethod: string;
}) {
  return input.paymentMethods.includes(input.selectedMethod)
    && input.paymentGuard === "CLEAR"
    && (!input.attemptStatus || input.attemptStatus === "PAYMENT_FAILED");
}
