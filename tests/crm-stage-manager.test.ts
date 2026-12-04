import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StageConfiguration } from "../src/components/crm/CRMServerView.tsx";

test("stage manager renders compact rows with real probability and bounded ordering controls", () => {
  const markup = renderToStaticMarkup(React.createElement(StageConfiguration, {
    pipeline: { id: "p1", organizationId: "o1", name: "Pipeline", isDefault: true, status: "ACTIVE" },
    stages: [
      { id: "s1", organizationId: "o1", pipelineId: "p1", name: "Clientes", sortOrder: 0, color: "#64748b", defaultProbability: null, isActive: true, version: 1 },
      { id: "s2", organizationId: "o1", pipelineId: "p1", name: "Qualificados", sortOrder: 1, color: "#0284c7", defaultProbability: 60, isActive: true, version: 1 },
    ],
    summaries: [{ stageId: "s2", count: 3 }], busy: false, close: () => {}, onCreate: async () => true,
    onUpdate: async () => true, onReorder: async () => true, onDeactivate: async () => true,
  }));
  assert.match(markup, /Gerenciar colunas do funil/);
  assert.match(markup, /Crie, edite e organize as etapas do pipeline/);
  assert.match(markup, /Qualificados/);
  assert.match(markup, /60%/);
  assert.match(markup, /3 negócios abertos/);
  assert.match(markup, /Cor da nova etapa/);
  assert.doesNotMatch(markup, /name="defaultProbability"/);
  assert.match(markup.match(/<button[^>]*aria-label="Mover Clientes para cima"[^>]*>/)?.[0] ?? "", /disabled/);
  assert.match(markup.match(/<button[^>]*aria-label="Mover Qualificados para baixo"[^>]*>/)?.[0] ?? "", /disabled/);
  assert.doesNotMatch(markup, /Probabilidade padrão não informada/);
});
