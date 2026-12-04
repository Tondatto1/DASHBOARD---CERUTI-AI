import type { CrmDealRecord } from "./api";

export type FinishedDealOutcomeFilter = "ALL" | "WON" | "LOST";
export type FinishedDealFilters = { outcome?: FinishedDealOutcomeFilter; closeFrom?: string; closeTo?: string; ownerMembershipId?: string };
export type FinishedDealSummary = { wonCount: number; lostCount: number; wonRevenue: string | null; winRate: number | null };

export function finishedDealOutcomePresentation(outcome: unknown): { label: string; tone: "won" | "lost" | "unknown" } {
  if (outcome === "WON") return { label: "Ganho", tone: "won" };
  if (outcome === "LOST") return { label: "Perdido", tone: "lost" };
  return { label: "Resultado indisponível", tone: "unknown" };
}

export function effectiveFinishedDealDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value;
  const year = part("year"); const month = part("month"); const day = part("day");
  return year && month && day ? `${year}-${month}-${day}` : null;
}

export function formatFinishedDealCloseDate(value: string | null | undefined): string | null {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" }).format(date)
    : null;
}

export function filterFinishedDeals(records: CrmDealRecord[], filters: FinishedDealFilters = {}): CrmDealRecord[] {
  const result = records.filter(({ deal }) => {
    if (filters.outcome && filters.outcome !== "ALL" && deal.outcome !== filters.outcome) return false;
    if (filters.ownerMembershipId && deal.ownerMembershipId !== filters.ownerMembershipId) return false;
    if (!filters.closeFrom && !filters.closeTo) return true;
    const closeDate = effectiveFinishedDealDate(deal.closedAt);
    if (!closeDate) return false;
    return (!filters.closeFrom || closeDate >= filters.closeFrom) && (!filters.closeTo || closeDate <= filters.closeTo);
  });
  return result.sort((a, b) => {
    const aTime = a.deal.closedAt ? Date.parse(a.deal.closedAt) : Number.NEGATIVE_INFINITY;
    const bTime = b.deal.closedAt ? Date.parse(b.deal.closedAt) : Number.NEGATIVE_INFINITY;
    if (!Number.isFinite(aTime) && !Number.isFinite(bTime)) return 0;
    if (!Number.isFinite(aTime)) return 1;
    if (!Number.isFinite(bTime)) return -1;
    return bTime - aTime;
  });
}

function moneyUnits(value: string | null): bigint | null {
  if (!value || !/^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/u.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole!) * 10_000n + BigInt(fraction.padEnd(4, "0"));
}

function formatMoneyUnits(value: bigint): string {
  return `${value / 10_000n}.${(value % 10_000n).toString().padStart(4, "0")}`;
}

export function summarizeFinishedDeals(records: CrmDealRecord[]): FinishedDealSummary {
  const won = records.filter((record) => record.deal.outcome === "WON");
  const lostCount = records.filter((record) => record.deal.outcome === "LOST").length;
  let wonUnits = 0n;
  let revenueAvailable = true;
  for (const record of won) {
    const amount = moneyUnits(record.deal.actualAmount);
    if (amount === null) revenueAvailable = false;
    else wonUnits += amount;
  }
  const finalizedCount = won.length + lostCount;
  return {
    wonCount: won.length,
    lostCount,
    wonRevenue: revenueAvailable ? formatMoneyUnits(wonUnits) : null,
    winRate: finalizedCount === 0 ? null : won.length / finalizedCount * 100,
  };
}
