const digitsOnly = (value: string) => value.replace(/\D/gu, "");

function formatBrazilDigits(digits: string): string {
  const national = digits;
  if (national.length <= 2) return national ? `(${national}` : "";
  const ddd = national.slice(0, 2);
  const number = national.slice(2, 11);
  if (number.length <= 4) return `(${ddd}) ${number}`;
  const split = number.length > 8 ? 5 : 4;
  return `(${ddd}) ${number.slice(0, split)}-${number.slice(split)}`;
}

export function formatCrmPhoneInput(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("+")) {
    if (trimmed.startsWith("+55")) return formatBrazilDigits(digitsOnly(trimmed).slice(2));
    return trimmed;
  }
  if (trimmed.startsWith("00")) {
    const international = `+${digitsOnly(trimmed.slice(2))}`;
    return international.startsWith("+55") ? formatBrazilDigits(digitsOnly(international).slice(2)) : international;
  }
  return formatBrazilDigits(digitsOnly(trimmed));
}

export function normalizeCrmPhoneInput(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("+")) return `+${digitsOnly(trimmed)}`;
  if (trimmed.startsWith("00")) return `+${digitsOnly(trimmed.slice(2))}`;
  return `+55${digitsOnly(trimmed)}`;
}

export function validateCrmPhoneInput(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const normalized = normalizeCrmPhoneInput(trimmed) ?? "";
  const digits = digitsOnly(normalized);
  if (!/^\+[1-9]\d{7,14}$/u.test(normalized)) return "Informe um telefone válido com DDD.";
  const isBrazil = normalized.startsWith("+55");
  const nationalLength = digits.length - 2;
  if (isBrazil && nationalLength !== 10 && nationalLength !== 11) return "Informe um telefone válido com DDD.";
  return "";
}

export function validateCrmEmailInput(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(trimmed) ? "" : "Confira o formato do e-mail.";
}
