import assert from "node:assert/strict";
import { test } from "node:test";
import { createCrmClient } from "../src/dashboard/crm/api.ts";

const originalFetch = globalThis.fetch;
test.afterEach(() => { globalThis.fetch = originalFetch; });

test("commercial metrics request sends the selected period and preserves the API envelope", async () => {
  let request: RequestInfo | URL | undefined;
  globalThis.fetch = (async (input) => {
    request = input;
    return Response.json({ ok: true, data: { closedInPeriod: { wonCount: 2, contractedRevenue: "2500.00" } } });
  }) as typeof fetch;
  const client = createCrmClient({ accessToken: "at_crm", organizationId: "org-session" });
  const metrics = await client.commercialMetrics({ from: "2026-11-01", to: "2026-12-01" });
  assert.equal(String(request), "/dashboard/crm/metrics/commercial?from=2026-11-01&to=2026-12-01");
  assert.deepEqual(metrics, { closedInPeriod: { wonCount: 2, contractedRevenue: "2500.00" } });
});

test("CRM client scopes every request to selected Dashboard organization and bearer session", async () => {
  let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  globalThis.fetch = (async (input, init) => {
    request = { input, init };
    return Response.json({ ok: true, data: { items: [], nextCursor: null } });
  }) as typeof fetch;
  const client = createCrmClient({ accessToken: "at_crm", organizationId: "org-session" });
  await client.listDeals({ limit: 25, q: "milho" });
  assert.equal(String(request?.input), "/dashboard/crm/deals?limit=25&q=milho");
  const headers = new Headers(request?.init?.headers);
  assert.equal(headers.get("authorization"), "Bearer at_crm");
  assert.equal(headers.get("x-organization-id"), "org-session");
  assert.equal(new URL(String(request?.input), "https://dashboard.test").searchParams.has("organizationId"), false);
});

test("CRM client preserves decimal strings and sends idempotency header for mutations", async () => {
  let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  globalThis.fetch = (async (input, init) => {
    request = { input, init };
    return Response.json({ ok: true, data: { deal: { id: "deal-1" } } }, { status: 201 });
  }) as typeof fetch;
  const client = createCrmClient({ accessToken: "at_crm", organizationId: "org-session", idempotencyKey: () => "crm-create-0001" });
  await client.createDeal({ pipelineId: "pipeline-1", stageId: "stage-1", title: "Safra", estimatedAmount: "123456.7800" });
  assert.deepEqual(JSON.parse(String(request?.init?.body)), {
    pipelineId: "pipeline-1", stageId: "stage-1", title: "Safra", estimatedAmount: "123456.7800",
  });
  assert.equal(new Headers(request?.init?.headers).get("idempotency-key"), "crm-create-0001");
});

test("CRM customer creation accepts a stable idempotency key for retrying an uncertain response", async () => {
  let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  globalThis.fetch = (async (input, init) => {
    request = { input, init };
    return Response.json({ ok: true, data: { id: "customer-1" } }, { status: 201 });
  }) as typeof fetch;
  const client = createCrmClient({ accessToken: "at_crm", organizationId: "org-session" });
  await client.createCustomer({ displayName: "Guilherme Tondatto" }, "crm-customer-create-1");
  assert.equal(String(request?.input), "/dashboard/crm/customers");
  assert.equal(new Headers(request?.init?.headers).get("idempotency-key"), "crm-customer-create-1");
});

test("CRM tag creation accepts a stable idempotency key and keeps the selected organization", async () => {
  let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  globalThis.fetch = (async (input, init) => {
    request = { input, init };
    return Response.json({ ok: true, data: { id: "tag-1", organizationId: "org-session", name: "Safra" } }, { status: 201 });
  }) as typeof fetch;
  const client = createCrmClient({ accessToken: "at_crm", organizationId: "org-session" });
  await client.createTag({ name: "Safra", color: "#00a83e" }, "crm-tag-create-1");
  assert.equal(String(request?.input), "/dashboard/crm/tags");
  assert.deepEqual(JSON.parse(String(request?.init?.body)), { name: "Safra", color: "#00a83e" });
  assert.equal(new Headers(request?.init?.headers).get("x-organization-id"), "org-session");
  assert.equal(new Headers(request?.init?.headers).get("idempotency-key"), "crm-tag-create-1");
});

