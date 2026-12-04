import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CRMColorPicker } from "../src/components/crm/CRMColorPicker.tsx";
import { CRMTagChip } from "../src/components/crm/CRMTagChip.tsx";
import { CRMCustomerCombobox } from "../src/components/crm/CRMCustomerCombobox.tsx";

test("CRM color picker presents one accessible palette for tags and pipeline stages", () => {
  const markup = renderToStaticMarkup(React.createElement(CRMColorPicker, { value: "#0284c7", onChange: () => {}, label: "Cor da etapa" }));
  assert.match(markup, /aria-label="Cor da etapa"/);
  assert.match(markup, /background-color:#0284c7/);
  assert.match(markup, /aria-expanded="false"/);
});

test("tag chip reflects persisted color in its text, border, and light background", () => {
  const markup = renderToStaticMarkup(React.createElement(CRMTagChip, { tag: { name: "Soja", color: "#0284c7" } }));
  assert.match(markup, /color:#0284c7/);
  assert.match(markup, /border-color:#0284c7/);
  assert.match(markup, /background-color:rgba\(2, 132, 199, 0\.08\)/);
});

test("customer combobox places real matches and create action in the same accessible list", () => {
  const markup = renderToStaticMarkup(React.createElement(CRMCustomerCombobox, {
    id: "customer-test", label: "Cliente / produtor", query: "Paulo", selectedCustomer: null,
    customers: [{ id: "customer-1", organizationId: "org-1", displayName: "Paulo Silva", personKind: "PERSON", version: 1, createdAt: "", updatedAt: "" }],
    canCreate: true, onQueryChange: () => {}, onSelect: () => {}, onCreate: () => {},
  }));
  assert.match(markup, /role="combobox"/);
  assert.match(markup, /role="listbox" aria-label="Sugestões de clientes"/);
  assert.match(markup, /Paulo Silva/);
  assert.match(markup, /Criar e selecionar “Paulo”/);
});
