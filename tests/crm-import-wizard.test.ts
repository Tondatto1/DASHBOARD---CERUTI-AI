import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import test from "node:test";
import { CRMServerImportWizard } from "../src/components/crm/CRMServerImportWizard";

test("import wizard exposes an accessible five-step shell without internal review codes", () => {
  const markup = renderToStaticMarkup(createElement(CRMServerImportWizard, {
    client: {} as never,
    onClose: () => {},
    onSuccess: () => {},
  }));

  assert.match(markup, /role="dialog"/);
  assert.match(markup, /aria-modal="true"/);
  assert.match(markup, /aria-label="Etapas da importação"/);
  assert.match(markup, /aria-current="step"/);
  for (const label of ["Origem", "Mapeamento", "Revisão", "Confirmação", "Resultado"]) assert.match(markup, new RegExp(label));
  for (const preset of ["Planilha genérica", "Pipedrive", "HubSpot", "Salesforce", "Zoho CRM", "Outro sistema"]) assert.match(markup, new RegExp(preset));
  assert.match(markup, /A importação usa arquivos exportados, sem conexão direta/);
  assert.doesNotMatch(markup, /ID do registro existente|recordId/);
  assert.match(markup, /Voltar/);
  assert.match(markup, /Continuar para mapeamento/);
  assert.doesNotMatch(markup, /REVIEW_REQUIRED|INVALID/);
});
