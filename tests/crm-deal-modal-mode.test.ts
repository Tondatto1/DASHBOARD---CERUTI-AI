import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveCrmDealModalMode } from "../src/dashboard/crm/deal-modal-mode.ts";

test("a refresh of the selected deal preserves edit mode", () => {
  assert.equal(resolveCrmDealModalMode("deal-1", "edit", "deal-1"), "edit");
});

test("selecting a different deal starts in view mode", () => {
  assert.equal(resolveCrmDealModalMode("deal-1", "edit", "deal-2"), "view");
});

test("opening a deal directly from the list can explicitly start in edit mode", () => {
  assert.equal(resolveCrmDealModalMode(null, "view", "deal-1", "edit"), "edit");
});
