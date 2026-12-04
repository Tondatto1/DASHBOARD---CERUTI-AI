import type { CrmCustomer } from "./api";

export function resolveCrmCustomerRecord(
  page: CrmCustomer[],
  selectedRecord: CrmCustomer | null,
  selectedId: string | null,
): CrmCustomer | null {
  if (!selectedId) return null;
  if (selectedRecord?.id === selectedId) return selectedRecord;
  return page.find((customer) => customer.id === selectedId) ?? null;
}

export function buildCrmCustomerProfilePatch(
  customer: Pick<CrmCustomer, "version">,
  form: { displayName: string; personKind: string; notes: string },
) {
  return {
    expectedVersion: customer.version,
    displayName: form.displayName.trim(),
    personKind: form.personKind || null,
    notes: form.notes || null,
  };
}
