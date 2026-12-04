import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";

import { RestrictedDashboard } from "../src/components/RestrictedDashboard.tsx";
import type { DashboardSession } from "../src/auth/api.ts";

const makeSession = (role: "OWNER" | "SELLER", access: "FULL" | "BILLING_ONLY" | "RECOVERY_ONLY" | "DENIED", recoveryAvailable = false): DashboardSession => ({
  userId: "user-1", managerContact: null,
  organization: {
    id: "org-1", name: "Org 1", membershipId: "member-1", roles: [role], dashboardAccessMode: access,
    plan: null, recoveryAvailable, financialAccess: role === "OWNER" && access !== "FULL",
    operationalAccess: access === "FULL", capabilities: { overview: false, team: false, monitoring: false, automaticScheduling: false, intelligentCrm: false },
  },
  availableOrganizations: [{ id: "org-1", name: "Org 1", role }],
});

function render(session: DashboardSession) {
  return renderToStaticMarkup(React.createElement(RestrictedDashboard, {
    accessToken: "at_test", session, onLogout: () => undefined, onRefreshSession: async () => session,
  }));
}

test("OWNER recovery session keeps Plans and provides the expired-plan payment action", () => {
  const html = render(makeSession("OWNER", "RECOVERY_ONLY", true));
  assert.match(html, /Seu plano atual venceu\./u);
  assert.match(html, /PAGAR PLANO/u);
  assert.match(html, /Planos/u);
  assert.match(html, /aria-label="Visão Geral\. Bloqueado"/u);
  assert.doesNotMatch(html, /PlanosSummaryContent/u);
});

test("FULL takes precedence as the authoritative normal access mode", () => {
  const session = makeSession("OWNER", "FULL");
  session.organization.operationalAccess = false;
  const source = readFileSync(new URL("../src/components/Dashboard.tsx", import.meta.url), "utf8");
  assert.match(source, /dashboardAccessDisposition\(props\.session\.organization\.dashboardAccessMode, props\.session\.organization\.roles\)/u);
});

test("SELLER financial restriction contains no Plans, checkout, or organization operational data", () => {
  const html = render(makeSession("SELLER", "BILLING_ONLY"));
  assert.match(html, /O plano da sua equipe venceu\./u);
  assert.match(html, /Entre em contato com o gestor responsável/u);
  assert.doesNotMatch(html, /PAGAR PLANO|Plano atual|Por ciclo|Visão Geral|Planos/u);
});

test("DENIED OWNER is not offered recovery checkout", () => {
  const html = render(makeSession("OWNER", "DENIED", true));
  assert.match(html, /Acesso indisponível/u);
  assert.doesNotMatch(html, /PAGAR PLANO/u);
});

test("BILLING_ONLY OWNER without recovery eligibility sees billing data but no checkout claim", () => {
  const html = render(makeSession("OWNER", "BILLING_ONLY", false));
  assert.match(html, /Acesso operacional restrito\./u);
  assert.match(html, /VER PLANOS/u);
  assert.doesNotMatch(html, /PAGAR PLANO|Seu plano atual venceu\./u);
});

test("restricted access returns before the operational Dashboard component can mount", () => {
  const source = readFileSync(new URL("../src/components/Dashboard.tsx", import.meta.url), "utf8");
  assert.match(source, /if \(disposition === "denied"\) \{\s*return <RestrictedDashboard/u);
  assert.match(source, /return <DashboardExperience \{\.\.\.props\} restrictedMode=\{disposition !== "operational"\} \/>;/u);
});

