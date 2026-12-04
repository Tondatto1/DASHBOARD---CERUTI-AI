import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { CRMCustomerDuplicateMatches, CRMCustomerLifecyclePanel, customerLifecycleErrorMessage } from "../src/components/crm/CRMCustomerLifecyclePanel.tsx";
import { CRMCustomerOwnerCombobox } from "../src/components/crm/CRMCustomerOwnerCombobox.tsx";
import { createCrmClient, type CrmCustomer } from "../src/dashboard/crm/api.ts";
import { ApiError } from "../src/auth/api.ts";

const customer: CrmCustomer = {
  id: "customer-1", organizationId: "org-1", displayName: "Fazenda Aurora", personKind: "COMPANY",
  ownerMembershipId: "membership-1", archivedAt: null, version: 3,
  createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-02T00:00:00Z",
};
const lifecycleSource = readFileSync(new URL("../src/components/crm/CRMCustomerLifecyclePanel.tsx", import.meta.url), "utf8");

test("customer archive confirmation is rendered through the viewport portal", () => {
  assert.match(lifecycleSource, /<CRMPortal>[\s\S]*?fixed inset-0[\s\S]*?items-center justify-center[\s\S]*?role="dialog" aria-modal="true"/u);
});

test("customer lifecycle panel exposes assignment and archive actions only to OWNER", () => {
  const client = createCrmClient({ accessToken: "token", organizationId: "org-1" });
  const props = { customer, client, archivedView: false, team: [], async onChanged() {}, onOpenCustomer() {} };
  const ownerHtml = renderToStaticMarkup(React.createElement(CRMCustomerLifecyclePanel, { ...props, isOwner: true }));
  const sellerHtml = renderToStaticMarkup(React.createElement(CRMCustomerLifecyclePanel, { ...props, isOwner: false }));
  assert.match(ownerHtml, /Atribuir respons.ve/u);
  assert.match(ownerHtml, /Arquivar cliente/u);
  assert.doesNotMatch(sellerHtml, /Atribuir respons.ve|Arquivar cliente|Restaurar cliente/u);
});

test("archived customer lifecycle panel offers restoration without permanent deletion", () => {
  const client = createCrmClient({ accessToken: "token", organizationId: "org-1" });
  const html = renderToStaticMarkup(React.createElement(CRMCustomerLifecyclePanel, {
    customer: { ...customer, archivedAt: "2026-11-04T00:00:00Z" }, client, isOwner: true,
    archivedView: true, team: [], async onChanged() {}, onOpenCustomer() {},
  }));
  assert.match(html, /Cliente arquivado/u);
  assert.match(html, /Restaurar cliente/u);
  assert.doesNotMatch(html, /Excluir permanentemente/u);
});

test("archive conflict lists open deals without presenting a permanent delete option", () => {
  const message = customerLifecycleErrorMessage(new ApiError("Conflict", 409, "CRM_CUSTOMER_HAS_OPEN_DEALS", {
    openDeals: [{ id: "deal-1", title: "Renovação anual" }],
  }));
  assert.match(message, /Renovação anual/u);
  assert.match(message, /não pode ser arquivado/u);
});

test("duplicate matches are absent when API returns no candidates", () => {
  const html = renderToStaticMarkup(React.createElement(CRMCustomerDuplicateMatches, { items: [], onOpenCustomer() {} }));
  assert.equal(html, "");
  const panel = renderToStaticMarkup(React.createElement(CRMCustomerLifecyclePanel, {
    customer, client: createCrmClient({ accessToken: "token", organizationId: "org-1" }), isOwner: false,
    archivedView: false, team: [], async onChanged() {}, onOpenCustomer() {},
  }));
  assert.doesNotMatch(panel, /Possíveis duplicidades|Nenhuma correspondência encontrada|A lista é baseada nos critérios/u);
});

test("duplicate matches show API criteria and an action to open the corresponding customer", () => {
  let opened = "";
  const html = renderToStaticMarkup(React.createElement(CRMCustomerDuplicateMatches, {
    items: [{ customer: { id: "candidate-1", displayName: "Fazenda Aurora Ltda", ownerMembershipId: "membership-2", archivedAt: null }, matchedBy: ["document", "email"] }],
    onOpenCustomer(id: string) { opened = id; },
  }));
  assert.match(html, /Encontramos cadastros semelhantes/u);
  assert.match(html, /Fazenda Aurora Ltda/u);
  assert.match(html, /Documento, E-mail/u);
  assert.match(html, /não confirma/u);
  assert.doesNotMatch(html, /Possíveis duplicidades|Nenhuma correspondência encontrada/u);
  assert.match(html, /<button/u);
  assert.equal(opened, "");
});

test("owner combobox exposes only active eligible users and current selection semantics", () => {
  const makeMember = (membershipId: string, name: string, roles: string[], membershipStatus = "ACTIVE") => ({
    membershipId, name, roles, membershipStatus, membershipStatusLabel: membershipStatus, email: null, emailLabel: "", roleLabel: "", assignmentStatus: null,
    phone: null, phoneStatusLabel: "", lastUsageAt: null, lastUsedLabel: "",
  });
  const html = renderToStaticMarkup(React.createElement(CRMCustomerOwnerCombobox, {
    team: [makeMember("owner-1", "Ana Gestora", ["OWNER"]), makeMember("seller-1", "Beto Vendedor", ["SELLER"]), makeMember("inactive", "Cris Inativa", ["SELLER"], "SUSPENDED"), makeMember("other", "Duda", ["SUPPORT"])],
    value: "seller-1", onChange() {},
  }));
  assert.match(html, /role="combobox"/u);
  assert.match(html, /aria-expanded="false"/u);
  assert.match(html, /Beto Vendedor/u);
  assert.doesNotMatch(html, /Cris Inativa|Duda/u);
});
