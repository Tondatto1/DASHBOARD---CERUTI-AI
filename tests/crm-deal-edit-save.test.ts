import assert from "node:assert/strict";
import { test } from "node:test";
import { saveCrmDealEdit } from "../src/dashboard/crm/deal-edit-save.ts";
import type { CrmDealRecord, CrmTag } from "../src/dashboard/crm/api.ts";

test("a partial tag failure can be retried without repeating a confirmed deal patch", async () => {
  const initial = { deal: { id: "d1", version: 4, title: "Before" }, tags: [{ id: "t1" }] } as unknown as CrmDealRecord;
  let patchCalls = 0;
  let tagCalls = 0;
  const first = await saveCrmDealEdit({
    record: initial,
    changes: { title: "After" },
    tagIds: ["t2"],
    tagIdsAtStart: ["t1"],
    tags: [{ id: "t1" }, { id: "t2" }] as CrmTag[],
    patch: async (record, body) => { patchCalls++; assert.equal(record.deal.version, 4); assert.deepEqual(body, { title: "After", expectedVersion: 4 }); return { ...record, deal: { ...record.deal, ...body, version: 5 } }; },
    setTags: async (_id, body) => { tagCalls++; assert.equal(body.expectedVersion, 5); throw new Error("temporary tags failure"); },
  });

  assert.equal(first.ok, false);
  assert.equal(first.fieldsSaved, true);
  assert.equal(first.tagsSaved, false);
  assert.equal(first.record.deal.version, 5);
  assert.equal(first.record.deal.title, "After");

  const retry = await saveCrmDealEdit({
    record: first.record,
    changes: {},
    tagIds: ["t2"],
    tagIdsAtStart: ["t1"],
    tags: [{ id: "t1" }, { id: "t2" }] as CrmTag[],
    patch: async () => { patchCalls++; throw new Error("should not patch twice"); },
    setTags: async (_id, body) => { tagCalls++; assert.equal(body.expectedVersion, 5); return { version: 6 }; },
  });

  assert.equal(retry.ok, true);
  assert.equal(retry.record.deal.version, 6);
  assert.equal(patchCalls, 1);
  assert.equal(tagCalls, 2);
});

test("opening an unchanged edit performs no write", async () => {
  let writes = 0;
  const result = await saveCrmDealEdit({
    record: { deal: { id: "d1", version: 2 }, tags: [{ id: "t1" }] } as unknown as CrmDealRecord,
    changes: {}, tagIds: ["t1"], tagIdsAtStart: ["t1"], tags: [{ id: "t1" }] as CrmTag[],
    patch: async () => { writes++; throw new Error("unexpected patch"); },
    setTags: async () => { writes++; throw new Error("unexpected tag write"); },
  });
  assert.equal(result.ok, true);
  assert.equal(writes, 0);
});

test("uncertain tag request failure can carry a refreshed record for version reconciliation", async () => {
  const initial = { deal: { id: "d1", version: 4 }, tags: [{ id: "t1" }] } as unknown as CrmDealRecord;
  const refreshed = { deal: { id: "d1", version: 5 }, tags: [{ id: "t2" }] } as unknown as CrmDealRecord;
  const error = Object.assign(new Error("version conflict"), { latestRecord: refreshed });
  const result = await saveCrmDealEdit({
    record: initial, changes: {}, tagIds: ["t3"], tagIdsAtStart: ["t1"], tags: [] as CrmTag[],
    patch: async () => { throw new Error("unexpected patch"); },
    setTags: async () => { throw error; },
  });
  assert.equal(result.ok, false);
  assert.equal(result.record.deal.version, 5);
  assert.deepEqual(result.record.tags?.map((tag) => tag.id), ["t2"]);
});
