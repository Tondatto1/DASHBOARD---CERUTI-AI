import assert from "node:assert/strict";
import { test } from "node:test";
import { BRAZILIAN_STATES, normalizeBrazilianState } from "../src/dashboard/crm/brazilian-states.ts";

test("farm state catalog contains all 27 Brazilian federative units and validates optional values", () => {
  assert.equal(BRAZILIAN_STATES.length, 27);
  assert.equal(normalizeBrazilianState("sp"), "SP");
  assert.equal(normalizeBrazilianState("São Paulo"), null);
  assert.equal(normalizeBrazilianState(""), null);
});
