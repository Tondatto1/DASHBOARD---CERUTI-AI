export function crmDealLink(location: string, dealId: string): string {
  const url = new URL(location);
  url.search = "";
  url.hash = "";
  url.searchParams.set("tab", "crm");
  url.searchParams.set("deal", dealId);
  return url.toString();
}

export function buildCrmDealWhatsAppLink(phoneE164: string, consultantName: string, customerName: string, dealUrl: string): string {
  const phone = phoneE164.replace(/\D/gu, "");
  const message = `${consultantName}, como está a situação do ${customerName}?\n\nLink direto do card: ${dealUrl}`;
  const params = new URLSearchParams({ phone, text: message });
  return `https://api.whatsapp.com/send?${params.toString()}`;
}
