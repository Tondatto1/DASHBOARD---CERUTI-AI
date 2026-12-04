import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DashboardToastCard } from "../src/components/DashboardToast.tsx";
import { createDashboardToastStore, dashboardToastStore, showDashboardMessageToast } from "../src/dashboard/toasts.ts";

function fakeScheduler() {
  let currentId = 0;
  const timers = new Map<number, { callback: () => void; delay: number }>();
  return {
    timers,
    setTimeout(callback: () => void, delay: number) {
      currentId += 1;
      timers.set(currentId, { callback, delay });
      return currentId;
    },
    clearTimeout(id: unknown) { timers.delete(id as number); },
    fire(id: number) {
      const timer = timers.get(id);
      if (!timer) throw new Error(`Timer ${id} was not scheduled`);
      timers.delete(id);
      timer.callback();
    },
  };
}

test("toast store limits the stack and deduplicates consecutive identical notices", () => {
  const scheduler = fakeScheduler();
  const store = createDashboardToastStore(scheduler);
  const first = store.show({ kind: "info", title: "Importação", message: "Arquivo analisado" });
  assert.equal(store.show({ kind: "info", title: "Importação", message: "Arquivo analisado" }), first);
  store.show({ kind: "success", title: "Salvo", message: "Registro criado" });
  store.show({ kind: "warning", title: "Atenção", message: "Campo opcional" });
  store.show({ kind: "error", title: "Falha", message: "Tente novamente" });
  store.show({ kind: "info", title: "Outra informação", message: "Nova mensagem" });
  assert.deepEqual(store.getSnapshot().map((toast) => toast.title), ["Salvo", "Atenção", "Falha", "Outra informação"]);
});

test("transient notices close automatically while errors persist until dismissed", () => {
  const scheduler = fakeScheduler();
  const store = createDashboardToastStore(scheduler);
  const successId = store.show({ kind: "success", title: "Concluído", message: "Pronto" });
  const autoCloseTimer = [...scheduler.timers].find(([, timer]) => timer.delay === 4_500)?.[0];
  assert.ok(autoCloseTimer);
  scheduler.fire(autoCloseTimer);
  assert.equal(store.getSnapshot()[0]?.exiting, true);
  const exitTimer = [...scheduler.timers].find(([, timer]) => timer.delay === 220)?.[0];
  assert.ok(exitTimer);
  scheduler.fire(exitTimer);
  assert.equal(store.getSnapshot().some((toast) => toast.id === successId), false);

  const errorId = store.show({ kind: "error", title: "Falha", message: "Ação necessária" });
  assert.equal([...scheduler.timers.values()].some((timer) => timer.delay === 6_000), false);
  store.dismiss(errorId);
  assert.equal(store.getSnapshot().find((toast) => toast.id === errorId)?.exiting, true);
});

test("toast store publishes state changes and removes manually closed notices after the exit phase", () => {
  const scheduler = fakeScheduler();
  const store = createDashboardToastStore(scheduler);
  let notifications = 0;
  const unsubscribe = store.subscribe(() => { notifications += 1; });
  const id = store.show({ kind: "warning", title: "Limite", message: "Tente mais tarde", persistent: false });
  store.dismiss(id);
  const exitTimer = [...scheduler.timers].find(([, timer]) => timer.delay === 220)?.[0];
  assert.ok(exitTimer);
  scheduler.fire(exitTimer);
  assert.equal(store.getSnapshot().length, 0);
  assert.equal(notifications, 3);
  unsubscribe();
  store.show({ kind: "info", title: "Atualizado", message: "Novos dados" });
  assert.equal(notifications, 3);
});

test("warning toast stores and renders an accessible action", () => {
  const scheduler = fakeScheduler();
  const store = createDashboardToastStore(scheduler);
  let selected = false;
  const id = store.show({ kind: "warning", title: "Este cliente não possui telefone comercial disponível.", message: "", persistent: true, action: { label: "Adicionar telefone", onClick: () => { selected = true; } } });
  assert.equal(store.getSnapshot()[0]?.action?.label, "Adicionar telefone");
  const markup = renderToStaticMarkup(React.createElement(DashboardToastCard, {
    toast: { id, kind: "warning", title: "Este cliente não possui telefone comercial disponível.", message: "", persistent: true, exiting: false, action: { label: "Adicionar telefone", onClick: () => { selected = true; } } },
    onDismiss() {},
  }));
  assert.match(markup, /Este cliente não possui telefone comercial disponível\./u);
  assert.match(markup, /<button[^>]*>Adicionar telefone<\/button>/u);
  assert.match(markup, /bg-amber-50/u);
});

