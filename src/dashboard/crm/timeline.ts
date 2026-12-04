import type { CrmDealRecord } from "./api";

export function crmTimelineSpan(record: CrmDealRecord) {
  const created = new Date(record.deal.createdAt);
  const start = Number.isNaN(created.getTime()) ? null : new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(created);
  const end = record.deal.expectedCloseOn;
  if (!start || !end || !/^\d{4}-\d{2}-\d{2}$/.test(end) || Number.isNaN(Date.parse(`${end}T00:00:00Z`)) || new Date(`${end}T00:00:00Z`).toISOString().slice(0, 10) !== end || end < start) return null;
  return { start, end };
}

export function monthOffset(date: string, delta: number) {
  const [year, month] = date.slice(0, 7).split("-").map(Number);
  return new Date(Date.UTC(year!, month! - 1 + delta, 1)).toISOString().slice(0, 7);
}

export function initialCrmTimelineMonth(records: CrmDealRecord[], today = new Date().toISOString()) {
  const current = monthOffset(today, -1);
  const spans = records.map(crmTimelineSpan).filter((span): span is { start: string; end: string } => span !== null);
  if (!spans.length) return current;
  const currentEnd = monthOffset(current, 4);
  if (spans.some((span) => span.start < `${currentEnd}-01` && span.end >= `${current}-01`)) return current;
  return monthOffset(spans.map((span) => span.end).sort()[0]!, -1);
}
