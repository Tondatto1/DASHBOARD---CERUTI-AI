import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CRMServerDealDetailModal } from "../src/components/crm/CRMServerDealDetailModal.tsx";

test("opportunity footer groups archive and share left, primary edit and close right, and keeps version text", () => {
  const markup = renderToStaticMarkup(React.createElement(CRMServerDealDetailModal, {
    record: { deal: { id: "d1", organizationId: "org1", title: "Safra de verão", outcome: "OPEN", stageId: "s1", ownerMembershipId: "m1", priority: "NORMAL", estimatedAmount: null, actualAmount: null, expectedCloseOn: null, version: 8, customerId: null, farmId: null, archivedAt: null }, stage: { id: "s1", name: "Proposta", defaultProbability: 45 }, tags: [] },
    stages: [{ id: "s1", name: "Proposta" }], customers: [], farms: [], contacts: [], tags: [], team: [], isOwner: true,
    canManageTags: true, canManageCustomerRecords: true, canEdit: true, busy: false, saving: false, close: () => {},
    onCustomerChange: () => {}, onSave: async () => ({ ok: true }), onMove: async () => true, onCloseDeal: () => {},
    onReopen: () => {}, onCorrect: () => {}, onArchive: () => {}, onTransfer: async () => true, onShare: () => {},
    mode: "view", onModeChange: () => {},
  } as never));
  assert.match(markup, /justify-between/);
  assert.match(markup, /Ações secundárias da oportunidade[\s\S]*?Versão 8[\s\S]*?Arquivar[\s\S]*?Compartilhar/);
  assert.match(markup, /Ações principais da oportunidade[\s\S]*?Editar oportunidade[\s\S]*?Fechar/);
  assert.match(markup, /hover:bg-rose-50/);
  assert.match(markup, /Fechar detalhes/);
});
