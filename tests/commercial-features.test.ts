import assert from "node:assert/strict";
import { test } from "node:test";

import type { DashboardPlanCapabilities } from "../src/auth/api.ts";

const featureModule = await import("../src/dashboard/commercial-features.ts").catch(() => null);
const featureNavigation = (featureModule as unknown as {
  commercialFeatureNavigation: (capabilities: DashboardPlanCapabilities | null | undefined) => Array<{
    id: "calendario" | "crm";
    label: string;
    available: boolean;
    requiredPlan: "Semestral" | "Anual";
    lockedMessage: string;
  }>;
} | null)?.commercialFeatureNavigation;
const resolveFeatureClick = (featureModule as unknown as {
  resolveCommercialFeatureClick: (item: { id: "calendario" | "crm"; available: boolean; requiredPlan: "Semestral" | "Anual"; lockedMessage: string }) => unknown;
} | null)?.resolveCommercialFeatureClick;

function navigation(capabilities: DashboardPlanCapabilities | null | undefined) {
  assert.equal(typeof featureNavigation, "function", "commercial feature navigation should be implemented");
  return featureNavigation!(capabilities);
}

function click(item: { id: "calendario" | "crm"; available: boolean; requiredPlan: "Semestral" | "Anual"; lockedMessage: string }) {
  assert.equal(typeof resolveFeatureClick, "function", "commercial feature click behavior should be implemented");
  return resolveFeatureClick!(item);
}

const monthlyCapabilities: DashboardPlanCapabilities = {
  overview: true,
  team: true,
  monitoring: true,
  automaticScheduling: false,
  intelligentCrm: false,
};

test("commercial sidebar locks scheduling and CRM on monthly while explaining each required tier", () => {
  assert.deepEqual(navigation(monthlyCapabilities), [
    {
      id: "calendario",
      label: "Calendário",
      available: false,
      requiredPlan: "Semestral",
      lockedMessage: "Esse conteúdo só está disponível a partir do plano Semestral.",
    },
    {
      id: "crm",
      label: "CRM",
      available: false,
      requiredPlan: "Anual",
      lockedMessage: "Esse conteúdo só está disponível a partir do plano Anual.",
    },
  ]);
});

test("commercial sidebar consumes capability flags for semiannual and annual access", () => {
  const semiannual = navigation({
    ...monthlyCapabilities,
    automaticScheduling: true,
  });
  const annual = navigation({
    ...monthlyCapabilities,
    automaticScheduling: true,
    intelligentCrm: true,
  });

  assert.deepEqual(semiannual.map(({ available }) => available), [true, false]);
  assert.deepEqual(annual.map(({ available }) => available), [true, true]);
});

test("commercial sidebar fails closed when capabilities are missing and does not retain another organization's grants", () => {
  const annualOrganization = navigation({
    ...monthlyCapabilities,
    automaticScheduling: true,
    intelligentCrm: true,
  });
  const unknownPlanOrganization = navigation(null);

  assert.deepEqual(annualOrganization.map(({ available }) => available), [true, true]);
  assert.deepEqual(unknownPlanOrganization.map(({ available }) => available), [false, false]);
});

test("locked commercial feature click shows the tier message while an enabled item navigates", () => {
  const [calendar] = navigation(monthlyCapabilities);
  const [calendarForSemiannual] = navigation({ ...monthlyCapabilities, automaticScheduling: true });

  assert.deepEqual(click(calendar), {
    type: "locked",
    id: "calendario",
    requiredPlan: "Semestral",
    message: "Esse conteúdo só está disponível a partir do plano Semestral.",
  });
  assert.deepEqual(click(calendarForSemiannual), { type: "navigate", id: "calendario" });
});
