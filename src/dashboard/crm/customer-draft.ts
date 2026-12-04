export type CrmCustomerDraftIntent =
  | { kind: "empty" }
  | { kind: "selected"; customerId: string }
  | { kind: "unresolved"; displayName: string };

export function getCrmCustomerDraftIntent(query: string, customerId: string): CrmCustomerDraftIntent {
  if (customerId.trim()) return { kind: "selected", customerId: customerId.trim() };
  const displayName = query.trim().replace(/\s+/g, " ");
  return displayName ? { kind: "unresolved", displayName } : { kind: "empty" };
}
