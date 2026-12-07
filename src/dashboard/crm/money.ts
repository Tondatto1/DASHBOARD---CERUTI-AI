/** Decimal strings are the CRM API's money contract. Never round through Number. */
export function parseCrmBrl(value: string): string | null {
  const input = value.trim().replace(/^R\$\s*/u, "").trim();
  if (!input) return null;
  if (!/^(?:0|[1-9]\d{0,14}|[1-9]\d{0,2}(?:\.\d{3})+)(?:,\d{1,4})?$/u.test(input)) {
    throw new Error("Informe um valor em reais, por exemplo R$ 100.000,00.");
  }
  const [whole, fraction] = input.split(",");
  return `${whole!.replaceAll(".", "")}.${(fraction ?? "00").padEnd(2, "0")}`;
}

export function formatCrmBrl(value: string | null): string {
  if (!value) return "";
  if (!/^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/u.test(value)) return "";
  const [whole, fraction] = value.split(".");
  return `R$ ${BigInt(whole!).toLocaleString("pt-BR")},${(fraction ?? "00").padEnd(2, "0")}`;
}

/** Display-only two-decimal BRL formatting; API precision remains untouched. */
export function formatCrmBrlCompact(value: string | number | null | undefined): string {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0 || value >= 1_000_000_000_000_000) return "";
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value).replace(/[\u00a0\u202f]/gu, " ");
  }
  if (value == null || value === "" || !/^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/u.test(value)) return "";
  const [wholeRaw, fractionRaw = ""] = value.split(".");
  let cents = BigInt((fractionRaw + "00").slice(0, 2));
  let whole = BigInt(wholeRaw!);
  if ((fractionRaw[2] ?? "0") >= "5") {
    cents += 1n;
    if (cents === 100n) { whole += 1n; cents = 0n; }
  }
  return `R$ ${whole.toLocaleString("pt-BR")},${cents.toString().padStart(2, "0")}`;
}

/** Formats an edited input as cents and returns a caret anchored to the same digit. */
export function maskCrmBrlInput(value: string, caret: number): { value: string; caret: number } {
  const before = value.slice(0, caret).replace(/\D/gu, "").length;
  const digits = value.replace(/\D/gu, "").replace(/^0+(?=\d)/u, "").slice(0, 17);
  if (!digits) return { value: "", caret: 0 };
  const cents = digits.padStart(3, "0");
  const whole = BigInt(cents.slice(0, -2)).toLocaleString("pt-BR");
  const formatted = `R$ ${whole},${cents.slice(-2)}`;
  if (caret >= value.length) return { value: formatted, caret: formatted.length };
  if (before === 0) return { value: formatted, caret: 3 };
  let seen = 0;
  for (let index = 0; index < formatted.length; index++) {
    if (/\d/u.test(formatted[index]!)) seen++;
    if (seen === before) return { value: formatted, caret: index + 1 };
  }
  return { value: formatted, caret: formatted.length };
}

export function deleteCrmBrlDigit(value: string, caret: number, key: "Backspace" | "Delete"): { value: string; caret: number } {
  const raw = value.replace(/\D/gu, "");
  const digits = raw.replace(/^0+(?=\d)/u, "");
  const before = Math.max(0, value.slice(0, caret).replace(/\D/gu, "").length - (raw.length - digits.length));
  const index = key === "Backspace" ? before - 1 : before;
  if (index < 0 || index >= digits.length) return { value, caret };
  const edited = digits.slice(0, index) + digits.slice(index + 1);
  return maskCrmBrlInput(edited, index);
}

/** For existing API values with 3-4 decimals, keep decimal-place meaning on edit. */
export function maskCrmBrlPrecisionInput(value: string, caret: number): { value: string; caret: number } {
  const clean = value.replace(/^R\$\s*/u, "").replaceAll(".", "").replace(/[^\d,]/gu, "");
  const [wholeRaw = "", ...fractions] = clean.split(",");
  if (!/\d/u.test(clean)) return { value: "", caret: 0 };
  const whole = (wholeRaw.replace(/^0+(?=\d)/u, "") || "0").slice(0, 15);
  const fraction = fractions.join("").slice(0, 4);
  const formatted = `R$ ${BigInt(whole).toLocaleString("pt-BR")}${fractions.length ? `,${fraction}` : ""}`;
  if (caret >= value.length) return { value: formatted, caret: formatted.length };
  const digitsBefore = value.slice(0, caret).replace(/\D/gu, "").length;
  if (digitsBefore === 0) return { value: formatted, caret: 3 };
  let seen = 0;
  for (let index = 0; index < formatted.length; index++) {
    if (/\d/u.test(formatted[index]!)) seen++;
    if (seen === digitsBefore) return { value: formatted, caret: index + 1 };
  }
  return { value: formatted, caret: formatted.length };
}
