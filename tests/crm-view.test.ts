import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "node:test";
import type { DashboardSession } from "../src/auth/api.ts";
import { CRMServerView, crmViewAccess } from "../src/components/crm/CRMServerView.tsx";

function session(overrides: Partial<DashboardSession["organization"]> = {}): DashboardSession {
  return {
    userId: "user-1",
    organization: {
      id: "org-selected",
      name: "Fazenda Exemplo",
      membershipId: "membership-1",
      roles: ["SELLER"],
      dashboardAccessMode: "FULL",
      plan: "annual",
      capabilities: { overview: true, team: true, monitoring: true, automaticScheduling: true, intelligentCrm: true },
      ...overrides,
    },
    availableOrganizations: [],
  };
}

test("CRM frontend access requires FULL, intelligentCrm, and an accepted role", () => {
  assert.equal(crmViewAccess(session()), true);
  assert.equal(crmViewAccess(session({ dashboardAccessMode: "BILLING_ONLY" })), false);
  assert.equal(crmViewAccess(session({ capabilities: { overview: true, team: true, monitoring: true, automaticScheduling: true, intelligentCrm: false } })), false);
  assert.equal(crmViewAccess(session({ roles: [] })), false);
});

test("CRM renders a loading state for an authorized organization without mock records", () => {
  const markup = renderToStaticMarkup(React.createElement(CRMServerView, { accessToken: "test-token", session: session() }));
  assert.match(markup, /aria-label="Carregando CRM"/);
  assert.match(markup, /ceruti-skeleton/);
  assert.doesNotMatch(markup, /João Silva|Maria Oliveira|R\$\s?285/);
  assert.match(markup, />Pipeline</);
  assert.match(markup, />Painel</);
  const mainNav = markup.match(/<nav[^>]*aria-label="Seções principais do CRM"[\s\S]*?<\/nav>/)?.[0] ?? "";
  assert.ok(mainNav, "CRM must expose its compact primary navigation");
  assert.match(mainNav, />Pipeline</);
  assert.match(mainNav, />Painel</);
  assert.match(markup, /aria-label="Gerenciar clientes"/);
  assert.match(markup, /aria-label="Negócios finalizados"/);
  assert.match(markup, /aria-label="Atualizar CRM"/);
  assert.doesNotMatch(mainNav, /Atividades|Metas comerciais/);
  assert.doesNotMatch(markup, /GESTÃO COMERCIAL|C1 Smoke Owner/);
});

test("CRM renders an access-denied state without calling or exposing a tenant selector", () => {
  const markup = renderToStaticMarkup(React.createElement(CRMServerView, {
    accessToken: "test-token",
    session: session({ dashboardAccessMode: "RECOVERY_ONLY" }),
  }));
  assert.match(markup, /sessão FULL/);
  assert.doesNotMatch(markup, /select organization|Escolha uma organização/i);
});
