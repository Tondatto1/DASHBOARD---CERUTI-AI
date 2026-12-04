import assert from "node:assert/strict";
import { test } from "node:test";
import { canArchiveDeal, canCloseDeal, canRestoreDeal } from "../src/dashboard/crm/deal-permissions.ts";

const ownOpen = { outcome: "OPEN" as const, archivedAt: null, ownerMembershipId: "member-seller" };
const otherOpen = { ...ownOpen, ownerMembershipId: "member-other" };
const ownArchivedWon = { ...ownOpen, outcome: "WON" as const, archivedAt: "2026-11-01T12:00:00Z" };
const ownArchivedLost = { ...ownOpen, outcome: "LOST" as const, archivedAt: "2026-11-01T12:00:00Z" };

test("SELLER lifecycle permissions use the authenticated membership, not the user id", () => {
  assert.equal(canCloseDeal(ownOpen, false, "member-seller"), true);
  assert.equal(canArchiveDeal(ownOpen, false, "member-seller"), true);
  assert.equal(canRestoreDeal(ownArchivedWon, false, "member-seller"), true);
  assert.equal(canCloseDeal(otherOpen, false, "member-seller"), false);
  assert.equal(canArchiveDeal(otherOpen, false, "member-seller"), false);
  assert.equal(canRestoreDeal({ ...ownArchivedWon, ownerMembershipId: "member-other" }, false, "member-seller"), false);
});

test("OWNER lifecycle permissions span the selected organization while state rules remain enforced", () => {
  assert.equal(canCloseDeal(otherOpen, true, "member-owner"), true);
  assert.equal(canArchiveDeal(otherOpen, true, "member-owner"), true);
  assert.equal(canRestoreDeal(ownArchivedWon, true, "member-owner"), true);
  assert.equal(canCloseDeal({ ...ownOpen, outcome: "WON" }, true, "member-owner"), false);
  assert.equal(canCloseDeal({ ...ownOpen, archivedAt: "2026-11-01T12:00:00Z" }, true, "member-owner"), false);
  assert.equal(canArchiveDeal(ownArchivedLost, true, "member-owner"), false);
  assert.equal(canRestoreDeal(ownOpen, true, "member-owner"), false);
});

test("restoring WON and LOST only clears archive state and preserves each outcome", () => {
  for (const deal of [ownArchivedWon, ownArchivedLost]) {
    assert.equal(canRestoreDeal(deal, false, "member-seller"), true);
    assert.equal(deal.outcome, deal === ownArchivedWon ? "WON" : "LOST");
  }
});
