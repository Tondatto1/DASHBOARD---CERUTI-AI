import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CommercialPanel } from "../src/components/crm/CRMServerView.tsx";

test("executive panel does not invent zero totals while aggregate is unavailable", () => {
  const markup = renderToStaticMarkup(React.createElement(CommercialPanel, {
    tab: "metricas", goals: [], performance: [], metrics: null, pipelineMetrics: [], people: [], team: [],
    period: { from: "2026-10-01", to: "2026-11-01" }, setPeriod: () => {},
  }));
  assert.match(markup, /Métricas indisponíveis/);
  assert.doesNotMatch(markup, /Volume total em aberto.*R\$ 0,00/);
});
