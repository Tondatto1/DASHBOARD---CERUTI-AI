import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import test from "node:test";
import { CRMServerImportWizard } from "../src/components/crm/CRMServerImportWizard";

test("import wizard exposes an accessible four-step shell without internal review codes", () => {
  const markup = renderToStaticMarkup(createElement(CRMServerImportWizard, {
    client: {} as never,
    onClose: () => {},
    onSuccess: () => {},
  }));

  assert.match(markup, /role="dialog"/);
  assert.match(markup, /aria-modal="true"/);
  assert.match(markup, /aria-label="Etapas da importação"/);
  assert.match(markup, /aria-current="step"/);
  for (const label of ["Arquivo", "Colunas", "Revisão", "Confirmação"]) assert.match(markup, new RegExp(label));
  assert.match(markup, /Voltar/);
  assert.match(markup, /Continuar para colunas/);
  assert.doesNotMatch(markup, /REVIEW_REQUIRED|INVALID/);
});
