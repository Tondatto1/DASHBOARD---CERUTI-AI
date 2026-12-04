/** The CRM API accepts a calendar date, not a timestamp. */
export function parseCrmDate(value: string): string | null {
  const input = value.trim();
  if (!input) return null;
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(input);
  if (!match) throw new Error("Informe a data como DD/MM/AAAA.");
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const monthDays = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (year < 1000 || month < 1 || month > 12 || day < 1 || day > monthDays[month - 1]!) {
    throw new Error("A previsão de fechamento contém uma data inválida.");
  }
  return `${match[3]}-${match[2]}-${match[1]}`;
}

export function formatCrmDate(value: string | null): string {
  if (!value) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return "";
  return `${match[3]}/${match[2]}/${match[1]}`;
}
