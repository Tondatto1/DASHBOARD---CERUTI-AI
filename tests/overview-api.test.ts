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
  usage: { activeCollaborators: 3 },
  plans: {
    generatedCount: 8,
    previousPeriodCount: 5,
    primaryCategory: "Preço",
    byCategory: [
      { category: "Preço", generatedCount: 5 },
      { category: "Prazo", generatedCount: 3 },
    ],
  },
  attentionRequired: [
    { membershipId: "membership-1", lastUsedAt: null },
  ],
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

  const result = await getDashboardOverview("at_test", "org-1", "7d");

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

test("overview client preserves the API attention list for aggregate alert rendering", async () => {
  installFetch(async () => Response.json({ data: overview }));

  const result = await getDashboardOverview("at_test", "org-1", "7d");

  assert.deepEqual(result.attentionRequired, [
    { membershipId: "membership-1", lastUsedAt: null },
  ]);
});

test("null primary category renders an explicit empty category state", () => {
  assert.deepEqual(categoryPresentation(null), {
    kind: "empty",
    label: "Nenhuma categoria registrada",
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
