import assert from "node:assert/strict";
import { test } from "node:test";

import {
  ApiError,
  getDashboardOverview,
  type DashboardOverview,
  type DashboardOverviewPeriod,
} from "../src/auth/api.ts";
import {
  categoryPresentation,
  overviewErrorState,
} from "../src/dashboard/overview.ts";

const originalFetch = globalThis.fetch;

function installFetch(handler: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>) {
  globalThis.fetch = handler as typeof fetch;
}

const overview: DashboardOverview = {
  capacity: {
    activeCollaborators: 4,
    contractedSeats: 10,
    occupiedSeats: 6,
    availableSeats: 4,
  },
  usage: {
    activeCollaborators: 3,
    totalCollaborators: 4,
    activityType: "FIELD_PLAN_GENERATED",
    members: [
      { membershipId: "member-1", name: "Ana Souza", phoneE164: "+5511999990000", plansGenerated: 7 },
      { membershipId: "member-2", name: "Bia Lima", phoneE164: null, plansGenerated: 4 },
      { membershipId: "member-3", name: "Caio Reis", phoneE164: "+5511888880000", plansGenerated: 1 },
    ],
  },
  plans: {
    generatedCount: 8,
    previousPeriodCount: 5,
    primaryCategory: "Preço",
    byCategory: [
      { category: "Preço", generatedCount: 5 },
      { category: "Prazo", generatedCount: 3 },
    ],
  },
  attentionRequired: {
    count: 1,
    periodDays: 7,
    members: [{
      membershipId: "membership-1",
      name: "Dora Nunes",
      phoneE164: null,
      assignmentId: "assignment-1",
      plansGenerated: 0,
      lastPlanGeneratedAt: null,
      reason: "NO_PLAN_GENERATED_IN_LAST_7_DAYS",
    }],
  },
};

test.afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("overview client reads the real { data } envelope and sends the selected organization", async () => {
  let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  installFetch(async (input, init) => {
    request = { input, init };
    return Response.json({ data: overview });
  });

  const result = await getDashboardOverview("at_test", "org-1", "7d", { role: 'OWNER', membershipId: 'owner-1' });

  assert.deepEqual(result, overview);
  assert.equal(String(request?.input), "/dashboard/overview?period=7d");
  const headers = new Headers(request?.init?.headers);
  assert.equal(headers.get("authorization"), "Bearer at_test");
  assert.equal(headers.get("x-organization-id"), "org-1");
  assert.equal(request?.init?.credentials, "include");
});

test("overview client changes only the requested preset period", async () => {
  const requests: string[] = [];
  installFetch(async (input) => {
    requests.push(String(input));
    return Response.json({ ok: true, data: overview });
  });

  await getDashboardOverview("at_test", "org-1", "15d");
  await getDashboardOverview("at_test", "org-1", "30d");

  assert.deepEqual(requests, [
    "/dashboard/overview?period=15d",
    "/dashboard/overview?period=30d",
  ]);
});

test('SELLER overview accepts the new personal scope and rejects an organization-wide response', async () => {
  const personal: DashboardOverview = {
    ...overview,
    capacity: null,
    usage: {
      activeCollaborators: 1,
      totalCollaborators: 1,
      activityType: 'FIELD_PLAN_GENERATED',
      members: [overview.usage.members[0]!],
    },
    attentionRequired: { count: 0, periodDays: 7, members: [] },
  };
  installFetch(async () => Response.json({ data: personal }));
  const result = await getDashboardOverview('at_test', 'org-1', '7d', { role: 'SELLER', membershipId: 'member-1' });
  assert.equal(result.capacity, null);

  installFetch(async () => Response.json({ data: overview }));
  await assert.rejects(
    () => getDashboardOverview('at_test', 'org-1', '7d', { role: 'SELLER', membershipId: 'member-1' }),
    (error: unknown) => error instanceof ApiError && error.code === 'DASHBOARD_SCOPE_MISMATCH' && error.status === 502,
  );
});

test("overview client rejects unsupported preset periods instead of sending them", async () => {
  await assert.rejects(
    () => getDashboardOverview("at_test", "org-1", "45d" as DashboardOverviewPeriod),
    (error: unknown) => error instanceof ApiError
      && error.code === "INVALID_PERIOD"
      && error.status === 400,
  );
});

test("overview client sends the custom period marker with its date range", async () => {
  let request = "";
  installFetch(async (input) => {
    request = String(input);
    return Response.json({ data: overview });
  });

  await getDashboardOverview("at_test", "org-1", { from: "2026-09-01", to: "2026-09-07" });

  assert.equal(request, "/dashboard/overview?period=custom&from=2026-09-01&to=2026-09-07");
});

test("overview client preserves a null category with an empty real byCategory list", async () => {
  installFetch(async () => Response.json({ data: {
    ...overview,
    plans: {
      ...overview.plans,
      primaryCategory: null,
      byCategory: [],
    },
  } }));

  const result = await getDashboardOverview("at_test", "org-1", "7d");

  assert.equal(result.plans.primaryCategory, null);
  assert.deepEqual(result.plans.byCategory, []);
});

