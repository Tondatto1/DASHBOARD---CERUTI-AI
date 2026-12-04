import assert from "node:assert/strict";
import { test } from "node:test";

import { recoveryAttemptMessage } from "../src/dashboard/recovery-presentation.ts";

const base = { id: "attempt-1", status: "PAYMENT_PENDING", paymentStatus: "PENDING", projectionStatus: "NOT_STARTED", accessRestored: false };

test("payment pending explains that payment confirmation is still required", () => {
  assert.equal(recoveryAttemptMessage(base).title, "Pagamento pendente");
});

test("confirmed payment with pending projection does not claim access restoration", () => {
  const message = recoveryAttemptMessage({ ...base, status: "PROJECTION_PENDING", paymentStatus: "CONFIRMED", projectionStatus: "PENDING" });
  assert.equal(message.title, "Pagamento confirmado; atualização pendente");
  assert.match(message.message, /será liberado depois/u);
});

test("capacity and general resolution states require human follow-up", () => {
  assert.equal(recoveryAttemptMessage({ ...base, status: "CAPACITY_RESOLUTION_REQUIRED" }).kind, "attention");
  assert.equal(recoveryAttemptMessage({ ...base, status: "RESOLUTION_REQUIRED" }).kind, "attention");
});

test("access restoration requires API confirmation and completed projection", () => {
  assert.notEqual(recoveryAttemptMessage({ ...base, status: "ACCESS_RESTORED", accessRestored: false, projectionStatus: "PENDING" }).kind, "success");
  assert.equal(recoveryAttemptMessage({ ...base, status: "ACCESS_RESTORED", accessRestored: true, paymentStatus: "CONFIRMED", projectionStatus: "COMPLETED" }).kind, "pending");
  assert.match(recoveryAttemptMessage({ ...base, status: "ACCESS_RESTORED", accessRestored: true, paymentStatus: "CONFIRMED", projectionStatus: "COMPLETED" }).message, /confirmar/u);
});

test("unknown payment remains pending and warns against duplicate attempts", () => {
  assert.match(recoveryAttemptMessage({ ...base, status: "PAYMENT_UNKNOWN", paymentStatus: "UNKNOWN" }).message, /não inicie outra cobrança/u);
});
