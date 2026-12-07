import assert from "node:assert/strict";
import { test } from "node:test";
import { deleteCrmBrlDigit, formatCrmBrl, formatCrmBrlCompact, maskCrmBrlInput, maskCrmBrlPrecisionInput, parseCrmBrl } from "../src/dashboard/crm/money.ts";

test("CRM BRL parser preserves cents and four decimal places without floating point", () => {
  assert.equal(parseCrmBrl("R$ 100.000,00"), "100000.00");
  assert.equal(parseCrmBrl("1.234,5678"), "1234.5678");
  assert.equal(parseCrmBrl("100000,00"), "100000.00");
  assert.equal(parseCrmBrl(""), null);
});

test("CRM BRL parser rejects ambiguous and malformed grouping", () => {
  assert.throws(() => parseCrmBrl("1,000.00"));
  assert.throws(() => parseCrmBrl("12.34,00"));
  assert.throws(() => parseCrmBrl("1,23456"));
  assert.throws(() => parseCrmBrl("-100,00"));
});

test("CRM BRL formatter renders decimal contract strings in pt-BR", () => {
  assert.equal(formatCrmBrl("100000.00"), "R$ 100.000,00");
  assert.equal(formatCrmBrl("1234.5678"), "R$ 1.234,5678");
  assert.equal(formatCrmBrl("100000"), "R$ 100.000,00");
  assert.equal(parseCrmBrl(formatCrmBrl("100000.0000")), "100000.0000");
});

test("Kanban compact BRL display rounds exactly without mutating API precision", () => {
  assert.equal(formatCrmBrlCompact("95000.0000"), "R$ 95.000,00");
  assert.equal(formatCrmBrlCompact("999.9999"), "R$ 1.000,00");
  assert.equal(formatCrmBrl("95000.0000"), "R$ 95.000,0000");
});

test("CRM monetary presentation always shows two BRL decimals for precise strings and numbers", () => {
  assert.equal(formatCrmBrlCompact("1500.0000"), "R$ 1.500,00");
  assert.equal(formatCrmBrlCompact("1500.5000"), "R$ 1.500,50");
  assert.equal(formatCrmBrlCompact("1234567.8900"), "R$ 1.234.567,89");
  assert.equal(formatCrmBrlCompact(1500), "R$ 1.500,00");
  assert.equal(formatCrmBrlCompact(1500.5), "R$ 1.500,50");
  assert.equal(formatCrmBrlCompact(0), "R$ 0,00");
  assert.equal(formatCrmBrlCompact(null), "");
  assert.equal(formatCrmBrlCompact(undefined), "");
  assert.equal(formatCrmBrlCompact(Number.NaN), "");
  assert.equal(formatCrmBrlCompact("valor inválido"), "");
});

test("cent-based CRM mask formats each keystroke without losing decimal strings", () => {
  for (const [digits, expected] of [["1", "R$ 0,01"], ["10", "R$ 0,10"], ["100", "R$ 1,00"], ["1000", "R$ 10,00"], ["100000", "R$ 1.000,00"], ["10000000", "R$ 100.000,00"]]) {
    assert.equal(maskCrmBrlInput(digits, digits.length).value, expected);
    assert.equal(parseCrmBrl(expected), expected.replace("R$ ", "").replaceAll(".", "").replace(",", "."));
  }
  assert.deepEqual(maskCrmBrlInput("R$ 1.234,56", 6), { value: "R$ 1.234,56", caret: 6 });
  assert.equal(maskCrmBrlInput("abc", 3).value, "");
  assert.equal(maskCrmBrlInput("9".repeat(18), 18).value, "R$ 999.999.999.999.999,99");
  assert.equal(maskCrmBrlInput("1", 1).caret, "R$ 0,01".length);
  assert.equal(maskCrmBrlInput("R$ 0,012", 8).value, "R$ 0,12");
});

test("Backspace and Delete remove monetary digits even next to separators", () => {
  assert.equal(deleteCrmBrlDigit("R$ 0,01", 7, "Backspace").value, "");
  assert.equal(deleteCrmBrlDigit("R$ 0,10", 7, "Backspace").value, "R$ 0,01");
  assert.equal(deleteCrmBrlDigit("R$ 1.000,00", 3, "Delete").value, "R$ 0,00");
});

test("editing a server amount with four decimal places keeps its magnitude", () => {
  assert.equal(maskCrmBrlPrecisionInput("R$ 1,12345", 10).value, "R$ 1,1234");
  assert.equal(maskCrmBrlPrecisionInput("R$ 1,1234", 9).value, "R$ 1,1234");
  assert.equal(parseCrmBrl(maskCrmBrlPrecisionInput("R$ 1,1234", 9).value), "1.1234");
  assert.equal(maskCrmBrlPrecisionInput("R$ 12.345,6789", 13).value, "R$ 12.345,6789");
});
