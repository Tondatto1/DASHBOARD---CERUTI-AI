import assert from "node:assert/strict";
import { test } from "node:test";
import { enrichCrmDealsForSearch, loadCustomerDeals, matchesDealSearch } from "../src/dashboard/crm/customer-filter.ts";

test("customer filter reads every API page and matches the persisted customer ID", async () => {
  const cursors: Array<string | undefined> = [];
  const result = await loadCustomerDeals(async (cursor) => {
    cursors.push(cursor);
    return cursor ? { items: [{ deal: { customerId: "c2" } }, { deal: { customerId: "c1" } }], nextCursor: null } : { items: [{ deal: { customerId: "c1" } }], nextCursor: "next" };
  }, "c1");
  assert.deepEqual(cursors, [undefined, "next"]);
  assert.equal(result.items.length, 2);
  assert.equal(result.nextCursor, null);
});

test("customer filter fails safely when the backend repeats a cursor", async () => {
  await assert.rejects(loadCustomerDeals(async () => ({ items: [], nextCursor: "same" }), "c1"), /paginação/i);
});

test("CRM search matches real linked fields without relying on title-only API q", () => {
  const record = { deal: { title: "Safra", customerId: "c1" }, customer: { displayName: "Produtor Almeida" }, farm: { name: "Fazenda Norte", municipality: "Campinas", state: "SP" }, tags: [{ name: "Biológicos" }] };
  for (const query of ["safra", "almeida", "fazenda", "campinas", "biológicos", "ana"]) assert.equal(matchesDealSearch(record, query, "Ana Oliveira"), true);
  assert.equal(matchesDealSearch(record, "inexistente", "Ana Oliveira"), false);
  assert.equal(matchesDealSearch(record, "", ""), true);
});

test("search-only pagination retains every item before local matching", async () => {
  const result = await loadCustomerDeals(async (cursor) => cursor ? { items: [{ deal: { customerId: "c2" } }], nextCursor: null } : { items: [{ deal: { customerId: "c1" } }], nextCursor: "next" }, "");
  assert.equal(result.items.length, 2);
});

test("active CRM search loads detail fields once per deal version", async () => {
  const records = [{ deal: { id: "d1", version: 2, title: "Safra", customerId: "c1" } }];
  const cache = new Map();
  let reads = 0;
  const detail = async () => { reads++; return { ...records[0], farm: { name: "Fazenda Norte", municipality: "Campinas" }, tags: [{ name: "Biológicos" }] }; };
  const first = await enrichCrmDealsForSearch(records, detail, cache);
  assert.equal(matchesDealSearch(first[0], "Campinas", ""), true);
  await enrichCrmDealsForSearch(records, detail, cache);
  assert.equal(reads, 1);
});