test("CRM deal tag association is versioned and scoped to the deal tags route", async () => {
  let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  globalThis.fetch = (async (input, init) => {
    request = { input, init };
    return Response.json({ ok: true, data: {} });
  }) as typeof fetch;
  const client = createCrmClient({ accessToken: "at_crm", organizationId: "org-session", idempotencyKey: () => "crm-set-tags-1" });
  await client.setDealTags("deal/1", { tagIds: ["tag-1"], expectedVersion: 8 });
  assert.equal(String(request?.input), "/dashboard/crm/deals/deal%2F1/tags");
  assert.deepEqual(JSON.parse(String(request?.init?.body)), { tagIds: ["tag-1"], expectedVersion: 8 });
  assert.equal(new Headers(request?.init?.headers).get("x-organization-id"), "org-session");
  assert.equal(new Headers(request?.init?.headers).get("idempotency-key"), "crm-set-tags-1");
});

test("CRM farm creation stays scoped to the selected customer and accepts a stable retry key", async () => {
  let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  globalThis.fetch = (async (input, init) => {
    request = { input, init };
    return Response.json({ ok: true, data: { id: "farm-1", customerId: "customer/1", organizationId: "org-session", name: "Fazenda Norte" } }, { status: 201 });
  }) as typeof fetch;
  const client = createCrmClient({ accessToken: "at_crm", organizationId: "org-session" });
  await client.createFarm("customer/1", { name: "Fazenda Norte", municipality: "Rio Verde", state: "GO" }, "crm-farm-create-1");
  assert.equal(String(request?.input), "/dashboard/crm/customers/customer%2F1/farms");
  assert.deepEqual(JSON.parse(String(request?.init?.body)), { name: "Fazenda Norte", municipality: "Rio Verde", state: "GO" });
  assert.equal(new Headers(request?.init?.headers).get("x-organization-id"), "org-session");
  assert.equal(new Headers(request?.init?.headers).get("idempotency-key"), "crm-farm-create-1");
});

test("CRM deal creation accepts a stable idempotency key for retrying an uncertain response", async () => {
  let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  globalThis.fetch = (async (input, init) => {
    request = { input, init };
    return Response.json({ ok: true, data: { deal: { id: "deal-1" } } }, { status: 201 });
  }) as typeof fetch;
  const client = createCrmClient({ accessToken: "at_crm", organizationId: "org-session" });
  await client.createDeal({ title: "Safra", pipelineId: "p1", stageId: "s1" }, "crm-deal-create-1");
  assert.equal(new Headers(request?.init?.headers).get("idempotency-key"), "crm-deal-create-1");
});

test("CRM client rejects missing selected organization before making a request", async () => {
  let called = false;
  globalThis.fetch = (async () => { called = true; return Response.json({ ok: true, data: {} }); }) as typeof fetch;
  const client = createCrmClient({ accessToken: "at_crm", organizationId: " " });
  await assert.rejects(client.getPipeline(), (error: unknown) => {
    assert.equal((error as { code?: string }).code, "ORGANIZATION_SELECTION_REQUIRED");
    return true;
  });
  assert.equal(called, false);
});

test("CRM client retrieves a linked farm by ID within the selected organization", async () => {
  let path = "";
  globalThis.fetch = (async (input) => { path = String(input); return Response.json({ ok: true, data: { id: "farm-1", customerId: "customer-1", organizationId: "org-session" } }); }) as typeof fetch;
  const client = createCrmClient({ accessToken: "at_crm", organizationId: "org-session" });
  const farm = await client.getFarm("farm-1");
  assert.equal(path, "/dashboard/crm/farms/farm-1");
  assert.equal(farm.customerId, "customer-1");
});

