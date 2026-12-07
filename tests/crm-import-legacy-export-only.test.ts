import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import test from "node:test";
import { CRMImportExportModal } from "../src/components/crm/CRMImportExportModal";

test("legacy modal remains export-only and cannot expose local destructive import", () => {
  const markup = renderToStaticMarkup(createElement(CRMImportExportModal, {
    isOpen: true, onClose: () => {}, deals: [], columns: [], tags: [], onImportSuccess: () => {}, onShowToast: () => {},
  }));
  assert.match(markup, /Exportação/u);
  assert.doesNotMatch(markup, /Substituir Base Completa|executeAdaptiveImport|Importação Inteligente/u);
});
