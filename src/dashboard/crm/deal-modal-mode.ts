export type CrmDealModalMode = "view" | "edit";

/** Preserve the user's current mode during refreshes of the selected deal. */
export function resolveCrmDealModalMode(
  currentDealId: string | null,
  currentMode: CrmDealModalMode,
  nextDealId: string,
  requestedMode?: CrmDealModalMode,
): CrmDealModalMode {
  if (requestedMode) return requestedMode;
  return currentDealId === nextDealId ? currentMode : "view";
}
