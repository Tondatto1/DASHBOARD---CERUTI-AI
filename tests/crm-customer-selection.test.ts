import assert from "node:assert/strict";
import { test } from "node:test";
import { selectDealCustomer } from "../src/dashboard/crm/customer-selection.ts";

test("changing the linked customer clears only an incompatible farm", () => {
  assert.deepEqual(selectDealCustomer("c1", "f1", "c1"), { customerId: "c1", farmId: "f1", needsFarmSelection: false });
  assert.deepEqual(selectDealCustomer("c1", "f1", "c2"), { customerId: "c2", farmId: "", needsFarmSelection: true });
  assert.deepEqual(selectDealCustomer("c1", "", "c2"), { customerId: "c2", farmId: "", needsFarmSelection: false });
});
