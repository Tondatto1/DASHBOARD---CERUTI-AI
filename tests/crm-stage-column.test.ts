import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CRMServerStageColumn } from "../src/components/crm/CRMServerStageColumn.tsx";

test("server Kanban card renders real deal metadata and accessible movement", () => {
  const markup = renderToStaticMarkup(React.createElement(CRMServerStageColumn, {
    stage: { id: "stage-a", name: "Proposta", color: "#00a83e", defaultProbability: 60 },
    stages: [{ id: "stage-a", name: "Proposta" }, { id: "stage-b", name: "Negociação" }],
    records: [{ deal: { id: "deal-1", title: "Safra 2027", estimatedAmount: "100000.00", priority: "HIGH", ownerMembershipId: "member-1", probabilityOverride: null, stageId: "stage-a" }, customer: { displayName: "Cliente Real" }, farm: { name: "Fazenda Sol", municipality: "Campo Grande", state: "MS" }, tags: [{ id: "tag-1", name: "Milho", color: null }] }],
    team: [{ membershipId: "member-1", name: "Ana Silva" }],
    summary: { count: 1, estimatedAmount: "100000.00" },
    busy: false,
    canMove: () => true,
    onMove: () => {},
    onOpen: () => {}, onShare: () => {}, onWhatsApp: () => {},
  } as never));
  for (const text of ["Safra 2027", "Cliente Real", "Fazenda Sol", "Campo Grande", "MS", "Milho", "R$ 100.000,00", "Ana Silva", "Alta", "60%", "Compartilhar", "WhatsApp", "Mover Safra 2027 de etapa"]) assert.match(markup, new RegExp(text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")));
  assert.match(markup, /draggable="true"/);
  assert.match(markup, /<select aria-label="Mover Safra 2027 de etapa"/);
  assert.match(markup, /sm:w-\[19rem\]/);
  assert.match(markup, /min-h-\[18\.5rem\]/);
});

test("server Kanban shows a local saving state and an explicit destination drop target", () => {
  const markup = renderToStaticMarkup(React.createElement(CRMServerStageColumn, {
    stage: { id: "stage-b", name: "Qualificados", color: "#00a83e" }, stages: [], records: [{ deal: { id: "deal-1", title: "Safra", stageId: "stage-b", ownerMembershipId: "member-1", priority: "NORMAL" } }], team: [], summary: null,
    busy: false, savingId: "deal-1", draggingId: "deal-1", dropTarget: true,
    canMove: () => true, onMove: () => {}, onOpen: () => {}, onShare: () => {}, onWhatsApp: () => {},
  } as never));
  assert.match(markup, /Soltar oportunidade em Qualificados/);
  assert.match(markup, /Salvando etapa/);
});
