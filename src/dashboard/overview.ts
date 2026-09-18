import { ApiError } from "../auth/api";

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

export function categoryPresentation(primaryCategory: string | null) {
  return primaryCategory
    ? { kind: "value" as const, label: primaryCategory }
    : { kind: "empty" as const, label: "Nenhuma categoria registrada" };
}
