import assert from "node:assert/strict";
import { test } from "node:test";

import {
  ApiError,
  getDashboardSession,
  login,
  logout,
  refresh,
} from "../src/auth/api.ts";

const originalFetch = globalThis.fetch;

function installFetch(handler: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>) {
  globalThis.fetch = handler as typeof fetch;
}

test.afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("login sends credentials only to the API and returns the access token", async () => {
  let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  installFetch(async (input, init) => {
    request = { input, init };
    return Response.json({
      ok: true,
      session: { accessToken: "at_test", accessExpiresAt: "2026-09-14T12:15:00.000Z" },
    });
  });

  const result = await login(" OWNER@example.com ", "shared-password");

  assert.equal(result.accessToken, "at_test");
  assert.equal(request?.input, "/identity/login");
  assert.equal(request?.init?.credentials, "include");
  assert.deepEqual(JSON.parse(String(request?.init?.body)), {
    email: " OWNER@example.com ",
    password: "shared-password",
  });
});

test("refresh uses the HttpOnly cookie and does not require a stored token", async () => {
  let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  installFetch(async (input, init) => {
    request = { input, init };
    return Response.json({
      ok: true,
      session: { accessToken: "at_refreshed", accessExpiresAt: "2026-09-14T12:15:00.000Z" },
    });
  });

  const result = await refresh();

  assert.equal(result.accessToken, "at_refreshed");
  assert.equal(request?.input, "/identity/refresh");
  assert.equal(request?.init?.credentials, "include");
});

test("dashboard session sends the bearer and explicit organization header", async () => {
  let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  installFetch(async (input, init) => {
    request = { input, init };
    return Response.json({
      ok: true,
      data: {
        userId: "user-1",
        currentUserAgentAccessStatus: "PROVISIONING",
        organization: {
          id: "org-1",
          name: "Org 1",
          membershipId: "membership-1",
          roles: ["SELLER"],
          dashboardAccessMode: "FULL",
        },
        availableOrganizations: [{ id: "org-1", name: "Org 1", role: "SELLER" }],
      },
    });
  });

  const result = await getDashboardSession("at_test", "org-1");

  assert.equal(result.organization.id, "org-1");
  assert.equal(result.currentUserAgentAccessStatus, "PROVISIONING");
  assert.deepEqual(result.availableOrganizations, [{ id: "org-1", name: "Org 1", role: "SELLER" }]);
  const headers = new Headers(request?.init?.headers);
  assert.equal(headers.get("authorization"), "Bearer at_test");
  assert.equal(headers.get("x-organization-id"), "org-1");
  assert.equal(request?.init?.credentials, "include");
});

test("organization selection errors expose the list returned at the error root", async () => {
  installFetch(async () => Response.json(
    {
      ok: false,
      error: {
        code: "ORGANIZATION_SELECTION_REQUIRED",
        availableOrganizations: [
          { id: "org-1", name: "Org 1", role: "OWNER" },
          { id: "org-2", name: "Org 2", role: "SELLER" },
        ],
      },
    },
    { status: 409 },
  ));

  await assert.rejects(
    () => getDashboardSession("at_test"),
    (error: unknown) => error instanceof ApiError
      && error.code === "ORGANIZATION_SELECTION_REQUIRED"
      && error.status === 409
      && Array.isArray((error.details as { availableOrganizations?: unknown })?.availableOrganizations),
  );
});

test("API errors preserve the code for session routing but expose no raw response to callers", async () => {
  installFetch(async () => Response.json(
    { ok: false, error: { code: "INVALID_CREDENTIALS", message: "E-mail ou senha invalidos." } },
    { status: 401 },
  ));

  await assert.rejects(
    () => login("unknown@example.com", "wrong"),
    (error: unknown) => error instanceof ApiError
      && error.code === "INVALID_CREDENTIALS"
      && error.status === 401,
  );
});

test("logout sends the access bearer and includes cookies", async () => {
  let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  installFetch(async (input, init) => {
    request = { input, init };
    return Response.json({ ok: true });
  });

  await logout("at_test");

  assert.equal(request?.input, "/identity/logout");
  assert.equal(new Headers(request?.init?.headers).get("authorization"), "Bearer at_test");
  assert.equal(request?.init?.credentials, "include");
});
