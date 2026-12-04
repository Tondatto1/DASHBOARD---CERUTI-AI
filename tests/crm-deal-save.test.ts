import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeCrmDealPatch } from "../src/dashboard/crm/deal-save.ts";
import type { CrmDealRecord } from "../src/dashboard/crm/api.ts";

const previous = {
  deal: { id: "d1", title: "Antes", customerId: "c1", farmId: "f1", version: 3 },
  stage: { id: "s1", name: "Qualificados" },
  customer: { id: "c1", displayName: "Cliente antigo" },
  farm: { id: "f1", customerId: "c1", name: "Fazenda antiga" },
  tags: [{ id: "t1", name: "Soja", color: null }],
} as unknown as CrmDealRecord;

test("a confirmed deal patch replaces relations without retaining an incompatible farm", () => {
  const next = {
    deal: { id: "d1", title: "Depois", customerId: "c2", farmId: null, version: 4 },
    stage: { id: "s1", name: "Qualificados" },
    customer: { id: "c2", displayName: "Cliente novo" },
    farm: null,
  } as unknown as CrmDealRecord;
  const merged = mergeCrmDealPatch(previous, next);
  assert.equal(merged.customer?.id, "c2");
  assert.equal(merged.farm, null);
  assert.equal(merged.tags?.[0]?.id, "t1");
});

test("a patch response may retain unchanged related records when omitted", () => {
  const next = { ...previous, deal: { ...previous.deal, title: "Depois", version: 4 } } as CrmDealRecord;
  const merged = mergeCrmDealPatch(previous, next);
  assert.equal(merged.customer?.id, "c1");
  assert.equal(merged.farm?.id, "f1");
});
