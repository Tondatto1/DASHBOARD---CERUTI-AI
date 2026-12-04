import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../src/auth/api.ts";
import {
  loginErrorMessage,
  rememberSelectedOrganizationId,
  resolveSessionError,
  resolveSessionResponse,
} from "../src/auth/session.ts";

const session = {
  userId: "user-1",
  organization: {
    id: "org-1",
    name: "Org 1",
    membershipId: "membership-1",
    roles: ["OWNER" as const],
    dashboardAccessMode: "FULL" as const,
    plan: null,
    capabilities: { overview: false, team: false, monitoring: false, automaticScheduling: false, intelligentCrm: false },
  },
  availableOrganizations: [{ id: "org-1", name: "Org 1", role: "OWNER" as const }],
};

test("a single organization follows the API-selected context", () => {
  const result = resolveSessionResponse(session);

  assert.deepEqual(result, { kind: "authenticated", session });
});

test("multiple organizations require an explicit choice and never pick the first", () => {
  const result = resolveSessionResponse({
    ...session,
    availableOrganizations: [
      { id: "org-1", name: "Org 1", role: "OWNER" as const },
      { id: "org-2", name: "Org 2", role: "SELLER" as const },
    ],
  });

  assert.deepEqual(result, {
    kind: "organization-selection",
    organizations: [
      { id: "org-1", name: "Org 1", role: "OWNER" },
      { id: "org-2", name: "Org 2", role: "SELLER" },
    ],
  });
});

test("selection-required without organization data fails closed", () => {
  const result = resolveSessionError(new ApiError(
    "Selecione uma organizacao para continuar.",
    409,
    "ORGANIZATION_SELECTION_REQUIRED",
    { availableOrganizations: [
      { id: "org-1", name: "Org 1", role: "OWNER" },
      { id: "org-2", name: "Org 2", role: "SELLER" },
    ] },
  ));

  assert.deepEqual(result, {
    kind: "organization-selection",
    organizations: [
      { id: "org-1", name: "Org 1", role: "OWNER" },
      { id: "org-2", name: "Org 2", role: "SELLER" },
    ],
  });
});

test("cross-tenant 404 remains a generic error without organization data", () => {
  const result = resolveSessionError(new ApiError(
    "Organizacao nao encontrada.",
    404,
    "DASHBOARD_TENANT_NOT_FOUND",
    { availableOrganizations: [{ id: "org-secret", name: "Secret Org" }] },
  ));

  assert.deepEqual(result, { kind: "error" });
});

test("remembering an organization stores only its ID", () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };

  rememberSelectedOrganizationId(storage, "org-2");

  assert.deepEqual([...values.entries()], [["ceruti_selected_organization_id", "org-2"]]);
});

test("login failures always use generic copy", () => {
  assert.equal(loginErrorMessage(new ApiError("E-mail ou senha invalidos.", 401, "INVALID_CREDENTIALS")), "E-mail ou senha inválidos.");
  assert.equal(loginErrorMessage(new Error("network")), "E-mail ou senha inválidos.");
});
