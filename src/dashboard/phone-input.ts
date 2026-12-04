export function formatBrazilianWhatsApp(value: string): string {
  let digits = value.replace(/\D/g, '');
  if (/^\s*\+55/.test(value) || (digits.startsWith('55') && digits.length > 11)) digits = digits.slice(2);
  digits = digits.slice(0, 11);
  if (!digits) return '';

  const areaCode = digits.slice(0, 2);
  if (digits.length < 2) return `+55 (${areaCode}`;
  if (digits.length === 2) return `+55 (${areaCode}) `;

  const localNumber = digits.slice(2);
  const mobile = digits.length > 10;
  const splitAt = mobile ? 5 : 4;
  const prefix = `+55 (${areaCode}) `;
  if (localNumber.length <= splitAt) return `${prefix}${localNumber}`;
  return `${prefix}${localNumber.slice(0, splitAt)}-${localNumber.slice(splitAt)}`;
}

export function toBrazilianWhatsAppE164(value: string): string {
  let digits = value.replace(/\D/g, '');
  if (/^\s*\+55/.test(value) || (digits.startsWith('55') && digits.length > 11)) digits = digits.slice(2);
  return `+55${digits}`;
}

export function deletePreviousWhatsAppDigit(value: string, caret: number): { value: string; caret: number } {
  const digitPositions = [...value.matchAll(/\d/g)].map((match) => match.index ?? 0);
  const localDigitPositions = digitPositions.slice(2);
  let localIndex = -1;
  for (let index = 0; index < localDigitPositions.length; index += 1) {
    if (localDigitPositions[index] < caret) localIndex = index;
  }
  if (localIndex < 0) return { value, caret };

  const localDigits = localDigitPositions.map((position) => value[position]);
  localDigits.splice(localIndex, 1);
  const formatted = localDigits.length ? formatBrazilianWhatsApp(localDigits.join('')) : '+55 (';
  const localDigitsBeforeCaret = localDigitPositions.filter((position) => position < caret).length - 1;
  const formattedLocalPositions = [...formatted.matchAll(/\d/g)].map((match) => match.index ?? 0).slice(2);
  const nextCaret = localDigitsBeforeCaret <= 0
    ? (formatted.indexOf('(') + 1)
    : (formattedLocalPositions[localDigitsBeforeCaret - 1] ?? formatted.length) + 1;

  return { value: formatted, caret: nextCaret };
}
