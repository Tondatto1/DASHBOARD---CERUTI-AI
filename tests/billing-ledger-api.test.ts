import assert from "node:assert/strict";
import { test } from "node:test";
import { getDashboardBillingCharges, getDashboardBillingPayments } from "../src/auth/api.ts";

const originalFetch = globalThis.fetch;
const item = {
  id: "payment-1", orderId: "order-1", amount: "125.00", currency: "BRL", dueOn: "2026-12-10",
  paymentMethod: "PIX", status: "pending", type: "INSTALLMENT", paymentFlow: "PIX_UPFRONT",
  paidAt: null, paidOn: null, recordedAt: "2026-12-03T12:00:00.000Z", invoiceUrl: "https://asaas.com/i/1",
  receiptUrl: null, canPay: false, paymentUrl: null, paymentAvailability: "LINK_VERIFICATION_REQUIRED",
};

test.afterEach(() => { globalThis.fetch = originalFetch; });

test("billing payments request uses the selected organization and pagination cursor", async () => {
  let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  globalThis.fetch = (async (input, init) => {
    request = { input, init };
    return Response.json({ ok: true, data: { items: [item], nextCursor: "cursor-next" } });
  }) as typeof fetch;

  const page = await getDashboardBillingPayments("at_test", "org-a", { limit: 25, cursor: "cursor/1" });
  const headers = new Headers(request?.init?.headers);
  assert.equal(request?.input, "/dashboard/billing/payments?limit=25&cursor=cursor%2F1");
  assert.equal(headers.get("authorization"), "Bearer at_test");
  assert.equal(headers.get("x-organization-id"), "org-a");
  assert.equal(page.items[0]?.canPay, false);
  assert.equal(page.nextCursor, "cursor-next");
});

test("billing charges use the existing charges route and reject malformed payment actions", async () => {
  let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  globalThis.fetch = (async (input, init) => {
    request = { input, init };
    return Response.json({ ok: true, data: { items: [item], nextCursor: null } });
  }) as typeof fetch;
  await getDashboardBillingCharges("at_test", "org-b", { limit: 50 });
  assert.equal(request?.input, "/dashboard/billing/charges?limit=50");
  assert.equal(new Headers(request?.init?.headers).get("x-organization-id"), "org-b");

  globalThis.fetch = (async () => Response.json({ ok: true, data: { items: [{ ...item, canPay: true }], nextCursor: null } })) as typeof fetch;
  await assert.rejects(() => getDashboardBillingCharges("at_test", "org-b"), (error: unknown) => {
    assert.equal((error as { code?: string }).code, "INVALID_API_RESPONSE");
    return true;
  });
});
