import assert from "node:assert/strict";
import { test } from "node:test";
import { loadCrmExecutiveData, loadCrmGoalsData } from "../src/dashboard/crm/commercial-loader.ts";

test("executive panel loads only metrics and never requests disabled goals endpoints", async () => {
  const calls: string[] = [];
  const client = {
    listGoals: async () => { calls.push("goals"); throw new Error("CRM_FEATURE_DISABLED"); },
    goalPerformance: async () => { calls.push("goalPerformance"); throw new Error("CRM_FEATURE_DISABLED"); },
    commercialMetrics: async () => { calls.push("commercialMetrics"); return { open: { count: 3, estimatedAmount: "1200.00" } }; },
    salespersonMetrics: async () => { calls.push("salespeople"); return { items: [{ ownerMembershipId: "member-1" }] }; },
    pipelineMetrics: async () => { calls.push("pipelineMetrics"); return { items: [{ stageId: "s1", count: 3 }] }; },
  };
  const result = await loadCrmExecutiveData(client as never, { from: "2026-10-01", to: "2026-11-01" }, "pipeline-1");
  assert.equal((result.metrics?.open as { count: number } | undefined)?.count, 3);
  assert.equal(result.pipelineMetrics.length, 1);
  assert.equal(result.people.length, 1);
  assert.deepEqual(calls.sort(), ["commercialMetrics", "pipelineMetrics", "salespeople"]);
  assert.deepEqual(result.errors, []);
});

test("executive metrics request uses the selected period without unsupported API priority filters", async () => {
  const periods: unknown[] = [];
  const client = {
    commercialMetrics: async (query: { from: string; to: string }) => { periods.push(query); return {}; },
    salespersonMetrics: async () => ({ items: [] }),
    pipelineMetrics: async () => ({ items: [] }),
  };
  await loadCrmExecutiveData(client as never, { from: "2026-11-01", to: "2026-12-01" }, "pipeline-1");
  assert.deepEqual(periods, [{ from: "2026-11-01", to: "2026-12-01" }]);
});

test("goals view loads goals and performance separately from executive aggregates", async () => {
  const calls: string[] = [];
  const client = {
    listGoals: async () => { calls.push("goals"); return { items: [{ id: "goal-1" }] }; },
    goalPerformance: async () => { calls.push("goalPerformance"); return { items: [{ goal: { id: "goal-1" } }] }; },
    commercialMetrics: async () => { calls.push("commercialMetrics"); return {}; },
    salespersonMetrics: async () => { calls.push("salespeople"); return { items: [] }; },
    pipelineMetrics: async () => { calls.push("pipelineMetrics"); return { items: [] }; },
  };
  const result = await loadCrmGoalsData(client as never, { from: "2026-10-01", to: "2026-11-01" });
  assert.equal(result.goals.length, 1);
  assert.equal(result.performance.length, 1);
  assert.deepEqual(calls.sort(), ["goalPerformance", "goals"]);
  assert.deepEqual(result.errors, []);
});
