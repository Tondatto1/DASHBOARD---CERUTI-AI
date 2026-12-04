import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { dashboardToastStore, showDashboardMessageToast } from "../src/dashboard/toasts.ts";

const panel = readFileSync(new URL("../src/components/crm/CRMDealInteractionsPanel.tsx", import.meta.url), "utf8");
const modal = readFileSync(new URL("../src/components/crm/CRMServerDealDetailModal.tsx", import.meta.url), "utf8");

test("interaction composer starts closed and uses an inline form without a second close control", () => {
  assert.equal(/const \[formOpen, setFormOpen\] = useState\(false\)/u.test(panel), true);
  assert.equal(/<h4[^>]*>Registrar interação<\/h4>/u.test(panel), true);
  assert.equal(/aria-label="Fechar formulário"/u.test(panel), false);
  assert.equal(/registerInteractionButtonRef\.current\?\.focus\(\)/u.test(panel), true);
  assert.equal(/interactionTypeRef\.current\?\.focus\(\)/u.test(panel), true);
});

test("confirmed interaction success uses the global Dashboard toast with the requested message", () => {
  assert.equal(/showDashboardMessageToast\("Interação registrada com sucesso\."\)/u.test(panel), true);
  assert.equal(/createNotice/u.test(panel), false);
  dashboardToastStore.clear();
  showDashboardMessageToast("Interação registrada com sucesso.");
  assert.deepEqual(dashboardToastStore.getSnapshot().at(-1), {
    id: dashboardToastStore.getSnapshot().at(-1)?.id,
    kind: "success",
    title: "Interação registrada com sucesso.",
    message: "",
    persistent: false,
    exiting: false,
  });
  dashboardToastStore.clear();
});

test("opportunity footer is hidden while the inline interaction form is open", () => {
  assert.equal(/interactionFormOpen/u.test(modal), true);
  assert.equal(/!interactionFormOpen/u.test(modal), true);
});
