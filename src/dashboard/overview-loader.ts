import type { DashboardOverviewSelection } from "../auth/api";

export function overviewSelectionKey(
  organizationId: string,
  selection: DashboardOverviewSelection,
) {
  return JSON.stringify([organizationId, selection]);
}

export function overviewRequestView<T>(
  status: "loading" | "ready" | "error",
  loadedKey: string | null,
  currentKey: string,
  overview: T | null,
) {
  if (loadedKey !== currentKey) {
    return { status: "loading" as const, overview: null };
  }
  return { status, overview };
}

export function createLatestOverviewLoader() {
  let latestRequest = 0;

  return {
    async run<T>(load: () => Promise<T>): Promise<T | undefined> {
      const requestId = ++latestRequest;
      try {
        const result = await load();
        return requestId === latestRequest ? result : undefined;
      } catch (error) {
        if (requestId !== latestRequest) return undefined;
        throw error;
      }
    },
  };
}
