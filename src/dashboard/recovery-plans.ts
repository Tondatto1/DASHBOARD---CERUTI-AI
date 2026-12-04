import type { DashboardPlan, DashboardRecoveryPlanOption } from "../auth/api";
import { formatBillingMoney } from "./billing-presentation";

const frequencyOrder: DashboardPlan[] = ["monthly", "semiannual", "annual"];

export function formatRecoveryAmount(value: string | null | undefined) {
  return formatBillingMoney(value, "BRL");
}

export function availableRecoveryFrequencies(plans: DashboardRecoveryPlanOption[]): DashboardPlan[] {
  return frequencyOrder.filter((frequency) => plans.some((plan) => plan.frequency === frequency));
}

export function findRecoveryPlan(plans: DashboardRecoveryPlanOption[], frequency: string, contractedSeats: number) {
  return plans.find((plan) => plan.frequency === frequency && plan.contractedSeats === contractedSeats) ?? null;
}

export function findRecoveryPlanForFrequency(
  plans: DashboardRecoveryPlanOption[],
  frequency: string,
  preferredSeats: number,
  occupiedSeats: number,
) {
  return plans.find((plan) => plan.frequency === frequency
    && plan.contractedSeats === preferredSeats
    && plan.contractedSeats >= occupiedSeats) ?? null;
}

export function availableRecoverySeats(plans: DashboardRecoveryPlanOption[], frequency: string, occupiedSeats: number) {
  if (!Number.isSafeInteger(occupiedSeats) || occupiedSeats < 0) return [];
  return [...new Set(plans.filter((plan) => plan.frequency === frequency && plan.contractedSeats >= occupiedSeats)
    .map((plan) => plan.contractedSeats).filter((seats) => Number.isSafeInteger(seats) && seats >= 0))].sort((a, b) => a - b);
}
