import type { DashboardPlanCapabilities } from "../auth/api";

export const commercialFeatureNavigation = (capabilities: DashboardPlanCapabilities | null | undefined) => [
  {
    id: "calendario" as const,
    label: "Calendário",
    available: capabilities?.automaticScheduling === true,
    requiredPlan: "Semestral" as const,
    lockedMessage: "Esse conteúdo só está disponível a partir do plano Semestral.",
  },
  {
    id: "crm" as const,
    label: "CRM",
    available: capabilities?.intelligentCrm === true,
    requiredPlan: "Anual" as const,
    lockedMessage: "Esse conteúdo só está disponível a partir do plano Anual.",
  },
];

export type CommercialFeatureNavigationItem = ReturnType<typeof commercialFeatureNavigation>[number];

export function resolveCommercialFeatureClick(item: CommercialFeatureNavigationItem) {
  return item.available
    ? { type: "navigate" as const, id: item.id }
    : {
      type: "locked" as const,
      id: item.id,
      requiredPlan: item.requiredPlan,
      message: item.lockedMessage,
    };
}
