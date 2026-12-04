import assert from "node:assert/strict";
import { test } from "node:test";
import { formatCrmDate, parseCrmDate } from "../src/dashboard/crm/date.ts";

test("CRM date input converts Brazilian calendar dates to API date-only values", () => {
  assert.equal(parseCrmDate("29/02/2028"), "2028-02-29");
  assert.equal(parseCrmDate(""), null);
  assert.equal(formatCrmDate("2028-02-29"), "29/02/2028");
});

test("CRM date input rejects impossible days without timezone conversion", () => {
  assert.throws(() => parseCrmDate("29/02/2027"));
  assert.throws(() => parseCrmDate("31/04/2028"));
  assert.throws(() => parseCrmDate("2028-04-30"));
});
