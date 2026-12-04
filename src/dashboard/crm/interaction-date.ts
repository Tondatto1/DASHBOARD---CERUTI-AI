function isValidCivilDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return year >= 1000 && date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** Formats the API's occurredAt timestamp without turning missing values into the Unix epoch. */
export function formatCrmInteractionDate(value: unknown, timeZone?: string) {
  if (typeof value !== "string" || !value.trim()) return "Data não informada";
  const input = value.trim();
  if (isValidCivilDate(input)) {
    const [year, month, day] = input.split("-").map(Number);
    const civil = new Date(year!, month! - 1, day!);
    return new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", ...(timeZone ? { timeZone } : {}) }).format(civil);
  }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/i.test(input)) return "Data não disponível";
  const timestamp = new Date(input);
  if (Number.isNaN(timestamp.getTime())) return "Data não disponível";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short", ...(timeZone ? { timeZone } : {}) }).format(timestamp);
}
