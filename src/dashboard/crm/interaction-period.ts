export type CrmInteractionPeriod = "all" | "last7" | "last30" | "custom";
export type CrmInteractionDateRange = { from: string; to: string };
export type CrmInteractionPeriodQuery = { from?: string; to?: string };

export function formatCrmInteractionDateInput(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function defaultCrmInteractionCustomRange(now = new Date()): CrmInteractionDateRange {
  const to = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const from = new Date(to);
  from.setDate(from.getDate() - 6);
  return { from: formatCrmInteractionDateInput(from), to: formatCrmInteractionDateInput(to) };
}

function parseLocalDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year!, month! - 1, day!);
  return date.getFullYear() === year && date.getMonth() === month! - 1 && date.getDate() === day ? date : null;
}

function localDayBounds(date: Date) {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
  const end = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
  return { from: start.toISOString(), to: end.toISOString() };
}

export function resolveCrmInteractionPeriod(
  period: CrmInteractionPeriod,
  customRange: CrmInteractionDateRange,
  now = new Date(),
): { query: CrmInteractionPeriodQuery; error?: string } {
  if (period === "all") return { query: {} };
  if (period === "custom") {
    if (!customRange.from || !customRange.to) return { query: {}, error: "Informe as duas datas do período personalizado." };
    const startDate = parseLocalDate(customRange.from);
    const endDate = parseLocalDate(customRange.to);
    if (!startDate || !endDate) return { query: {}, error: "Informe uma data válida para o período." };
    if (customRange.from > customRange.to) return { query: {}, error: "A data inicial deve ser anterior ou igual à final." };
    const start = localDayBounds(startDate).from;
    const end = localDayBounds(endDate).to;
    return { query: { from: start, to: end } };
  }

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const start = new Date(today);
  start.setDate(start.getDate() - (period === "last7" ? 6 : 29));
  const range = { from: formatCrmInteractionDateInput(start), to: formatCrmInteractionDateInput(today) };
  const startDate = parseLocalDate(range.from)!;
  const endDate = parseLocalDate(range.to)!;
  return { query: { from: localDayBounds(startDate).from, to: localDayBounds(endDate).to } };
}
