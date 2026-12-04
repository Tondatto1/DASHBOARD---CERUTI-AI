import assert from "node:assert/strict";
import { test } from "node:test";
import { averageMoneyUnits, filterExecutiveDeals } from "../src/dashboard/crm/executive.ts";

test("executive priority views include urgent deals in high priority and keep medium mapped to NORMAL", () => {
  const records = [
    { deal: { priority: "HIGH", outcome: "OPEN", archivedAt: null } },
    { deal: { priority: "URGENT", outcome: "OPEN", archivedAt: null } },
    { deal: { priority: "NORMAL", outcome: "OPEN", archivedAt: null } },
    { deal: { priority: "LOW", outcome: "OPEN", archivedAt: null } },
    { deal: { priority: "HIGH", outcome: "WON", archivedAt: null } },
  ] as never[];
  assert.equal(filterExecutiveDeals(records, "ALL").length, 4);
  assert.equal(filterExecutiveDeals(records, "HIGH").length, 2);
  assert.equal(filterExecutiveDeals(records, "MEDIUM").length, 1);
});

test("executive ticket averages keep four decimal places with deterministic decimal rounding", () => {
  assert.equal(averageMoneyUnits([10_000n, 10_001n]), 10_001n);
  assert.equal(averageMoneyUnits([]), null);
});
