import assert from "node:assert/strict";
import { test } from "node:test";
import { findExactCrmCustomerNames, normalizeCrmCustomerName } from "../src/dashboard/crm/customer-name.ts";

test("customer name comparison ignores case and repeated whitespace without changing the stored name", () => {
  assert.equal(normalizeCrmCustomerName("  Guilherme   Tondatto "), "guilherme tondatto");
  const result = findExactCrmCustomerNames("Guilherme Tondatto", [
    { id: "one", displayName: "guilherme tondatto" },
    { id: "two", displayName: "Guilherme   Tondatto" },
    { id: "three", displayName: "Guilherme Tondatto Filho" },
  ]);
  assert.deepEqual(result.map((item) => item.id), ["one", "two"]);
});