test("CRM client preserves conflict status and code for optimistic concurrency UI", async () => {
  globalThis.fetch = (async () => Response.json({
    ok: false, error: { code: "CRM_VERSION_CONFLICT", message: "Atualizado por outra pessoa." },
  }, { status: 409 })) as typeof fetch;
  const client = createCrmClient({ accessToken: "at_crm", organizationId: "org-session" });
  await assert.rejects(client.listDeals(), (error: unknown) => {
    assert.equal((error as { status?: number }).status, 409);
    assert.equal((error as { code?: string }).code, "CRM_VERSION_CONFLICT");
    return true;
  });
});

test("customer lifecycle requests keep archived scope, expected versions, idempotency and organization", async () => {
  const requests: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];
  globalThis.fetch = (async (input, init) => {
    requests.push({ input, init });
    if (String(input).includes("possible-duplicates")) return Response.json({ ok: true, data: { items: [{ customer: { id: "match-1", displayName: "Boa Vista", ownerMembershipId: null, archivedAt: null }, matchedBy: ["document", "email"] }] } });
    return Response.json({ ok: true, data: { items: [], nextCursor: null } });
  }) as typeof fetch;
  let key = 0;
  const client = createCrmClient({ accessToken: "at_crm", organizationId: "org-selected", idempotencyKey: () => `lifecycle-${++key}` });
  await client.listCustomers({ limit: 25, q: "Boa Vista" });
  await client.listCustomers({ limit: 25, q: "Boa Vista", archived: true });
  const duplicateResult = await client.possibleCustomerDuplicates("customer/1", { includeArchived: true });
  await client.assignCustomerOwner("customer/1", { ownerMembershipId: null, expectedVersion: 4 });
  await client.archiveCustomer("customer/1", 5);
  await client.restoreCustomer("customer/1", 6);

  assert.equal(String(requests[0]?.input), "/dashboard/crm/customers?limit=25&q=Boa+Vista");
  assert.equal(String(requests[1]?.input), "/dashboard/crm/customers?limit=25&q=Boa+Vista&archived=true");
  assert.equal(String(requests[2]?.input), "/dashboard/crm/customers/customer%2F1/possible-duplicates?includeArchived=true");
  assert.equal(String(requests[3]?.input), "/dashboard/crm/customers/customer%2F1/owner");
  assert.equal(String(requests[4]?.input), "/dashboard/crm/customers/customer%2F1");
  assert.equal(String(requests[5]?.input), "/dashboard/crm/customers/customer%2F1/restore");
  assert.deepEqual(duplicateResult.items[0]?.matchedBy, ["document", "email"]);
  assert.deepEqual(JSON.parse(String(requests[3]?.init?.body)), { ownerMembershipId: null, expectedVersion: 4 });
  assert.deepEqual(JSON.parse(String(requests[4]?.init?.body)), { expectedVersion: 5 });
  assert.deepEqual(JSON.parse(String(requests[5]?.init?.body)), { expectedVersion: 6 });
  for (const request of requests.slice(3)) {
    const headers = new Headers(request.init?.headers);
    assert.equal(headers.get("x-organization-id"), "org-selected");
    assert.match(headers.get("idempotency-key") ?? "", /^lifecycle-/u);
  }
});

test("customer detail navigation loads the full authorized record from its detail route", async () => {
  let path = "";
  globalThis.fetch = (async (input) => {
    path = String(input);
    return Response.json({ ok: true, data: { id: "candidate/1", organizationId: "org-selected", displayName: "Aurora", notes: "API customer notes", version: 2 } });
  }) as typeof fetch;
  const client = createCrmClient({ accessToken: "at_crm", organizationId: "org-selected" });
  const record = await client.getCustomer("candidate/1");
  assert.equal(path, "/dashboard/crm/customers/candidate%2F1");
  assert.equal(record.displayName, "Aurora");
  assert.equal(record.notes, "API customer notes");
});

