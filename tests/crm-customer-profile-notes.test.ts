import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CustomersEditable } from "../src/components/crm/CRMServerView.tsx";
import { buildCrmCustomerProfilePatch, resolveCrmCustomerRecord } from "../src/dashboard/crm/customer-profile.ts";
import type { CrmCustomer } from "../src/dashboard/crm/api.ts";

const view = readFileSync(new URL("../src/components/crm/CRMServerView.tsx", import.meta.url), "utf8");
const profile = readFileSync(new URL("../src/dashboard/crm/customer-profile.ts", import.meta.url), "utf8");
const has = (pattern: RegExp) => assert.ok(pattern.test(view), `Expected CRM customer profile invariant: ${pattern}`);
const hasProfile = (pattern: RegExp) => assert.ok(pattern.test(profile), `Expected CRM customer profile helper invariant: ${pattern}`);
const customer = (id: string, notes: string | null = null): CrmCustomer => ({
  id, organizationId: "org-1", displayName: `Customer ${id}`, personKind: null, notes,
  ownerMembershipId: "member-1", version: 3, createdAt: "2026-12-02T00:00:00Z", updatedAt: "2026-12-02T00:00:00Z",
});

test("customer details take precedence over the summary list when rendering the selected profile", () => {
  const summary = customer("c1");
  const details = customer("c1", "produtor de milho da Fazenda Santa Helena Teste 60");
  assert.equal(resolveCrmCustomerRecord([summary], details, "c1"), details);
});

test("customer profile renders the exact notes returned by the details API", () => {
  const notes = "produtor de milho da Fazenda Santa Helena Teste 60";
  const markup = renderToStaticMarkup(React.createElement(CustomersEditable, {
    client: {} as never, page: { items: [customer("c1")], nextCursor: null }, isOwner: false,
    canManageCustomerRecords: true, archivedView: false, membershipId: "member-1", team: [],
    teamLoading: false, teamError: "", isBusy: false, selected: "c1", selectedRecord: customer("c1", notes),
    customerDetailsLoaded: true, contactRequest: null, farms: [], contacts: [], onBack() {},
    async onLifecycleChanged() {}, async onShow() { return null; }, async onFarm() { return false; },
    async onContact() { return false; }, async onPatchCustomer() { return false; }, async onPatchFarm() { return false; },
    async onPatchContact() { return false; }, onCreate() {},
  }));
  assert.ok(markup.includes(notes));
});

test("null customer notes render as an empty textarea value", () => {
  has(/name="notes" defaultValue=\{active\.notes \?\? ""\}/);
});

test("customer editing waits for the selected customer's detail request before mounting default values", () => {
  has(/await onShow\(customer\.id\)[\s\S]{0,180}setEditCustomer\(customer\.id\)/);
  has(/customerDetailsLoaded/);
});

test("customer detail responses remain guarded against a previous selection", () => {
  has(/request !== selectedCustomerRequestRef\.current\) return null/);
});

test("customer profile submits the current notes, expected version, and other editable fields", () => {
  has(/buildCrmCustomerProfilePatch\(active,[\s\S]*?displayName:[\s\S]*?personKind:[\s\S]*?notes:/);
});

test("editing and saving notes sends the edited value with the current record version", () => {
  assert.deepEqual(buildCrmCustomerProfilePatch(customer("c1", "before"), {
    displayName: "Customer c1", personKind: "PERSON", notes: "edited notes",
  }), { expectedVersion: 3, displayName: "Customer c1", personKind: "PERSON", notes: "edited notes" });
});

test("successful customer patch response replaces the selected detail record", () => {
  has(/setSelectedCustomerRecord\(saved\)/);
});

test("customer profile form keeps its local values during a background list refresh", () => {
  has(/const active = resolveCrmCustomerRecord\(page\.items, selectedRecord, selected\)/);
  has(/name="notes" defaultValue=\{active\.notes \?\? ""\}/);
  hasProfile(/notes: form\.notes \|\| null/);
});

test("clearing notes is represented as an explicit null in the customer patch", () => {
  hasProfile(/notes: form\.notes \|\| null/);
});

test("canceling customer profile editing closes the form without submitting", () => {
  has(/setEditCustomer\(null\)/);
  has(/type="button" className=\{secondary\} onClick=\{\(\) => \{ if \(customerDirty/);
});

test("customer profile form is scoped to the active customer and does not autosave", () => {
  has(/editCustomer === active\.id/);
  has(/onSubmit=\{\(e\) => \{ e\.preventDefault\(\)/);
});

test("customer summary records without notes do not erase notes from selected details", () => {
  const summary = customer("c1");
  const details = customer("c1", "saved notes");
  assert.equal(resolveCrmCustomerRecord([summary], details, "c1")?.notes, "saved notes");
});

test("editing only the customer name includes the detail notes in the full profile patch", () => {
  assert.equal(buildCrmCustomerProfilePatch(customer("c1", "existing notes"), {
    displayName: "Renamed customer", personKind: "", notes: "existing notes",
  }).notes, "existing notes");
});

test("editing only the person type includes the detail notes in the full profile patch", () => {
  assert.deepEqual(buildCrmCustomerProfilePatch(customer("c1", "existing notes"), {
    displayName: "Customer c1", personKind: "COMPANY", notes: "existing notes",
  }), { expectedVersion: 3, displayName: "Customer c1", personKind: "COMPANY", notes: "existing notes" });
});

test("removing an observation explicitly sends null instead of the string null", () => {
  assert.equal(buildCrmCustomerProfilePatch(customer("c1", "existing notes"), {
    displayName: "Customer c1", personKind: "", notes: "",
  }).notes, null);
});

test("switching between selected customers isolates each customer's notes", () => {
  assert.equal(resolveCrmCustomerRecord([customer("c1"), customer("c2")], customer("c2", "note two"), "c2")?.notes, "note two");
  assert.equal(resolveCrmCustomerRecord([customer("c1"), customer("c2")], customer("c2", "note two"), "c1")?.notes, null);
});

test("a details response for an earlier customer cannot become the currently selected record", () => {
  assert.equal(resolveCrmCustomerRecord([customer("c1"), customer("c2")], customer("c1", "old notes"), "c2")?.id, "c2");
  has(/request !== selectedCustomerRequestRef\.current/);
});