test("CRM missing-phone warning opens the selected customer's new contact form", () => {
  const serverCrm = readFileSync(new URL("../src/components/crm/CRMServerView.tsx", import.meta.url), "utf8");
  assert.match(serverCrm, /kind: "warning",\s*title: "Este cliente não possui telefone comercial disponível\."/u);
  assert.match(serverCrm, /label: "Adicionar telefone", onClick: \(\) => \{ void openCustomerPhoneForm\(record\.deal\.customerId!/u);
  assert.match(serverCrm, /setTab\("clientes"\); setCustomerArchivedFilter\("active"\);[\s\S]*?showCustomerDetails\(customerId\)/u);
  assert.match(serverCrm, /setSection\("contacts"\);[\s\S]*?setAddingContact\(true\)/u);
});

test("toast cards announce errors as alerts and other notices as status without taking focus", () => {
  const success = renderToStaticMarkup(React.createElement(DashboardToastCard, {
    toast: { id: 1, kind: "success", title: "Salvo", message: "Registro criado", persistent: false, exiting: false }, onDismiss() {},
  }));
  const error = renderToStaticMarkup(React.createElement(DashboardToastCard, {
    toast: { id: 2, kind: "error", title: "Falha", message: "Ação necessária", persistent: true, exiting: false }, onDismiss() {},
  }));
  assert.match(success, /role="status"/);
  assert.match(success, /text-\[#00A83E\]/);
  assert.match(error, /role="alert"/);
  assert.match(error, /aria-label="Fechar notificação"/);
  assert.doesNotMatch(success, /autofocus|autoFocus/);
});

test("one body portal and named layer tokens keep toasts above dialogs, drawers, and page overflow", () => {
  const toaster = readFileSync(new URL("../src/components/DashboardToast.tsx", import.meta.url), "utf8");
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  const styles = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
  const modal = readFileSync(new URL("../src/components/DashboardModal.tsx", import.meta.url), "utf8");
  assert.match(toaster, /createPortal\([\s\S]*document\.body/u);
  assert.match(toaster, /fixed right-4 top-4 z-\[var\(--layer-toast\)\][\s\S]*sm:right-6 sm:top-6/u);
  assert.match(toaster, /pointer-events-none/u);
  assert.match(toaster, /pointer-events-auto/u);
  assert.equal((app.match(/<DashboardToaster\s*\/>/gu) ?? []).length, 1);
  assert.match(app, /<\/AnimatePresence>\s*<DashboardToaster \/>/u);
  assert.match(styles, /--layer-modal:\s*200/u);
  assert.match(styles, /--layer-popover:\s*300/u);
  assert.match(styles, /--layer-global-overlay:\s*400/u);
  assert.match(styles, /--layer-toast:\s*500/u);
  assert.match(modal, /z-\[var\(--layer-modal\)\]/u);
  assert.match(modal, /data-dashboard-toast-close/u);
});

test("all existing notification producers publish to the shared toast store", () => {
  const calendar = readFileSync(new URL("../src/components/CalendarView.tsx", import.meta.url), "utf8");
  const history = readFileSync(new URL("../src/components/ConversationHistoryDialog.tsx", import.meta.url), "utf8");
  const crm = readFileSync(new URL("../src/components/CRMView.tsx", import.meta.url), "utf8");
  const serverCrm = readFileSync(new URL("../src/components/crm/CRMServerView.tsx", import.meta.url), "utf8");
  for (const source of [calendar, history]) {
    assert.match(source, /showDashboardToast\(/u);
    assert.doesNotMatch(source, /<DashboardToast\b|useState<DashboardToastMessage/u);
  }
  assert.match(crm, /showDashboardMessageToast\(msg\)/u);
  assert.match(serverCrm, /showDashboardMessageToast\(message\)/u);
  assert.doesNotMatch(crm, /toastMessage|Toast Notification/u);
});

test("legacy CRM messages are routed to the global styled store", () => {
  dashboardToastStore.clear();
  showDashboardMessageToast("Não foi possível analisar o arquivo.");
  assert.equal(dashboardToastStore.getSnapshot()[0]?.kind, "error");
  assert.equal(dashboardToastStore.getSnapshot()[0]?.persistent, true);
  dashboardToastStore.clear();
  showDashboardMessageToast("Registro salvo com sucesso.");
  assert.equal(dashboardToastStore.getSnapshot()[0]?.kind, "success");
  assert.equal(dashboardToastStore.getSnapshot()[0]?.persistent, false);
  dashboardToastStore.clear();
});
