import assert from "node:assert/strict";
import { test } from "node:test";

import { canStartRecoveryAttempt, dashboardAccessDisposition } from "../src/dashboard/recovery-access.ts";

test("FULL access keeps the normal Dashboard for OWNER and SELLER", () => {
  assert.equal(dashboardAccessDisposition("FULL", ["OWNER"]), "operational");
  assert.equal(dashboardAccessDisposition("FULL", ["SELLER"]), "operational");
});

test("OWNER keeps a restricted billing shell in BILLING_ONLY and RECOVERY_ONLY", () => {
  assert.equal(dashboardAccessDisposition("BILLING_ONLY", ["OWNER"]), "owner-restricted");
  assert.equal(dashboardAccessDisposition("RECOVERY_ONLY", ["OWNER"]), "owner-restricted");
});

test("restricted SELLER sees guidance without financial recovery access", () => {
  assert.equal(dashboardAccessDisposition("BILLING_ONLY", ["SELLER"]), "seller-restricted");
  assert.equal(dashboardAccessDisposition("RECOVERY_ONLY", ["SELLER"]), "seller-restricted");
});

test("DENIED never enables recovery even when a stale eligibility flag is present", () => {
  assert.equal(dashboardAccessDisposition("DENIED", ["OWNER"]), "denied");
  assert.equal(dashboardAccessDisposition("DENIED", ["SELLER"]), "denied");
});

test("financial restriction without explicit recovery eligibility remains unavailable", () => {
  assert.equal(dashboardAccessDisposition("RECOVERY_ONLY", ["OWNER"]), "owner-restricted");
});

test("FULL is the authoritative normal access mode", () => {
  assert.equal(dashboardAccessDisposition("FULL", ["OWNER"]), "operational");
});

test("a checkout method must be API-supported, clear payment guard, and no open attempt", () => {
  const base = { paymentMethods: ["CREDIT_CARD"], paymentGuard: "CLEAR" as const, selectedMethod: "CREDIT_CARD" };
  assert.equal(canStartRecoveryAttempt(base), true);
  assert.equal(canStartRecoveryAttempt({ ...base, selectedMethod: "PIX" }), false);
  assert.equal(canStartRecoveryAttempt({ ...base, attemptStatus: "PAYMENT_UNKNOWN" }), false);
  assert.equal(canStartRecoveryAttempt({ ...base, attemptStatus: "ATTEMPT_LOOKUP_PENDING" }), false);
  assert.equal(canStartRecoveryAttempt({ ...base, attemptStatus: "PAYMENT_FAILED" }), true);
  assert.equal(canStartRecoveryAttempt({ ...base, paymentGuard: "REVIEW_REQUIRED" }), false);
});
