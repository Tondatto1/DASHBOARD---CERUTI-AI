import assert from "node:assert/strict";
import { test } from "node:test";
import { getCrmCustomerDraftIntent } from "../src/dashboard/crm/customer-draft.ts";

test("a typed but unselected customer is an unresolved draft, never an empty customer", () => {
  assert.deepEqual(getCrmCustomerDraftIntent("  Guilherme   Tondatto ", ""), {
    kind: "unresolved",
    displayName: "Guilherme Tondatto",
  });
});

test("a selected customer is represented by its persisted ID", () => {
  assert.deepEqual(getCrmCustomerDraftIntent("Guilherme Tondatto", "customer-42"), {
    kind: "selected",
    customerId: "customer-42",
  });
});

test("an empty customer query remains optional", () => {
  assert.deepEqual(getCrmCustomerDraftIntent("   ", ""), { kind: "empty" });
});
