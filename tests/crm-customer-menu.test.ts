import assert from "node:assert/strict";
import { test } from "node:test";
import { placeCustomerMenu, toggleCustomerMenu } from "../src/dashboard/crm/customer-menu.ts";

test("opening another customer menu closes the previously open one", () => {
  assert.equal(toggleCustomerMenu(null, "customer-a"), "customer-a");
  assert.equal(toggleCustomerMenu("customer-a", "customer-b"), "customer-b");
  assert.equal(toggleCustomerMenu("customer-b", "customer-b"), null);
});

test("customer action menu flips above its trigger and stays inside the viewport", () => {
  const position = placeCustomerMenu(
    { top: 420, right: 300, bottom: 444, left: 268 },
    { width: 190, height: 112 },
    { width: 320, height: 500 },
  );
  assert.deepEqual(position, { top: 304, left: 110 });
});

test("customer action menu clamps to viewport edges when the anchor is near the right edge", () => {
  const position = placeCustomerMenu(
    { top: 20, right: 318, bottom: 44, left: 286 },
    { width: 190, height: 112 },
    { width: 320, height: 500 },
  );
  assert.deepEqual(position, { top: 48, left: 122 });
});
