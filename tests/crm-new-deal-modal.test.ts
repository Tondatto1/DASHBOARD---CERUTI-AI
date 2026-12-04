import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CRMNewDealServerModal } from "../src/components/crm/CRMNewDealServerModal.tsx";

test("new deal composer exposes the business fields and local record creation", () => {
  const markup = renderToStaticMarkup(React.createElement(CRMNewDealServerModal, {
    client: {} as never,
    pipelineId: "pipeline-1",
    stages: [{ id: "stage-1", name: "Qualificação", isActive: true }] as never,
    membershipId: "membership-1",
    isOwner: true,
    canManageCustomerRecords: true,
    canManageTags: true,
    tags: [],
    team: [],
    onClose: () => {},
    onCreated: async () => {},
  }));
  for (const label of ["Título da oportunidade", "Cliente / produtor", "Fazenda / propriedade", "Fase do pipeline", "Valor estimado", "Prioridade", "Previsão de fechamento"]) {
    assert.match(markup, new RegExp(label));
  }
  assert.match(markup, /Selecionar cliente/);
  assert.match(markup, /Tags/);
  assert.doesNotMatch(markup, /Pesquise um cliente existente ou crie um cadastro para vinculá-lo/);
  assert.doesNotMatch(markup, /Criar nova fazenda/); // A farm needs a selected customer first.
});
