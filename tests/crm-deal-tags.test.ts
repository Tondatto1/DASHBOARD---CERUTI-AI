import assert from "node:assert/strict";
import { test } from "node:test";
import { buildCrmDealTagIds, withCrmDealTags } from "../src/dashboard/crm/deal-tags.ts";

test("new deal tag IDs are unique and are part of the atomic API payload", () => {
  const tagIds = buildCrmDealTagIds(["tag-a", "tag-b", "tag-a", ""]);
  assert.deepEqual(tagIds, ["tag-a", "tag-b"]);
  assert.deepEqual(withCrmDealTags({ title: "Safra" }, tagIds), { title: "Safra", tagIds: ["tag-a", "tag-b"] });
});

test("removing all tags sends an explicit empty list instead of omitting the field", () => {
  assert.deepEqual(withCrmDealTags({ title: "Safra" }, []), { title: "Safra", tagIds: [] });
});
