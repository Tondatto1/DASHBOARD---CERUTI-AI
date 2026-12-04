import type { DashboardOverviewSelection } from "../auth/api";
import { dashboardKeys } from './keys';

export function overviewSelectionKey(
  organizationId: string,
  selection: DashboardOverviewSelection,
) {
  return JSON.stringify(dashboardKeys.overview(organizationId, selection));
}

export function overviewRequestView<T>(
  status: "loading" | "ready" | "error",
  loadedKey: string | null,
  currentKey: string,
  overview: T | null,
) {
  if (loadedKey !== currentKey) {
    const organizationFor = (key: string | null) => {
      if (!key) return null;
      try { return JSON.parse(key)[1] as string; } catch { return null; }
    };
    const sameOrganization = organizationFor(loadedKey) === organizationFor(currentKey);
    if (overview && sameOrganization) return {
      status: 'ready' as const,
      overview,
      stale: true,
      refreshing: status === 'loading',
      refreshError: status === 'error',
    };
    return { status: "loading" as const, overview: null, stale: false, refreshing: false, refreshError: false };
  }
  if (overview && status === 'loading') {
    return { status: 'ready' as const, overview, stale: false, refreshing: true, refreshError: false };
  }
  if (overview && status === 'error') {
    return { status: 'ready' as const, overview, stale: false, refreshing: false, refreshError: true };
  }
  return { status, overview, stale: false, refreshing: false, refreshError: false };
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
