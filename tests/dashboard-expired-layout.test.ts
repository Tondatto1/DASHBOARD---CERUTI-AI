import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";

import * as restrictedModule from "../src/components/RestrictedDashboard.tsx";
import * as access from "../src/dashboard/recovery-access.ts";
import { dashboardAccessDisposition } from "../src/dashboard/recovery-access.ts";
import { initialRestrictedDashboardTab } from "../src/dashboard/navigation.ts";
import type { DashboardSession } from "../src/auth/api.ts";

const dashboardSource = readFileSync(new URL("../src/components/Dashboard.tsx", import.meta.url), "utf8");

function session(role: "OWNER" | "SELLER", mode: "BILLING_ONLY" | "RECOVERY_ONLY" | "FULL", capabilities = { overview: false, team: false, monitoring: false, automaticScheduling: false, intelligentCrm: false }): DashboardSession {
  return {
    userId: "user-1", user: { id: "user-1", name: "Pessoa Teste", email: "pessoa@example.test" }, managerContact: null,
    organization: {
      id: "org-1", name: "Org 1", membershipId: "member-1", roles: [role], dashboardAccessMode: mode,
      plan: null, recoveryAvailable: mode === "RECOVERY_ONLY", operationalAccess: mode === "FULL",
      financialAccess: role === "OWNER" && mode !== "FULL", capabilities,
    },
    availableOrganizations: [{ id: "org-1", name: "Org 1", role }],
  };
}

function renderContent(role: "OWNER" | "SELLER", activeTab: "visao-geral" | "equipe" | "monitoramento" | "calendario" | "crm" | "planos", capabilities?: DashboardSession["organization"]["capabilities"]) {
  const Component = restrictedModule.RestrictedDashboardContent;
  assert.equal(typeof Component, "function", "restricted content should be reusable inside the original Dashboard shell");
  return renderToStaticMarkup(React.createElement(Component as React.ComponentType<any>, {
    accessToken: "at_test", session: session(role, "RECOVERY_ONLY", capabilities), activeTab,
    onNavigateToPlans: () => undefined, onRefreshSession: async () => session(role, "FULL"),
  }));
}

test("OWNER expired content keeps Planos recovery while locked modules show the expired-plan placeholder", () => {
  assert.match(dashboardSource, /restrictedMode/u);
  assert.match(dashboardSource, /return <DashboardExperience \{\.\.\.props\} restrictedMode=\{disposition !== "operational"\} \/>;/u);
  assert.match(dashboardSource, /hidden lg:flex transition-\[width\]/u);
  const plans = renderContent("OWNER", "planos");
  assert.match(plans, /Planos/u);
  assert.match(plans, /Carregando opções de recuperação/u);
  assert.match(readFileSync(new URL("../src/components/RestrictedDashboard.tsx", import.meta.url), "utf8"), /RENOVAR PLANO ATUAL[\s\S]*?ESCOLHER ESTE PLANO/u);
  const blocked = renderContent("OWNER", "visao-geral");
  assert.match(blocked, /Seu plano atual venceu\./u);
  assert.match(blocked, /PAGAR PLANO/u);
  assert.match(blocked, /blur-\[2px\]/u);
  assert.match(blocked, /lucide-lock-keyhole/u);
});

test("SELLER expired content has no Plans or checkout and explains how to contact the manager", () => {
  assert.match(dashboardSource, /restrictedMode \? \([\s\S]*?<RestrictedDashboardContent/u);
  assert.match(dashboardSource, /<aside[\s\S]*?navItems\.map/u);
  const html = renderContent("SELLER", "equipe", {
    overview: true, team: true, monitoring: true, automaticScheduling: true, intelligentCrm: false,
  });
  assert.match(html, /O plano da sua equipe venceu\./u);
  assert.match(html, /Entre em contato com o gestor responsável para regularizar o acesso\./u);
  assert.doesNotMatch(html, /PAGAR PLANO|RENOVAR PLANO ATUAL|ESCOLHER ESTE PLANO|Planos/u);
});

test("restricted shared navigation preserves original modules, hides SELLER Plans, and locks visible tabs", () => {
  const restrict = access.restrictDashboardNavigation;
  assert.equal(typeof restrict, "function", "the original sidebar should own the restricted navigation state");
  const configured = [
    { id: "visao-geral", label: "Visão geral", available: true, badge: undefined },
    { id: "equipe", label: "Equipe", available: true, badge: "4/5" },
    { id: "monitoramento", label: "Monitoramento", available: true, badge: undefined },
    { id: "calendario", label: "Calendário", available: true, badge: undefined },
    { id: "crm", label: "CRM", available: false, badge: undefined },
    { id: "planos", label: "Planos", available: true, badge: "60% OFF" },
  ];
  const items = (restrict as (items: typeof configured, roles: string[], mode: string) => typeof configured)(configured, ["SELLER"], "RECOVERY_ONLY");
  assert.deepEqual(items.map((item) => item.id), ["visao-geral", "equipe", "monitoramento", "calendario", "crm"]);
  assert.ok(items.every((item) => !item.available));
  assert.ok(items.every((item) => item.badge === undefined));
  assert.match(dashboardSource, /navItems\.map\(\(item\)/u);
  assert.match(dashboardSource, /if \(restrictedMode\) \{\s*setLockedFeature\(null\);\s*setActiveTab\(item\.id\);/u);
  assert.doesNotMatch(dashboardSource.match(/onClick=\{\(\) => handleNavigation\(item\)\}[\s\S]{0,250}/u)?.[0] ?? "", /disabled/u);
  assert.equal(initialRestrictedDashboardTab("?tab=calendario", ["SELLER"]), "calendario");
  assert.equal(initialRestrictedDashboardTab("?tab=crm", ["SELLER"]), "crm");
  assert.equal(initialRestrictedDashboardTab("?tab=planos", ["SELLER"]), "visao-geral");
  const ownerItems = (restrict as (items: typeof configured, roles: string[], mode: string) => typeof configured)(configured, ["OWNER"], "RECOVERY_ONLY");
  assert.equal(ownerItems.find((item) => item.id === "planos")?.available, true);
  assert.ok(ownerItems.filter((item) => item.id !== "planos").every((item) => !item.available));
});

test("restricted modes cannot load operational data and FULL restores the normal disposition", () => {
  const canLoad = access.canLoadDashboardOperationalData;
  assert.equal(typeof canLoad, "function", "operational effects need an explicit access-mode guard");
  assert.equal((canLoad as (mode: string) => boolean)("RECOVERY_ONLY"), false);
  assert.equal((canLoad as (mode: string) => boolean)("BILLING_ONLY"), false);
  assert.equal((canLoad as (mode: string) => boolean)("DENIED"), false);
  assert.equal((canLoad as (mode: string) => boolean)("FULL"), true);
  assert.equal(dashboardAccessDisposition("FULL", ["SELLER"]), "operational");
  assert.match(dashboardSource, /canLoadDashboardOperationalData/u);
  assert.match(dashboardSource, /return <DashboardExperience \{\.\.\.props\} restrictedMode=\{disposition !== "operational"\} \/>;/u);
});
