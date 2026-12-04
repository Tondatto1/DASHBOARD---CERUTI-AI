import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

import * as recoveryPlans from "../src/dashboard/recovery-plans.ts";
import type { DashboardRecoveryPlanOption } from "../src/auth/api.ts";

const catalog: DashboardRecoveryPlanOption[] = [
  { frequency: "monthly", contractedSeats: 2, monthlyAmount: "100.0000", totalAmount: "100.0000" },
  { frequency: "monthly", contractedSeats: 3, monthlyAmount: "150.0000", totalAmount: "150.0000" },
  { frequency: "semiannual", contractedSeats: 2, monthlyAmount: "80.0000", totalAmount: "480.0000" },
  { frequency: "semiannual", contractedSeats: 3, monthlyAmount: "120.0000", totalAmount: "720.0000" },
  { frequency: "annual", contractedSeats: 2, monthlyAmount: "60.0000", totalAmount: "720.0000" },
  { frequency: "annual", contractedSeats: 3, monthlyAmount: "90.0000", totalAmount: "1080.0000" },
];

test("formats catalog amounts as BRL in pt-BR without inventing missing values", () => {
  const format = recoveryPlans.formatRecoveryAmount;
  assert.equal(typeof format, "function");
  assert.match((format as (value: string | null) => string | null)("1080.0000") ?? "", /R\$\s?1\.080,00/u);
  assert.equal((format as (value: string | null) => string | null)(null), null);
  assert.equal((format as (value: string | null) => string | null)("not-a-price"), null);
});

test("returns only available catalog frequencies and exact plan price for the selected seats", () => {
  const frequencies = recoveryPlans.availableRecoveryFrequencies;
  const lookup = recoveryPlans.findRecoveryPlan;
  assert.equal(typeof frequencies, "function");
  assert.equal(typeof lookup, "function");
  assert.deepEqual((frequencies as (plans: DashboardRecoveryPlanOption[]) => string[])(catalog), ["monthly", "semiannual", "annual"]);
  assert.deepEqual((lookup as (plans: DashboardRecoveryPlanOption[], frequency: string, seats: number) => DashboardRecoveryPlanOption | null)(catalog, "semiannual", 3), catalog[3]);
  assert.equal((lookup as (plans: DashboardRecoveryPlanOption[], frequency: string, seats: number) => DashboardRecoveryPlanOption | null)(catalog, "annual", 9), null);
});

test("seat choices come from the API catalog and exclude quantities below occupied seats", () => {
  const choices = recoveryPlans.availableRecoverySeats;
  assert.equal(typeof choices, "function");
  const seats = (choices as (plans: DashboardRecoveryPlanOption[], frequency: string, occupied: number) => number[])(catalog, "annual", 3);
  assert.deepEqual(seats, [3]);
  assert.deepEqual((choices as (plans: DashboardRecoveryPlanOption[], frequency: string, occupied: number) => number[])(catalog, "semiannual", 1), [2, 3]);
});

test("changing billing frequency preserves the chosen seats only when the exact catalog combination exists", () => {
  const select = recoveryPlans.findRecoveryPlanForFrequency;
  assert.equal(typeof select, "function");
  assert.equal((select as (plans: DashboardRecoveryPlanOption[], frequency: string, preferredSeats: number, occupiedSeats: number) => DashboardRecoveryPlanOption | null)(catalog, "annual", 3, 2), catalog[5]);
  assert.equal((select as (plans: DashboardRecoveryPlanOption[], frequency: string, preferredSeats: number, occupiedSeats: number) => DashboardRecoveryPlanOption | null)(catalog, "annual", 2, 3), null);
  assert.equal((select as (plans: DashboardRecoveryPlanOption[], frequency: string, preferredSeats: number, occupiedSeats: number) => DashboardRecoveryPlanOption | null)(catalog, "annual", 9, 4), null);
});

test("checkout uses the shared accessible modal and mutations happen only after explicit confirmation", () => {
  const source = readFileSync(new URL("../src/components/RestrictedDashboard.tsx", import.meta.url), "utf8");
  assert.match(source, /import \{ DashboardModal \} from "\.\/DashboardModal"/u);
  assert.match(source, /modalMode === "checkout" && <DashboardModal/u);
  assert.match(source, /modalMode === "attempt" && attempt && attemptFeedback && <DashboardModal/u);
  assert.match(source, /onClose=\{closeModal\}/u);
  assert.match(source, /if \(busy\) return;[\s\S]*setModalMode\(null\)/u);
  assert.match(source, /aria-label="Fechar checkout"[\s\S]*disabled=\{busy\}/u);
  assert.match(source, />Cancelar<\/button>/u);
  assert.match(source, /Confirmar e pagar/u);
  assert.match(source, /onClick=\{\(\) => void submit\(purchaseKind\)\}/u);
  assert.match(source, /startCheckout\("renew"\)/u);
  assert.match(source, /Renovar assinatura/u);
  assert.match(source, /Comparar planos/u);
  assert.match(source, /Revisar alteração/u);
  assert.match(source, /Acompanhar pagamento/u);
  assert.match(source, /findRecoveryPlan\(options\.plans, frequency, selectedSeats\)/u);
  assert.match(source, /setPlanKey\(`\$\{frequency\}:\$\{nextPlan\?\.contractedSeats \?\? selectedSeats\}`\)/u);
  assert.match(source, /Esta periodicidade não oferece uma combinação/u);
  assert.doesNotMatch(source, /onClick=\{\(\) => void submit\("change"\)\}/u);
});
