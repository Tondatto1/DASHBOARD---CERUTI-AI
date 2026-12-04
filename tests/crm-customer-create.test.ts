import assert from "node:assert/strict";
import { test } from "node:test";
import { createCrmCustomerIdempotently } from "../src/dashboard/crm/customer-create.ts";

const customer = (id: string, displayName = "Alfredo") => ({ id, organizationId: "org-1", displayName, personKind: null, version: 1, createdAt: "2026-11-04T12:00:00Z", updatedAt: "2026-11-04T12:00:00Z" });

test("a successful customer create is cached and reused after a deal retry", async () => {
  const keys = new Map<string, string>();
  const saved = new Map<string, ReturnType<typeof customer>>();
  let calls = 0;
  const options = { keys, saved, keyFactory: () => "customer-key-1", create: async () => { calls++; return customer("c1"); } };
  const first = await createCrmCustomerIdempotently("Alfredo", options);
  const retry = await createCrmCustomerIdempotently("Alfredo", options);
  assert.equal(first.customer.id, "c1");
  assert.equal(retry.customer.id, "c1");
  assert.equal(calls, 1);
});

test("an uncertain customer failure retries with the same idempotency key", async () => {
  const keys = new Map<string, string>();
  const requestNames = new Map<string, string>();
  const saved = new Map<string, ReturnType<typeof customer>>();
  const sentRequests: Array<{ name: string; key: string }> = [];
  let calls = 0;
  const options = {
    keys, requestNames, saved, keyFactory: () => "customer-key-1",
    create: async (name: string, key: string) => { sentRequests.push({ name, key }); calls++; if (calls === 1) throw new Error("connection lost after request"); return customer("c1"); },
  };
  await assert.rejects(() => createCrmCustomerIdempotently("Alfredo", options), /connection lost/u);
  const retry = await createCrmCustomerIdempotently("  alFredo  ", options);
  assert.deepEqual(sentRequests, [
    { name: "Alfredo", key: "customer-key-1" },
    { name: "Alfredo", key: "customer-key-1" },
  ]);
  assert.equal(retry.customer.id, "c1");
});

test("an explicitly confirmed homonym gets a new idempotency key", async () => {
  const keys = new Map<string, string>();
  const saved = new Map<string, ReturnType<typeof customer>>();
  let keyNumber = 0;
  const options = { keys, saved, keyFactory: () => `customer-key-${++keyNumber}`, create: async (_name: string, key: string) => customer(key) };
  await createCrmCustomerIdempotently("Alfredo", options);
  const homonym = await createCrmCustomerIdempotently("Alfredo", { ...options, forceNew: true });
  assert.equal(homonym.customer.id, "customer-key-2");
  assert.equal(keyNumber, 2);
});