test("CRM client lists archived deals and sends owner administration commands with version and idempotency", async () => {
  const requests: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];
  globalThis.fetch = (async (input, init) => {
    requests.push({ input, init });
    return Response.json({ ok: true, data: { items: [], nextCursor: null } });
  }) as typeof fetch;
  let key = 0;
  const client = createCrmClient({ accessToken: "at_crm", organizationId: "org-session", idempotencyKey: () => `crm-key-${++key}` });
  await client.listDeals({ limit: 20, archived: true });
  await client.transferDeal("deal/1", { newOwnerMembershipId: "membership-2", expectedVersion: 7 });
  await client.createStage("pipeline-1", { name: "Expansão" });
  await client.updateStage("stage-1", { name: "Qualificação", expectedVersion: 3 });
  await client.reorderStages("pipeline-1", { stages: [{ id: "stage-1", expectedVersion: 4 }] });
  await client.deactivateStage("stage-1", { replacementStageId: "stage-2", expectedVersion: 5 });

  assert.equal(String(requests[0]?.input), "/dashboard/crm/deals?limit=20&archived=true");
  assert.equal(String(requests[1]?.input), "/dashboard/crm/deals/deal%2F1/transfer");
  assert.deepEqual(JSON.parse(String(requests[1]?.init?.body)), { newOwnerMembershipId: "membership-2", expectedVersion: 7 });
  assert.equal(new Headers(requests[1]?.init?.headers).get("idempotency-key"), "crm-key-1");
  assert.equal(String(requests[2]?.input), "/dashboard/crm/pipelines/pipeline-1/stages");
  assert.equal(String(requests[3]?.input), "/dashboard/crm/stages/stage-1");
  assert.equal(String(requests[4]?.input), "/dashboard/crm/pipelines/pipeline-1/stages/order");
  assert.equal(String(requests[5]?.input), "/dashboard/crm/stages/stage-1/deactivate");
  assert.ok(requests.slice(2).every(({ init }) => Boolean(new Headers(init?.headers).get("idempotency-key"))));
});

test("deal close, archive, and restore preserve the real API payloads, organization scope, version, and idempotency", async () => {
  const requests: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];
  globalThis.fetch = (async (input, init) => {
    requests.push({ input, init });
    return Response.json({ ok: true, data: { deal: { id: "deal-1" } } });
  }) as typeof fetch;
  let key = 0;
  const client = createCrmClient({ accessToken: "at_crm", organizationId: "org-selected", idempotencyKey: () => `deal-action-${++key}` });
  await client.closeDeal("deal-1", { outcome: "WON", actualAmount: "125000.2500", expectedVersion: 4 });
  await client.closeDeal("deal-2", { outcome: "LOST", lostReason: "Prazo incompatível", expectedVersion: 8 });
  await client.archiveDeal("deal-3", 9);
  await client.restoreDeal("deal-4", 10);

  assert.deepEqual(requests.map(({ input }) => String(input)), [
    "/dashboard/crm/deals/deal-1/close", "/dashboard/crm/deals/deal-2/close",
    "/dashboard/crm/deals/deal-3", "/dashboard/crm/deals/deal-4/restore",
  ]);
  assert.deepEqual(requests.map(({ init }) => JSON.parse(String(init?.body))), [
    { outcome: "WON", actualAmount: "125000.2500", expectedVersion: 4 },
    { outcome: "LOST", lostReason: "Prazo incompatível", expectedVersion: 8 },
    { expectedVersion: 9 }, { expectedVersion: 10 },
  ]);
  for (const { init } of requests) {
    const headers = new Headers(init?.headers);
    assert.equal(headers.get("x-organization-id"), "org-selected");
    assert.ok(headers.get("idempotency-key"));
  }
});

