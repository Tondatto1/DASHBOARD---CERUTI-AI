import type { CrmDeal } from "./api";

/** Mirrors the current API authorization and state rules for lost-deal reopening. */
export function canReopenLostDeal(deal: Pick<CrmDeal, "outcome" | "archivedAt">, isOwner: boolean) {
  return isOwner && deal.outcome === "LOST" && !deal.archivedAt;
}

export function canCloseDeal(deal: Pick<CrmDeal, "outcome" | "archivedAt" | "ownerMembershipId">, isOwner: boolean, membershipId: string) {
  return deal.outcome === "OPEN" && !deal.archivedAt && (isOwner || deal.ownerMembershipId === membershipId);
}

export function canArchiveDeal(deal: Pick<CrmDeal, "archivedAt" | "ownerMembershipId">, isOwner: boolean, membershipId: string) {
  return !deal.archivedAt && (isOwner || deal.ownerMembershipId === membershipId);
}

export function canRestoreDeal(deal: Pick<CrmDeal, "archivedAt" | "ownerMembershipId">, isOwner: boolean, membershipId: string) {
  return Boolean(deal.archivedAt) && (isOwner || deal.ownerMembershipId === membershipId);
}
