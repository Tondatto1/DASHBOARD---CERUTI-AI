export function formatPhoneE164(phone: string | null | undefined): string | null {
  if (phone == null || !phone.trim()) return null;
  const value = phone.trim();
  if (!value.startsWith('+55')) return value;
  const digits = value.slice(3).replace(/\D/g, '');
  if (digits.length < 2) return value;
  const area = digits.slice(0, 2);
  const subscriber = digits.slice(2);
  if (subscriber.length === 9) return `+55 (${area}) ${subscriber.slice(0, 5)}-${subscriber.slice(5)}`;
  if (subscriber.length === 8) return `+55 (${area}) ${subscriber.slice(0, 4)}-${subscriber.slice(4)}`;
  return value;
}
