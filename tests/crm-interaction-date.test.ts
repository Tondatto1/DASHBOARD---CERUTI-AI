import assert from "node:assert/strict";
import { test } from "node:test";
import { formatCrmInteractionDate } from "../src/dashboard/crm/interaction-date.ts";

test("missing and malformed interaction dates never become the Unix epoch or Invalid Date", () => {
  for (const value of [null, undefined, "", "   ", 0, "0", "not-a-date"]) {
    const formatted = formatCrmInteractionDate(value, "UTC");
    assert.notEqual(formatted, "Invalid Date");
    assert.doesNotMatch(formatted, /1969|1970/u);
  }
  assert.equal(formatCrmInteractionDate(null), "Data não informada");
  assert.equal(formatCrmInteractionDate("not-a-date"), "Data não disponível");
});

test("civil interaction dates keep their calendar day and valid timestamps keep time formatting", () => {
  assert.equal(formatCrmInteractionDate("2026-11-19", "UTC"), "19 de nov. de 2026");
  assert.equal(formatCrmInteractionDate("2026-11-19T12:30:00Z", "UTC"), "19 de nov. de 2026, 12:30");
});
