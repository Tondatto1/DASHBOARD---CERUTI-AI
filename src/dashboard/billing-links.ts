import type { DashboardBillingSummary } from "../auth/api";

export function safeInvoiceUrl(value: string | null | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    const allowedHost = host === "asaas.com" || host.endsWith(".asaas.com") || host === "asaas.com.br" || host.endsWith(".asaas.com.br");
    return url.protocol === "https:" && allowedHost && !url.username && !url.password && !url.port ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Only the invoice for the active contract's source order belongs in the
 * overview. Recent payment history can include separate license expansions. */
export function sourceOrderInvoiceUrl(summary: Pick<DashboardBillingSummary, "invoiceUrl" | "contract">) {
  if (!summary.contract.sourceOrderId) return null;
  return safeInvoiceUrl(summary.invoiceUrl);
}
