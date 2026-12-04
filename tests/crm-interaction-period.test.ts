import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveCrmInteractionPeriod } from "../src/dashboard/crm/interaction-period.ts";

test("all time leaves the API period filters unset", () => {
  assert.deepEqual(resolveCrmInteractionPeriod("all", { from: "", to: "" }, new Date(2026, 10, 19)), { query: {} });
});

test("last seven days includes seven local calendar days through today's end", () => {
  const result = resolveCrmInteractionPeriod("last7", { from: "", to: "" }, new Date(2026, 10, 19, 8, 30));
  assert.equal(result.query.from, new Date(2026, 10, 13, 0, 0, 0, 0).toISOString());
  assert.equal(result.query.to, new Date(2026, 10, 19, 23, 59, 59, 999).toISOString());
});

test("last thirty days uses local midnight boundaries and handles month changes", () => {
  const result = resolveCrmInteractionPeriod("last30", { from: "", to: "" }, new Date(2026, 10, 2, 14, 0));
  assert.equal(result.query.from, new Date(2026, 9, 4, 0, 0, 0, 0).toISOString());
  assert.equal(result.query.to, new Date(2026, 10, 2, 23, 59, 59, 999).toISOString());
});

test("custom period includes both selected local dates and rejects missing or reversed dates", () => {
  const result = resolveCrmInteractionPeriod("custom", { from: "2026-11-02", to: "2026-11-04" }, new Date(2026, 10, 19));
  assert.equal(result.query.from, new Date(2026, 10, 2, 0, 0, 0, 0).toISOString());
  assert.equal(result.query.to, new Date(2026, 10, 4, 23, 59, 59, 999).toISOString());
  assert.match(resolveCrmInteractionPeriod("custom", { from: "", to: "2026-11-04" }).error ?? "", /informe as duas datas/i);
  assert.match(resolveCrmInteractionPeriod("custom", { from: "2026-11-05", to: "2026-11-04" }).error ?? "", /anterior/i);
  assert.match(resolveCrmInteractionPeriod("custom", { from: "2026-02-30", to: "2026-03-02" }).error ?? "", /válida/i);
});
