import assert from "node:assert/strict";
import { test } from "node:test";
import { createCrmClient } from "../src/dashboard/crm/api.ts";

const interaction = {
  id: "i1", organizationId: "org1", dealId: "deal/1", authorMembershipId: "m1",
  author: { membershipId: "m1", userId: "u1", name: "Ana Silva" }, type: "OFFER_MADE",
  title: "Oferta Nutri 200", content: "Apresentei o produto.", productName: "Nutri 200",
  occurredAt: "2026-11-19T14:46:00Z", createdAt: "2026-11-19T14:46:02Z",
};

test("lists interactions through the Dashboard proxy with server filters and opaque cursor", async () => {
  const previousFetch = globalThis.fetch;
  let calledUrl = "";
  let calledInit: RequestInit | undefined;
  globalThis.fetch = async (input, init) => {
    calledUrl = String(input);
    calledInit = init;
    return Response.json({ ok: true, data: { items: [interaction], nextCursor: "opaque/next" } });
  };
  try {
    const client = createCrmClient({ accessToken: "token", organizationId: "org1" });
    const page = await client.listDealInteractions("deal/1", { type: "OFFER_MADE", from: "2026-11-01T00:00:00Z", to: "2026-12-01T00:00:00Z", cursor: "opaque/prev", limit: 40 });
    const url = new URL(calledUrl, "https://dashboard.test");
    assert.equal(url.pathname, "/dashboard/crm/deals/deal%2F1/interactions");
    assert.deepEqual(Object.fromEntries(url.searchParams), { type: "OFFER_MADE", from: "2026-11-01T00:00:00Z", to: "2026-12-01T00:00:00Z", cursor: "opaque/prev", limit: "40" });
    assert.equal(new Headers(calledInit?.headers).get("x-organization-id"), "org1");
    assert.equal(new Headers(calledInit?.headers).get("authorization"), "Bearer token");
    assert.deepEqual(page.items, [interaction]);
    assert.equal(page.nextCursor, "opaque/next");
  } finally { globalThis.fetch = previousFetch; }
});

test("creates an interaction with the caller's stable idempotency key and unwraps persisted evidence", async () => {
  const previousFetch = globalThis.fetch;
  const requests: Array<{ url: string; init?: RequestInit }> = [];
  globalThis.fetch = async (input, init) => {
    requests.push({ url: String(input), init });
    return Response.json({ ok: true, data: { result: interaction, replayed: requests.length > 1 } }, { status: requests.length > 1 ? 200 : 201 });
  };
  try {
    const client = createCrmClient({ accessToken: "token", organizationId: "org1" });
    const body = { type: "OFFER_MADE" as const, content: "Apresentei o produto.", title: "Oferta Nutri 200", productName: "Nutri 200", occurredAt: "2026-11-19T14:46:00Z" };
    const first = await client.createDealInteraction("deal/1", body, "interaction-attempt-123");
    const retry = await client.createDealInteraction("deal/1", body, "interaction-attempt-123");
    assert.equal(requests[0]?.url, "/dashboard/crm/deals/deal%2F1/interactions");
    assert.equal(new Headers(requests[0]?.init?.headers).get("idempotency-key"), "interaction-attempt-123");
    assert.equal(new Headers(requests[1]?.init?.headers).get("idempotency-key"), "interaction-attempt-123");
    assert.deepEqual(JSON.parse(String(requests[0]?.init?.body)), body);
    assert.equal(first.result.id, "i1");
    assert.equal(first.replayed, false);
    assert.equal(retry.result.id, "i1");
    assert.equal(retry.replayed, true);
  } finally { globalThis.fetch = previousFetch; }
});

test("fetches one interaction from the public Dashboard endpoint", async () => {
  const previousFetch = globalThis.fetch;
  let calledUrl = "";
  globalThis.fetch = async (input) => { calledUrl = String(input); return Response.json({ ok: true, data: interaction }); };
  try {
    const client = createCrmClient({ accessToken: "token", organizationId: "org1" });
    assert.equal((await client.getDealInteraction("deal/1", "interaction/1")).id, "i1");
    assert.equal(calledUrl, "/dashboard/crm/deals/deal%2F1/interactions/interaction%2F1");
  } finally { globalThis.fetch = previousFetch; }
});
