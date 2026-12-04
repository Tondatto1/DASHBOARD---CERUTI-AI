import assert from "node:assert/strict";
import { test } from "node:test";

import { whatsappStatusLabel } from "../src/auth/session.ts";

test("maps the API current user access status to Configurando WhatsApp", () => {
  assert.equal(whatsappStatusLabel({
    userId: "user-1",
    currentUserAgentAccessStatus: "PROVISIONING",
    organization: {
      id: "org-1",
      name: "Org 1",
      membershipId: "membership-1",
      roles: ["OWNER"],
      dashboardAccessMode: "FULL",
      plan: null,
      capabilities: { overview: false, team: false, monitoring: false, automaticScheduling: false, intelligentCrm: false },
      whatsappStatus: "PROVISIONING",
    },
    availableOrganizations: [{ id: "org-1", name: "Org 1" }],
  }), "Configurando WhatsApp");
});

test("does not invent a WhatsApp status when the API omits it", () => {
  assert.equal(whatsappStatusLabel({
    userId: "user-1",
    organization: {
      id: "org-1",
      name: "Org 1",
      membershipId: "membership-1",
      roles: ["SELLER"],
      dashboardAccessMode: "FULL",
      plan: null,
      capabilities: { overview: false, team: false, monitoring: false, automaticScheduling: false, intelligentCrm: false },
    },
    availableOrganizations: [{ id: "org-1", name: "Org 1", role: "SELLER" }],
  }), undefined);
});