test("overview accepts mixed nullable historical categories, API metadata, and fractional percentages", async () => {
  const byCategory = [
    { category: "PRICE_AND_BUDGET", generatedCount: 4, categoryMetadata: { code: "PRICE_AND_BUDGET", label: "Preço e orçamento", description: "Objeções sobre preço e valor." }, percentage: 50 },
    { category: "OTHER", generatedCount: 1, categoryMetadata: { code: "OTHER", label: "Outras objeções", description: null }, percentage: 12.5 },
    { category: null, generatedCount: 3, categoryMetadata: { code: null, label: "Sem categoria", description: null }, percentage: 37.5 },
  ];
  installFetch(async () => Response.json({ data: {
    ...overview,
    plans: {
      ...overview.plans,
      primaryCategory: "PRICE_AND_BUDGET",
      primaryCategoryMetadata: { code: "PRICE_AND_BUDGET", label: "Preço e orçamento", description: "Objeções sobre preço e valor." },
      byCategory,
    },
  } }));

  const result = await getDashboardOverview("at_test", "org-1", "7d");

  assert.deepEqual(result.plans.byCategory, byCategory);
  assert.equal(result.plans.primaryCategoryMetadata?.label, "Preço e orçamento");
  assert.deepEqual(categoryPresentation(result.plans.primaryCategory, result.plans.primaryCategoryMetadata), {
    kind: "value",
    label: "Preço e orçamento",
  });
});

test("overview parser returns a contractual ApiError when plans are missing", async () => {
  installFetch(async () => Response.json({ data: {
    ...overview,
    plans: undefined,
  } }));

  await assert.rejects(
    () => getDashboardOverview("at_test", "org-1", "7d"),
    (error: unknown) => error instanceof ApiError
      && error.code === "INVALID_API_RESPONSE"
      && error.status === 502,
  );
});

test("overview client preserves the API attention roster and fixed period", async () => {
  installFetch(async () => Response.json({ data: overview }));

  const result = await getDashboardOverview("at_test", "org-1", "7d");

  assert.deepEqual(result.attentionRequired, overview.attentionRequired);
});

test("overview parser accepts empty usage and attention arrays with zero counts", async () => {
  const empty = {
    ...overview,
    usage: { ...overview.usage, activeCollaborators: 0, totalCollaborators: 0, members: [] },
    attentionRequired: { count: 0, periodDays: 7 as const, members: [] },
  };
  installFetch(async () => Response.json({ data: empty }));

  const result = await getDashboardOverview("at_test", "org-1", "7d");

  assert.deepEqual(result.usage.members, []);
  assert.deepEqual(result.attentionRequired, empty.attentionRequired);
});

test("overview parser rejects old aggregate attention shape and inconsistent attention contracts", async () => {
  for (const attentionRequired of [
    [{ membershipId: "member-1", lastUsedAt: null }],
    { count: 1, periodDays: 15, members: [] },
    { count: 2, periodDays: 7, members: [] },
    { count: 1, periodDays: 7, members: [{
      membershipId: "member-1", name: "Eva", phoneE164: null, assignmentId: "assignment-1",
      plansGenerated: 1, lastPlanGeneratedAt: null, reason: "NO_PLAN_GENERATED_IN_LAST_7_DAYS",
    }] },
  ]) {
    installFetch(async () => Response.json({ data: { ...overview, attentionRequired } }));
    await assert.rejects(
      () => getDashboardOverview("at_test", "org-1", "7d"),
      (error: unknown) => error instanceof ApiError && error.code === "INVALID_API_RESPONSE",
    );
  }
});

test("overview client preserves the backend activity roster and plan counts", async () => {
  const usage = {
    activeCollaborators: 1,
    totalCollaborators: 4,
    activityType: "FIELD_PLAN_GENERATED" as const,
    members: [{ membershipId: "member-1", name: "Ana Souza", phoneE164: "+5511999990000", plansGenerated: 7 }],
  };
  installFetch(async () => Response.json({ data: { ...overview, usage } }));

  const result = await getDashboardOverview("at_test", "org-1", "15d");

  assert.deepEqual(result.usage, usage);
});

test("overview parser rejects inconsistent or non-plan activity rosters", async () => {
  for (const usage of [
    { ...overview.usage, members: undefined },
    { ...overview.usage, activityType: "CONVERSATION" },
    { ...overview.usage, totalCollaborators: 2 },
    { ...overview.usage, members: [{ ...overview.usage.members[0], plansGenerated: -1 }] },
  ]) {
    installFetch(async () => Response.json({ data: { ...overview, usage } }));
    await assert.rejects(
      () => getDashboardOverview("at_test", "org-1", "7d"),
      (error: unknown) => error instanceof ApiError && error.code === "INVALID_API_RESPONSE",
    );
  }
});

test("null primary category renders an explicit empty category state", () => {
  assert.deepEqual(categoryPresentation(null), {
    kind: "empty",
    label: "Nenhuma categoria registrada",
  });
  assert.deepEqual(categoryPresentation(null, { code: null, label: "Sem categoria", description: null }), {
    kind: "value",
    label: "Sem categoria",
  });
});

test("overview maps API failures without losing organization selection semantics", () => {
  assert.deepEqual(overviewErrorState(new ApiError("Selecione uma organização.", 409, "ORGANIZATION_SELECTION_REQUIRED")), {
    kind: "organization-selection",
  });
  assert.deepEqual(overviewErrorState(new ApiError("Sem acesso.", 403, "FORBIDDEN")), { kind: "forbidden" });
  assert.deepEqual(overviewErrorState(new ApiError("Não encontrado.", 404, "DASHBOARD_OVERVIEW_NOT_FOUND")), { kind: "not-found" });
  assert.deepEqual(overviewErrorState(new Error("network")), { kind: "error" });
});

test("overview client fails closed when the B1 organization is not selected", async () => {
  await assert.rejects(
    () => getDashboardOverview("at_test", "", "7d"),
    (error: unknown) => error instanceof ApiError
      && error.code === "ORGANIZATION_SELECTION_REQUIRED"
      && error.status === 409,
  );
});
