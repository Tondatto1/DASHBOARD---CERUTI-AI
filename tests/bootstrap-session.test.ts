import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../src/auth/api.ts";
import { resolveInitialSession } from "../src/auth/session.ts";

test("401 INVALID_SESSION during bootstrap ends loading at the login state without retrying", async () => {
  let refreshCalls = 0;

  const result = await resolveInitialSession(
    async () => {
      refreshCalls += 1;
      throw new ApiError("Sessao invalida.", 401, "INVALID_SESSION");
    },
    async () => {
      throw new Error("The dashboard session must not be requested without a refreshed session.");
    },
  );

  assert.deepEqual(result, { kind: "unauthenticated" });
  assert.equal(refreshCalls, 1);
});

test("401 INVALID_SESSION from the initial dashboard session returns to login", async () => {
  let refreshCalls = 0;

  const result = await resolveInitialSession(
    async () => {
      refreshCalls += 1;
      return { accessToken: "at_test", accessExpiresAt: "" };
    },
    async () => {
      throw new ApiError("Sessao invalida.", 401, "INVALID_SESSION");
    },
  );

  assert.deepEqual(result, { kind: "unauthenticated" });
  assert.equal(refreshCalls, 1);
});

test("network failure during bootstrap exits loading as a session error", async () => {
  const result = await resolveInitialSession(
    async () => {
      throw new TypeError("Failed to fetch");
    },
    async () => {
      throw new Error("The dashboard session must not be requested after refresh failure.");
    },
  );

  assert.deepEqual(result, { kind: "error" });
});

test("organization selection remains available during bootstrap", async () => {
  const result = await resolveInitialSession(
    async () => ({ accessToken: "at_test", accessExpiresAt: "" }),
    async () => {
      throw new ApiError(
        "Selecione uma organizacao para continuar.",
        409,
        "ORGANIZATION_SELECTION_REQUIRED",
        { availableOrganizations: [
          { id: "org-1", name: "Org 1", role: "OWNER" },
          { id: "org-2", name: "Org 2", role: "SELLER" },
        ] },
      );
    },
  );

  assert.deepEqual(result, {
    kind: "organization-selection",
    accessToken: "at_test",
    organizations: [
      { id: "org-1", name: "Org 1", role: "OWNER" },
      { id: "org-2", name: "Org 2", role: "SELLER" },
    ],
  });
});

test("cross-tenant 404 remains a generic bootstrap error", async () => {
  const result = await resolveInitialSession(
    async () => ({ accessToken: "at_test", accessExpiresAt: "" }),
    async () => {
      throw new ApiError("Organizacao nao encontrada.", 404, "DASHBOARD_TENANT_NOT_FOUND");
    },
  );

  assert.deepEqual(result, { kind: "error" });
});
