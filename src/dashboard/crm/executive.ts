import type { CrmDealRecord } from "./api";

const SCALE = 10_000n;
export function averageMoneyUnits(values: bigint[]) {
  if (!values.length) return null;
  const sum = values.reduce((total, value) => total + value, 0n);
  const count = BigInt(values.length);
  const quotient = sum / count;
  return sum % count * 2n >= count ? quotient + 1n : quotient;
}
export function averageBenchmarkPercent(values: bigint[]) {
  if (!values.length) return null;
  const max = values.reduce((largest, value) => value > largest ? value : largest, 0n);
  if (max <= 0n) return null;
  const sum = values.reduce((total, value) => total + value, 0n);
  const denominator = BigInt(values.length) * max;
  return Number((sum * 1_000n + denominator / 2n) / denominator) / 10;
}

export function executivePriorityDistribution(records: CrmDealRecord[]) {
  const counts = { high: 0, medium: 0, low: 0 };
  for (const record of records) {
    if (record.deal.outcome !== "OPEN" || record.deal.archivedAt) continue;
    if (record.deal.priority === "HIGH" || record.deal.priority === "URGENT") counts.high += 1;
    else if (record.deal.priority === "NORMAL") counts.medium += 1;
    else if (record.deal.priority === "LOW") counts.low += 1;
  }
  return counts;
}

export function moneyUnits(value: string | null | undefined) {
  if (!value || !/^(?:0|[1-9]\d*)(?:\.\d{1,4})?$/.test(value)) return 0n;
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole!) * SCALE + BigInt(fraction.padEnd(4, "0"));
}
export function unitsMoney(value: bigint) {
  const whole = value / SCALE;
  const fraction = String(value % SCALE).padStart(4, "0");
  return `${whole}.${fraction}`;
}
export function consultantWorkload(records: CrmDealRecord[]) {
  const byOwner = new Map<string, { count: number; volume: bigint }>();
  for (const record of records) {
    if (record.deal.outcome !== "OPEN" || record.deal.archivedAt) continue;
    const id = record.deal.ownerMembershipId;
    const previous = byOwner.get(id) ?? { count: 0, volume: 0n };
    byOwner.set(id, { count: previous.count + 1, volume: previous.volume + moneyUnits(record.deal.estimatedAmount) });
  }
  return byOwner;
}

export type ExecutivePriorityFilter = "ALL" | "HIGH" | "MEDIUM";

export function filterExecutiveDeals(records: CrmDealRecord[], priority: ExecutivePriorityFilter) {
  return records.filter((record) => {
    if (record.deal.outcome !== "OPEN" || record.deal.archivedAt) return false;
    if (priority === "HIGH") return record.deal.priority === "HIGH" || record.deal.priority === "URGENT";
    if (priority === "MEDIUM") return record.deal.priority === "NORMAL";
    return true;
  });
}
