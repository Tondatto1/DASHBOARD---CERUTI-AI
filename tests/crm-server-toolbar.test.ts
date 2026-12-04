import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CRMServerToolbar, crmOwnerFilterOptions } from "../src/components/crm/CRMServerToolbar.tsx";

function toolbar(isOwner: boolean, finishedView = false, isSeller = false, ownerFilter = "") {
  return renderToStaticMarkup(React.createElement(CRMServerToolbar, {
    client: {} as never, search: "", onSearch: () => {}, viewMode: "kanban", onViewMode: () => {},
    isOwner, isSeller, membershipId: "m1", team: [], tags: [], ownerFilter, onOwnerFilter: () => {},
    priorityFilter: "", onPriorityFilter: () => {}, tagFilter: "", onTagFilter: () => {},
    customerFilter: "", onCustomerFilter: () => {}, closeFrom: "", closeTo: "", onDates: () => {},
    onTags: () => {}, onColumns: () => {}, onExport: () => {}, onImport: () => {}, onNewDeal: () => {},
    busy: false, filterLoading: false, resultCount: 0, hasMore: false, finishedView,
  } as never));
}

test("SELLER sees only the selected Minha carteira option in the responsible filter", () => {
  const markup = toolbar(false, false, true);
  assert.match(markup, /aria-label="Responsável"[^>]*aria-expanded="false"[\s\S]*?Minha carteira/u);
  assert.deepEqual(crmOwnerFilterOptions(true, "m1", [{ membershipId: "m2", name: "Outro vendedor" }] as never), [
    { value: "m1", label: "Minha carteira" },
  ]);
  assert.deepEqual(crmOwnerFilterOptions(false, "m1", [{ membershipId: "m2", name: "Outro vendedor" }] as never), [
    { value: "", label: "Toda a equipe" },
    { value: "m1", label: "Minha carteira" },
    { value: "m2", label: "Outro Vendedor" },
  ]);
});

test("pipeline toolbar always shows Tags and Colunas while preserving OWNER-only management", () => {
  const ownerMarkup = toolbar(true);
  assert.match(ownerMarkup, /aria-label="Tags"/);
  assert.match(ownerMarkup, /aria-label="Colunas"/);
  assert.doesNotMatch(ownerMarkup.match(/aria-label="Tags"[^>]*>/)?.[0] ?? "", /disabled/);
  const sellerMarkup = toolbar(false);
  assert.match(sellerMarkup.match(/<button[^>]*aria-label="Tags"[^>]*>/)?.[0] ?? "", /disabled/);
  assert.match(sellerMarkup.match(/<button[^>]*aria-label="Colunas"[^>]*>/)?.[0] ?? "", /disabled/);
});

test("finished deals toolbar describes effective closure dates and uses the correct count label", () => {
  const markup = toolbar(true, true);
  assert.match(markup, /Ferramentas de negócios finalizados/);
  assert.match(markup, /Período da data efetiva de fechamento/);
  assert.match(markup, /Buscar negócio, cliente, fazenda ou responsável/);
  assert.match(markup, /0 negócios finalizados/);
});
