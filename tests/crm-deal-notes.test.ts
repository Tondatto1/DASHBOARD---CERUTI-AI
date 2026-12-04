import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CRMServerDealDetailModal } from "../src/components/crm/CRMServerDealDetailModal.tsx";

const base = {
  record: { deal: { id: "deal-a", organizationId: "org-a", title: "Adubação", notes: "Ligação com o cliente.\nProposta de produtividade — R$ 90 mil.", outcome: "OPEN", stageId: "stage-a", ownerMembershipId: "member-a", priority: "NORMAL", estimatedAmount: "90000.0000", actualAmount: null, expectedCloseOn: null, version: 8, customerId: null, farmId: null, archivedAt: null }, stage: { id: "stage-a", name: "Proposta", defaultProbability: 50 }, tags: [] },
  stages: [{ id: "stage-a", name: "Proposta" }], customers: [], farms: [], contacts: [], tags: [], team: [], isOwner: true,
  canManageTags: true, canManageCustomerRecords: true, canEdit: true, busy: false, saving: false, close() {}, onCustomerChange() {}, onSave: async () => ({ ok: true }), onMove: async () => true,
  onCloseDeal() {}, onReopen() {}, onCorrect() {}, onArchive() {}, onTransfer: async () => true, onShare() {}, mode: "view", onModeChange() {},
};

test("deal details show full multiline notes independently from commercial history", () => {
  const html = renderToStaticMarkup(React.createElement(CRMServerDealDetailModal, base as never));
  assert.match(html, /Observações da oportunidade/);
  assert.match(html, /Ligação com o cliente\.[\s\S]*Proposta de produtividade — R\$ 90 mil\./);
  assert.match(html, /Histórico de interações/);
});

test("deal details show an explicit empty state when notes are null", () => {
  const record = { ...base.record, deal: { ...base.record.deal, notes: null } };
  const html = renderToStaticMarkup(React.createElement(CRMServerDealDetailModal, { ...base, record } as never));
  assert.match(html, /Nenhuma observação cadastrada\./);
});

test("editing notes is opt-in, supports explicit clearing, validates length, and uses the optimistic deal patch", () => {
  const modal = readFileSync(new URL("../src/components/crm/CRMServerDealDetailModal.tsx", import.meta.url), "utf8");
  const view = readFileSync(new URL("../src/components/crm/CRMServerView.tsx", import.meta.url), "utf8");
  assert.match(modal, /id="crm-edit-notes"[\s\S]*?maxLength=\{10_000\}/);
  assert.match(modal, /if \(notes !== \(deal\.notes \?\? ""\)\) changes\.notes = notes\.trim\(\) \? notes : null/);
  assert.match(view, /editableFields = \[[^\]]*"notes"/);
  assert.match(view, /patchDeal\(id, \{ \.\.\.patch, expectedVersion: record\.deal\.version \}\)/);
});
