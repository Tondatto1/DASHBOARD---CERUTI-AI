import assert from "node:assert/strict";
import test from "node:test";
import { escapeCsvCell, exportSmartCsv } from "../src/utils/crmImportExport";

test("CSV export neutralizes formula prefixes after whitespace and control characters", () => {
  for (const value of ["=1+1", "+SUM(A1:A2)", "-1+2", "@SUM(A1:A2)", "  =1+1", "\t@SUM(A1:A2)", "\r\n+cmd|calc"]) {
    const escaped = escapeCsvCell(value);
    assert.ok(escaped.startsWith("'") || escaped.startsWith("\"'"), JSON.stringify(value));
  }
});

test("CSV export preserves numeric values and legitimate phone strings", () => {
  assert.equal(escapeCsvCell(12345), "12345");
  assert.equal(escapeCsvCell("-123,45"), "-123,45");
  assert.equal(escapeCsvCell("+55 (11) 99999-1234"), "+55 (11) 99999-1234");
});

test("server export applies formula neutralization without changing stored CRM values", () => {
  const csv = exportSmartCsv([{ id: "d1", title: "=1+1", clientName: "Ana", phone: "+55 11 99999-1234", value: 250 } as never]);
  assert.match(csv, /'=1\+1/u);
  assert.match(csv, /\+55 11 99999-1234/u);
  assert.match(csv, /;250(?:;|\r\n)/u);
});
