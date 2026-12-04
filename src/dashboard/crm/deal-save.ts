import type { CrmDealRecord } from "./api";

export function mergeCrmDealPatch(previous: CrmDealRecord, updated: CrmDealRecord): CrmDealRecord {
  const sameCustomer = previous.deal.customerId === updated.deal.customerId;
  const sameFarm = previous.deal.farmId === updated.deal.farmId;
  return {
    ...previous,
    ...updated,
    deal: updated.deal,
    stage: updated.stage ?? previous.stage,
    customer: updated.customer !== undefined ? updated.customer : sameCustomer ? previous.customer : null,
    farm: updated.farm !== undefined ? updated.farm : sameFarm ? previous.farm : null,
    tags: updated.tags !== undefined ? updated.tags : previous.tags,
    pipeline: updated.pipeline ?? previous.pipeline,
  };
}
