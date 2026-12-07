import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CRMServerDealDetailModal } from "../src/components/crm/CRMServerDealDetailModal.tsx";
import { canReopenLostDeal } from "../src/dashboard/crm/deal-permissions.ts";

function lifecycleMarkup(overrides: Record<string, unknown> = {}) {
  const defaults = {
    record: { deal: { id: "d1", organizationId: "org-1", pipelineId: "p1", stageId: "s1", ownerMembershipId: "m1", customerId: null, farmId: null, title: "Safra", estimatedAmount: "1250.00", actualAmount: null, currency: "BRL", priority: "NORMAL", probabilityOverride: null, expectedCloseOn: null, outcome: "OPEN", closedAt: null, closedByMembershipId: null, creditedMembershipId: null, lostReason: null, source: null, notes: null, version: 3, createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-01T00:00:00Z", archivedAt: null }, stage: { id: "s1", organizationId: "org-1", pipelineId: "p1", name: "Proposta", sortOrder: 1, color: null, defaultProbability: 50, isActive: true, version: 1 }, tags: [] },
    stages: [], customers: [], farms: [], contacts: [], tags: [], team: [], isOwner: false, membershipId: "m1", canManageTags: false, canManageCustomerRecords: false, canEdit: false, busy: false, saving: false, close: () => {}, onCustomerChange: () => {}, onSave: async () => ({ ok: true }), onMove: async () => true, onCloseDeal: () => {}, onReopen: () => {}, onCorrect: () => {}, onArchive: () => {}, onTransfer: async () => true, onShare: () => {}, mode: "view", onModeChange: () => {},
  };
  return renderToStaticMarkup(React.createElement(CRMServerDealDetailModal, { ...defaults, ...overrides } as never));
}

test("deal detail opens in read mode with summary and direct commercial action entry points", () => {
  const markup = renderToStaticMarkup(React.createElement(CRMServerDealDetailModal, {
    record: { deal: { id: "d1", title: "Safra real", outcome: "OPEN", stageId: "s1", estimatedAmount: "2500.00", actualAmount: null, priority: "HIGH", expectedCloseOn: "2027-03-12", ownerMembershipId: "m1", probabilityOverride: null, version: 4 }, stage: { id: "s1", name: "Proposta", defaultProbability: 55 }, customer: { id: "c1", displayName: "Produtor real" }, farm: { id: "f1", name: "Fazenda Norte" }, tags: [{ id: "t1", name: "Soja" }] },
    stages: [{ id: "s1", name: "Proposta" }], customers: [], farms: [], contacts: [], tags: [], team: [{ membershipId: "m1", name: "Ana" }], membershipId: "m1",
    isOwner: true, canEdit: true, events: { items: [{ id: "e1", eventType: "DEAL_CREATED", occurredAt: "2026-10-30T12:00:00Z" }], nextCursor: null }, busy: false,
    close: () => {}, onMoreEvents: () => {}, onCustomerChange: () => {}, onSave: async () => true, onMove: () => {}, onCloseDeal: () => {}, onReopen: () => {}, onCorrect: () => {}, onArchive: () => {}, onTransfer: () => {}, onTags: () => {},
  } as never));
  for (const value of ["Safra real", "Produtor real", "Fazenda Norte", "Soja", "Ana", "R$ 2.500,00", "12/03/2027", "Editar oportunidade", "Histórico de interações", "Alterar fase", "Registrar fechamento", "Transferir responsável"]) assert.match(markup, new RegExp(value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")));
  assert.doesNotMatch(markup, /name="title"/);
  assert.doesNotMatch(markup, /Salvar alterações/);
  assert.match(markup, /aria-labelledby="crm-deal-modal-title"/);
  assert.match(markup, /max-w-4xl/);
  assert.doesNotMatch(markup, /Ações comerciais/);
  assert.match(markup, /Ações da oportunidade/);
  assert.match(markup, /crm-modal-backdrop fixed inset-0 z-\[var\(--layer-modal\)\]/);
});

test("deal detail keeps history in its secondary panel until requested", () => {
  const events = ["DEAL_STAGE_CHANGED", "DEAL_WON", "DEAL_LOST", "DEAL_ARCHIVED"].map((eventType, index) => ({ id: `e${index}`, eventType, occurredAt: "2026-10-30T12:00:00Z" }));
  const markup = renderToStaticMarkup(React.createElement(CRMServerDealDetailModal, {
    record: { deal: { id: "d1", title: "Safra real", outcome: "OPEN", stageId: "s1", ownerMembershipId: "m1", priority: "NORMAL", estimatedAmount: null, actualAmount: null, expectedCloseOn: null, version: 1, customerId: null, farmId: null, archivedAt: null }, stage: { id: "s1", name: "Proposta", defaultProbability: 50 }, tags: [] },
    stages: [{ id: "s1", name: "Proposta" }], customers: [], farms: [], contacts: [], tags: [], team: [], isOwner: false, canEdit: false,
    events: { items: events, nextCursor: null }, busy: false, close: () => {}, onMoreEvents: () => {}, onCustomerChange: () => {}, onSave: async () => true, onMove: () => {}, onCloseDeal: () => {}, onReopen: () => {}, onCorrect: () => {}, onArchive: () => {}, onTransfer: () => {}, onTags: () => {}, onShare: () => {},
  } as never));
  assert.match(markup, /Histórico de interações/);
  assert.doesNotMatch(markup, /Negócio criado/);
});

test("historical closed deal keeps its customer name and marks an archived customer", () => {
  const markup = renderToStaticMarkup(React.createElement(CRMServerDealDetailModal, {
    record: { deal: { id: "d1", title: "Safra encerrada", outcome: "LOST", stageId: "s1", ownerMembershipId: "m1", priority: "NORMAL", estimatedAmount: "100.00", actualAmount: null, expectedCloseOn: null, version: 2, customerId: "c1", farmId: null, archivedAt: null }, stage: { id: "s1", name: "Perdido", defaultProbability: 0 }, customer: { id: "c1", displayName: "Produtor histórico", archivedAt: "2026-11-04T00:00:00Z" }, tags: [] },
    stages: [{ id: "s1", name: "Perdido" }], customers: [], farms: [], contacts: [], tags: [], team: [], isOwner: false, canEdit: false,
    events: { items: [], nextCursor: null }, busy: false, close: () => {}, onMoreEvents: () => {}, onCustomerChange: () => {}, onSave: async () => true, onMove: () => {}, onCloseDeal: () => {}, onReopen: () => {}, onCorrect: () => {}, onArchive: () => {}, onTransfer: () => {}, onTags: () => {}, onShare: () => {},
  } as never));
  assert.match(markup, /Produtor histórico/u);
  assert.match(markup, /Arquivado/u);
});

test("won deal detail presents the commercial amount with two decimals and keeps null as not informed", () => {
  const won = lifecycleMarkup({ record: { deal: { id: "d1", title: "Safra ganha", outcome: "WON", estimatedAmount: "1500.00", actualAmount: "1500.0000", ownerMembershipId: "m1", archivedAt: null }, stage: { id: "s1", name: "Ganho" }, tags: [] } });
  assert.match(won, /<dd class="mt-1 text-sm font-semibold text-slate-800">R\$ 1\.500,00<\/dd>/u);
  assert.doesNotMatch(won, /1\.500,0000/u);

  const missing = lifecycleMarkup({ record: { deal: { id: "d1", title: "Safra ganha", outcome: "WON", estimatedAmount: "1500.00", actualAmount: null, ownerMembershipId: "m1", archivedAt: null }, stage: { id: "s1", name: "Ganho" }, tags: [] } });
  assert.match(missing, /Valor comercial final<\/dt><dd class="mt-1 text-sm font-semibold text-slate-800">Não informado/u);
  assert.doesNotMatch(missing, /Valor comercial final<\/dt><dd[^>]*>R\$ 0,00/u);
});

test("lost-deal reopening follows the API OWNER policy and rejects archived and won deals", () => {
  const lost = { outcome: "LOST" as const, archivedAt: null };
  assert.equal(canReopenLostDeal(lost, true), true);
  assert.equal(canReopenLostDeal(lost, false), false);
  assert.equal(canReopenLostDeal({ outcome: "LOST", archivedAt: "2026-11-04T00:00:00Z" }, true), false);
  assert.equal(canReopenLostDeal({ outcome: "WON", archivedAt: null }, true), false);
});

test("SELLER ownership exposes close and archive while transfer remains OWNER-only", () => {
  const owned = lifecycleMarkup({ canEdit: true, isOwner: false, membershipId: "m1" });
  assert.match(owned, />Registrar fechamento</);
  assert.match(owned, />Alterar fase</);
  assert.match(owned, />Arquivar</);
  assert.doesNotMatch(owned, /Transferir responsável/);
  const otherSellerDeal = lifecycleMarkup({ canEdit: true, isOwner: false, membershipId: "m2" });
  assert.doesNotMatch(otherSellerDeal, />Registrar fechamento|>Alterar fase|>Arquivar/);
  assert.match(lifecycleMarkup({ canEdit: true, isOwner: true, membershipId: "m2" }), />Transferir responsável/);
});

test("closed or archived opportunities do not expose incompatible close, stage, or archive actions", () => {
  const closed = lifecycleMarkup({ canEdit: true, record: { deal: { id: "d1", title: "Safra", outcome: "WON", ownerMembershipId: "m1", archivedAt: null, estimatedAmount: "1250.00", actualAmount: "1200.00", version: 3 }, stage: { id: "s1", name: "Proposta" }, tags: [] } });
  assert.doesNotMatch(closed, />Registrar fechamento|>Alterar fase/);
  assert.match(closed, />Arquivar</);
  const archived = lifecycleMarkup({ canEdit: true, record: { deal: { id: "d1", title: "Safra", outcome: "OPEN", ownerMembershipId: "m1", archivedAt: "2026-11-05T12:00:00Z", estimatedAmount: "1250.00", version: 4 }, stage: { id: "s1", name: "Proposta" }, tags: [] } });
  assert.doesNotMatch(archived, />Registrar fechamento|>Alterar fase|>Arquivar/);
});

test("direct edit keeps customer search inside the edit form", () => {
  const markup = renderToStaticMarkup(React.createElement(CRMServerDealDetailModal, {
    record: { deal: { id: "d1", title: "Safra real", outcome: "OPEN", stageId: "s1", ownerMembershipId: "m1", priority: "HIGH", estimatedAmount: "100000.0000", actualAmount: null, expectedCloseOn: "2026-10-30", version: 1, customerId: "c1", farmId: null, archivedAt: null }, stage: { id: "s1", name: "Proposta", defaultProbability: 50 }, customer: { id: "c1", displayName: "Produtor real" }, tags: [] },
    stages: [{ id: "s1", name: "Proposta" }], customers: [{ id: "c1", displayName: "Produtor real" }], farms: [], contacts: [], tags: [], team: [], isOwner: true, canManageCustomerRecords: true, canEdit: true, client: {} as never,
    events: { items: [], nextCursor: null }, busy: false, close: () => {}, onMoreEvents: () => {}, onCustomerChange: () => {}, onSave: async () => true, onMove: () => {}, onCloseDeal: () => {}, onReopen: () => {}, onCorrect: () => {}, onArchive: () => {}, onTransfer: () => {}, onTags: () => {}, onShare: () => {}, mode: "edit", onModeChange: () => {},
  } as never));
  assert.match(markup, /id="crm-edit-customer" role="combobox"/);
  assert.match(markup, /value="Safra real"/);
  assert.match(markup, /aria-label="Cliente"/);
  assert.match(markup, /Salvar alterações/);
  assert.match(markup, /crm-edit-probability/);
  assert.match(markup, /crm-edit-stage/);
  assert.match(markup, /crm-edit-owner/);
  assert.match(markup, /value="R\$ 100\.000,0000"/);
  assert.match(markup, /value="2026-10-30"/);
  assert.match(markup, /value="HIGH"/);
  assert.match(markup, /id="crm-save-deal"/);
  assert.doesNotMatch(markup, /Salvar tags/);
  assert.match(markup, /max-w-\[min\(1000px,calc\(100vw-2rem\)\)\]/);
  assert.match(markup, /lg:grid-cols-2/);
  assert.doesNotMatch(markup, /Histórico de interações/);
});

test("save progress reflects the explicit PATCH and not another pending CRM operation", () => {
  const props = {
    record: { deal: { id: "d1", title: "Safra real", outcome: "OPEN", stageId: "s1", ownerMembershipId: "m1", priority: "NORMAL", estimatedAmount: "100.00", actualAmount: null, expectedCloseOn: null, version: 4, customerId: null, farmId: null, archivedAt: null }, stage: { id: "s1", name: "Proposta", defaultProbability: 50 }, tags: [] },
    stages: [{ id: "s1", name: "Proposta" }], customers: [], farms: [], contacts: [], tags: [], team: [], isOwner: false, canEdit: true,
    events: { items: [], nextCursor: null }, busy: true, saving: false, close: () => {}, onMoreEvents: () => {}, onCustomerChange: () => {}, onSave: async () => true,
    onMove: () => {}, onCloseDeal: () => {}, onReopen: () => {}, onCorrect: () => {}, onArchive: () => {}, onTransfer: () => {}, onTags: () => {}, onShare: () => {},
    mode: "edit", onModeChange: () => {},
  };
  const markup = renderToStaticMarkup(React.createElement(CRMServerDealDetailModal, props as never));
  assert.match(markup, /Salvar alterações/);
  assert.doesNotMatch(markup, /Salvando/);
});
