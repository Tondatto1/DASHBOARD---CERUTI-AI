import type { DashboardOverview } from "../auth/api";

export type CapacityRequestStatus = "loading" | "ready" | "error";

export function capacityDisplayState(
  status: CapacityRequestStatus,
  overview: DashboardOverview | null,
) {
  if (status === "loading") {
    return { kind: "loading" as const, label: "Carregando capacidade..." };
  }
  if (status === "error" || !overview || !overview.capacity) {
    return { kind: "error" as const, label: "Capacidade indisponível" };
  }
  return {
    kind: "ready" as const,
    activeCount: overview.capacity.activeCollaborators,
    contractedSeats: overview.capacity.contractedSeats,
    availableSeats: overview.capacity.availableSeats,
  };
}
