import { ApiError } from "../auth/api";
import type { DashboardOverviewActiveMember, DashboardPlanCategory, DashboardPlanCategoryMetadata } from "../auth/api";
import { getInitials } from "./user-name";

export type OverviewErrorState =
  | { kind: "organization-selection" }
  | { kind: "forbidden" }
  | { kind: "not-found" }
  | { kind: "error" };

export function overviewErrorState(error: unknown): OverviewErrorState {
  const apiError = error instanceof ApiError ? error : null;
  if (apiError?.status === 409 || apiError?.code === "ORGANIZATION_SELECTION_REQUIRED") {
    return { kind: "organization-selection" };
  }
  if (apiError?.status === 403) return { kind: "forbidden" };
  if (apiError?.status === 404) return { kind: "not-found" };
  return { kind: "error" };
}

export function categoryPresentation(primaryCategory: DashboardPlanCategory | null, metadata?: DashboardPlanCategoryMetadata | null) {
  const label = metadata?.label ?? (primaryCategory === null
    ? null
    : typeof primaryCategory === 'string' ? primaryCategory : primaryCategory.label);
  return label
    ? { kind: "value" as const, label }
    : { kind: "empty" as const, label: "Nenhuma categoria registrada" };
}

export function activeTeamPercentage(activeCollaborators: number, totalCollaborators: number) {
  return totalCollaborators > 0 ? Math.round((activeCollaborators / totalCollaborators) * 100) : 0;
}

export type PlanPeriodComparison = {
  label: string;
  direction: 'increase' | 'decrease' | 'stable' | 'unavailable';
};

export function planPeriodComparison(currentCount: number, previousCount: number | null | undefined): PlanPeriodComparison {
  if (previousCount == null || !Number.isFinite(previousCount) || previousCount <= 0 || !Number.isFinite(currentCount)) {
    return { label: 'Sem comparação', direction: 'unavailable' };
  }
  const percentage = Math.round(((currentCount - previousCount) / previousCount) * 100);
  if (percentage === 0) return { label: '0%', direction: 'stable' };
  return percentage > 0
    ? { label: `+${percentage}%`, direction: 'increase' }
    : { label: `${percentage}%`, direction: 'decrease' };
}

export function activeCollaboratorAvatarSummary(
  members: DashboardOverviewActiveMember[],
  activeCollaborators: number,
  limit = 4,
) {
  const visible = members.slice(0, Math.min(limit, activeCollaborators)).map((member) => ({
    membershipId: member.membershipId,
    initial: getInitials(member.name),
  }));
  return { visible, overflow: Math.max(0, activeCollaborators - visible.length) };
}
