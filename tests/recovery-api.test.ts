import assert from "node:assert/strict";
import { test } from "node:test";

import {
  changeDashboardRecoveryPlan,
  getDashboardRecoveryAttempt,
  getDashboardRecoveryOptions,
  renewDashboardRecovery,
} from "../src/auth/api.ts";

const originalFetch = globalThis.fetch;
const attempt = { id: "attempt-1", status: "PAYMENT_PENDING", paymentStatus: "PENDING", projectionStatus: "NOT_STARTED", accessRestored: false };

test.afterEach(() => { globalThis.fetch = originalFetch; });

test("recovery options use authenticated selected-organization request and keep API catalog facts", async () => {
  let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  globalThis.fetch = (async (input, init) => {
    request = { input, init };
    return Response.json({ ok: true, data: {
      organizationId: "org-a", accessMode: "RECOVERY_ONLY", recoveryEligible: true,
      currentContract: { contractId: "contract-1", sourceOrderId: "order-1", productCode: "agent_campo", frequency: "annual", contractedSeats: 5, occupiedSeats: 3 },
      actions: ["RENEW_CURRENT", "CHANGE_PLAN"], plans: [{ frequency: "monthly", contractedSeats: 3, monthlyAmount: "125.00", totalAmount: "125.00" }],
      paymentMethods: ["PIX", "CREDIT_CARD"], paymentGuard: { state: "CLEAR" },
    } });
  }) as typeof fetch;

  const result = await getDashboardRecoveryOptions("at_test", "org-a");
  const headers = new Headers(request?.init?.headers);
  assert.equal(request?.input, "/dashboard/billing/recovery/options");
  assert.equal(headers.get("authorization"), "Bearer at_test");
  assert.equal(headers.get("x-organization-id"), "org-a");
  assert.equal(result.plans[0]?.totalAmount, "125.00");
});

test("renew retries can replay the same idempotency key and selected organization", async () => {
  const calls: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];
  globalThis.fetch = (async (input, init) => {
    calls.push({ input, init });
    return Response.json({ ok: true, data: attempt });
  }) as typeof fetch;
  const body = { paymentMethod: "PIX" as const };
  await renewDashboardRecovery("at_test", "org-a", "recovery-intent-1", body);
  await renewDashboardRecovery("at_test", "org-a", "recovery-intent-1", body);
  assert.equal(calls.length, 2);
  for (const call of calls) {
    const headers = new Headers(call.init?.headers);
    assert.equal(call.input, "/dashboard/billing/recovery/renew");
    assert.equal(headers.get("authorization"), "Bearer at_test");
    assert.equal(headers.get("x-organization-id"), "org-a");
    assert.equal(headers.get("idempotency-key"), "recovery-intent-1");
    assert.deepEqual(JSON.parse(String(call.init?.body)), body);
  }
});

test("change-plan sends only catalog choice and requested seats", async () => {
  let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  globalThis.fetch = (async (input, init) => { request = { input, init }; return Response.json({ ok: true, data: attempt }); }) as typeof fetch;
  const body = { paymentMethod: "CREDIT_CARD" as const, frequency: "semiannual" as const, contractedSeats: 7 };
  await changeDashboardRecoveryPlan("at_test", "org-b", "recovery-change-1", body);
  assert.equal(request?.input, "/dashboard/billing/recovery/change-plan");
  assert.deepEqual(JSON.parse(String(request?.init?.body)), body);
  assert.equal(new Headers(request?.init?.headers).get("x-organization-id"), "org-b");
});

test("attempt lookup is organization scoped and capacity conflict stays structured", async () => {
  let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  globalThis.fetch = (async (input, init) => { request = { input, init }; return Response.json({ ok: true, data: attempt }); }) as typeof fetch;
  await getDashboardRecoveryAttempt("at_test", "org-a", "attempt/1");
  assert.equal(request?.input, "/dashboard/billing/recovery/attempts/attempt%2F1");
  assert.equal(new Headers(request?.init?.headers).get("x-organization-id"), "org-a");

  globalThis.fetch = (async () => Response.json({ ok: false, error: { code: "RECOVERY_CAPACITY_EXCEEDED", message: "Equipe acima da capacidade", occupiedSeats: 8, requestedSeats: 5 } }, { status: 409 })) as typeof fetch;
  await assert.rejects(() => changeDashboardRecoveryPlan("at_test", "org-a", "recovery-change-1", { paymentMethod: "PIX", frequency: "annual", contractedSeats: 5 }), (error: unknown) => {
    const apiError = error as { code?: string; details?: { occupiedSeats?: number; requestedSeats?: number } };
    assert.equal(apiError.code, "RECOVERY_CAPACITY_EXCEEDED");
    assert.equal(apiError.details?.occupiedSeats, 8);
    return true;
  });
});
