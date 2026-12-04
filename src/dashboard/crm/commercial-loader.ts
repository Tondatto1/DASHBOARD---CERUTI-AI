import type { CrmGoal, createCrmClient } from "./api";

type Client = Pick<ReturnType<typeof createCrmClient>, "listGoals" | "goalPerformance" | "commercialMetrics" | "salespersonMetrics" | "pipelineMetrics">;
type Row = Record<string, unknown>;

export async function loadCrmExecutiveData(client: Client, period: { from: string; to: string }, pipelineId?: string): Promise<{
  metrics: Row | null; people: Row[]; pipelineMetrics: Row[]; errors: unknown[];
}> {
  const results = await Promise.allSettled([
    client.commercialMetrics(period),
    client.salespersonMetrics(period),
    client.pipelineMetrics(pipelineId),
  ] as const);
  const value = <T,>(index: number): T | null => results[index]?.status === "fulfilled" ? (results[index] as PromiseFulfilledResult<unknown>).value as T : null;
  const metrics = value<Row>(0);
  const people = value<{ items: Row[] }>(1);
  const pipeline = value<{ items: Row[] }>(2);
  return {
    metrics,
    people: Array.isArray(people?.items) ? people.items : [],
    pipelineMetrics: Array.isArray(pipeline?.items) ? pipeline.items : [],
    errors: results.filter((result): result is PromiseRejectedResult => result.status === "rejected").map((result) => result.reason),
  };
}

export async function loadCrmGoalsData(client: Client, period: { from: string; to: string }): Promise<{
  goals: CrmGoal[]; performance: Row[]; errors: unknown[];
}> {
  const results = await Promise.allSettled([client.listGoals(period), client.goalPerformance(period)] as const);
  const goals = results[0]?.status === "fulfilled" ? results[0].value.items : [];
  const performance = results[1]?.status === "fulfilled" ? results[1].value.items : [];
  return {
    goals,
    performance,
    errors: results.filter((result): result is PromiseRejectedResult => result.status === "rejected").map((result) => result.reason),
  };
}
