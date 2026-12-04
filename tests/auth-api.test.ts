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

test.afterEach(async () => {
  await logout("at_test").catch(() => undefined);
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
          accessState: "ACTIVE",
          operationalAccess: true,
          financialAccess: false,
          recoveryAvailable: false,
          requiresOwner: false,
          plan: "annual",
          capabilities: {
            overview: true,
            team: true,
            monitoring: true,
            automaticScheduling: true,
            intelligentCrm: true,
          },
        },
        availableOrganizations: [{ id: "org-1", name: "Org 1", role: "SELLER" }],
      },
    });
  });

  const result = await getDashboardSession("at_test", "org-1");

  assert.equal(result.organization.id, "org-1");
  assert.equal(result.organization.plan, "annual");
  assert.equal(result.organization.operationalAccess, true);
  assert.equal(result.organization.financialAccess, false);
  assert.equal(result.organization.recoveryAvailable, false);
  assert.deepEqual(result.organization.capabilities, {
    overview: true,
    team: true,
    monitoring: true,
    automaticScheduling: true,
    intelligentCrm: true,
  });
  assert.equal(result.currentUserAgentAccessStatus, "PROVISIONING");
  assert.deepEqual(result.availableOrganizations, [{ id: "org-1", name: "Org 1", role: "SELLER" }]);
  const headers = new Headers(request?.init?.headers);
  assert.equal(headers.get("authorization"), "Bearer at_test");
  assert.equal(headers.get("x-organization-id"), "org-1");
  assert.equal(request?.init?.credentials, "include");
});

test("dashboard session preserves backend capabilities for a null plan from an unknown billing frequency", async () => {
  installFetch(async () => Response.json({
    ok: true,
    data: {
      userId: "user-1",
      organization: {
        id: "org-unknown",
        name: "Org Unknown",
        membershipId: "membership-unknown",
        roles: ["OWNER"],
        dashboardAccessMode: "FULL",
        plan: null,
        capabilities: {
          overview: true,
          team: true,
          monitoring: true,
          automaticScheduling: false,
          intelligentCrm: false,
        },
      },
      availableOrganizations: [{ id: "org-unknown", name: "Org Unknown", role: "OWNER" }],
    },
  }));

  const result = await getDashboardSession("at_test", "org-unknown");

  assert.equal(result.organization.plan, null);
  assert.deepEqual(result.organization.capabilities, {
    overview: true,
    team: true,
    monitoring: true,
    automaticScheduling: false,
    intelligentCrm: false,
  });
});

test("restricted SELLER session preserves access flags but exposes no manager billing contact", async () => {
  globalThis.fetch = (async () => Response.json({ ok: true, data: {
    userId: "seller-1", managerContact: null, currentUserAgentAccessStatus: null,
    organization: {
      id: "org-restricted", name: "Restricted", membershipId: "seller-member", roles: ["SELLER"],
      dashboardAccessMode: "RECOVERY_ONLY", accessState: "CONTRACT_REQUIRES_REGULARIZATION",
      operationalAccess: false, financialAccess: false, recoveryAvailable: false, requiresOwner: true,
      plan: null, capabilities: { overview: false, team: false, monitoring: false, automaticScheduling: false, intelligentCrm: false },
    },
    availableOrganizations: [{ id: "org-restricted", name: "Restricted", role: "SELLER" }],
  } })) as typeof fetch;
  const session = await getDashboardSession("at_test", "org-restricted");
  assert.equal(session.organization.operationalAccess, false);
  assert.equal(session.organization.financialAccess, false);
  assert.equal(session.organization.recoveryAvailable, false);
  assert.equal(session.organization.requiresOwner, true);
  assert.equal(session.currentUserAgentAccessStatus, null);
  assert.equal(session.managerContact, null);
  assert.equal("price" in session.organization, false);
});

test("dashboard session updates commercial capabilities when the selected organization changes", async () => {
  installFetch(async (_input, init) => {
    const organizationId = new Headers(init?.headers).get("x-organization-id");
    const annual = organizationId === "org-annual";
    return Response.json({
      ok: true,
      data: {
        userId: "user-1",
        organization: {
          id: organizationId,
          name: annual ? "Annual Org" : "Monthly Org",
          membershipId: `membership-${organizationId}`,
          roles: [annual ? "OWNER" : "SELLER"],
          dashboardAccessMode: "FULL",
          plan: annual ? "annual" : "monthly",
          capabilities: {
            overview: true,
            team: true,
            monitoring: true,
            automaticScheduling: annual,
            intelligentCrm: annual,
          },
        },
        availableOrganizations: [],
      },
    });
  });

  const annual = await getDashboardSession("at_test", "org-annual");
  const monthly = await getDashboardSession("at_test", "org-monthly");

  assert.equal(annual.organization.plan, "annual");
  assert.equal(annual.organization.capabilities.intelligentCrm, true);
  assert.equal(monthly.organization.plan, "monthly");
  assert.deepEqual(monthly.organization.capabilities, {
    overview: true,
    team: true,
    monitoring: true,
    automaticScheduling: false,
    intelligentCrm: false,
  });
});

test("dashboard session defaults all capability flags off when a payload omits them", async () => {
  installFetch(async () => Response.json({
    ok: true,
    data: {
      userId: "user-1",
      organization: {
        id: "org-legacy",
        name: "Legacy Org",
        membershipId: "membership-legacy",
        roles: ["OWNER"],
        dashboardAccessMode: "FULL",
      },
      availableOrganizations: [],
    },
  }));

  const result = await getDashboardSession("at_test", "org-legacy");

  assert.equal(result.organization.plan, null);
  assert.deepEqual(result.organization.capabilities, {
    overview: false,
    team: false,
    monitoring: false,
    automaticScheduling: false,
    intelligentCrm: false,
  });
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
