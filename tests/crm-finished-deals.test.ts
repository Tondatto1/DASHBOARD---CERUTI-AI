import assert from "node:assert/strict";
import test from "node:test";
import type { CrmDealRecord } from "../src/dashboard/crm/api";
import { filterFinishedDeals, finishedDealOutcomePresentation, formatFinishedDealCloseDate, summarizeFinishedDeals } from "../src/dashboard/crm/finished-deals";

function record(overrides: Record<string, unknown> = {}): CrmDealRecord {
  return {
    deal: {
      id: "deal-1", organizationId: "org-1", pipelineId: "pipeline-1", stageId: "stage-1", ownerMembershipId: "member-1",
      customerId: "customer-1", farmId: "farm-1", title: "Safra de soja", estimatedAmount: "12000.00", actualAmount: "10000.00",
      currency: "BRL", priority: "HIGH", probabilityOverride: null, expectedCloseOn: "2027-02-01", outcome: "WON", closedAt: "2026-11-09T20:00:00Z",
      closedByMembershipId: "member-1", creditedMembershipId: null, lostReason: null, source: null, notes: null, version: 1,
      createdAt: "2026-10-01T12:00:00Z", updatedAt: "2026-11-09T20:00:00Z", archivedAt: null,
      ...overrides,
    },
    stage: { id: "stage-1", organizationId: "org-1", pipelineId: "pipeline-1", name: "Negociação", sortOrder: 1, color: null, defaultProbability: 70, isActive: true, version: 1 },
    customer: { id: "customer-1", displayName: "Fazendas Exemplo" },
    farm: { id: "farm-1", name: "Sítio Central", municipality: "Dourados", state: "MS" },
  };
}

test("finished outcomes have Portuguese labels and a nontechnical fallback", () => {
  assert.deepEqual(finishedDealOutcomePresentation("WON"), { label: "Ganho", tone: "won" });
  assert.deepEqual(finishedDealOutcomePresentation("LOST"), { label: "Perdido", tone: "lost" });
  assert.deepEqual(finishedDealOutcomePresentation("REOPENED"), { label: "Resultado indisponível", tone: "unknown" });
});

test("finished summaries count outcomes and sum only known won amounts", () => {
  assert.deepEqual(summarizeFinishedDeals([
    record(),
    record({ id: "deal-2", outcome: "WON", actualAmount: "0.1250" }),
    record({ id: "deal-3", outcome: "LOST", actualAmount: "900000.00" }),
  ]), { wonCount: 2, lostCount: 1, wonRevenue: "10000.1250", winRate: 2 / 3 * 100 });
  assert.equal(summarizeFinishedDeals([record({ actualAmount: null })]).wonRevenue, null);
  assert.equal(summarizeFinishedDeals([record({ actualAmount: "malformed" })]).wonRevenue, null);
  assert.deepEqual(summarizeFinishedDeals([]), { wonCount: 0, lostCount: 0, wonRevenue: "0.0000", winRate: null });
});

test("finished deals filter by outcome, owner, and effective closed date, never expected date", () => {
  const won = record();
  const lost = record({ id: "deal-2", outcome: "LOST", closedAt: "2026-11-10T01:00:00Z", expectedCloseOn: "2026-01-01" });
  const noCloseDate = record({ id: "deal-3", closedAt: null, expectedCloseOn: "2026-11-09" });
  assert.deepEqual(filterFinishedDeals([won, lost, noCloseDate], { outcome: "LOST", ownerMembershipId: "member-1" }), [lost]);
  assert.deepEqual(filterFinishedDeals([won, lost, noCloseDate], { outcome: "LOST", closeFrom: "2026-11-09", closeTo: "2026-11-09" }), [lost]);
  assert.deepEqual(filterFinishedDeals([won, lost, noCloseDate], { closeFrom: "2026-11-09", closeTo: "2026-11-09" }), [lost, won]);
  assert.deepEqual(filterFinishedDeals([won, lost, noCloseDate], { closeFrom: "2026-11-10", closeTo: "2026-11-10" }), []);
  assert.equal(filterFinishedDeals([record({ ownerMembershipId: "member-2" })], { ownerMembershipId: "member-1" }).length, 0);
});

test("effective closure dates format safely in São Paulo timezone", () => {
  assert.equal(formatFinishedDealCloseDate("2026-11-10T01:00:00Z"), "09/11/2026");
  assert.equal(formatFinishedDealCloseDate(null), null);
  assert.equal(formatFinishedDealCloseDate("invalid"), null);
});
