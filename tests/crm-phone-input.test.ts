import assert from "node:assert/strict";
import { test } from "node:test";
import { formatCrmPhoneInput, normalizeCrmPhoneInput, validateCrmEmailInput, validateCrmPhoneInput } from "../src/dashboard/crm/phone-input.ts";

test("Brazilian phone input is formatted and normalized to E.164", () => {
  assert.equal(formatCrmPhoneInput("11987654321"), "(11) 98765-4321");
  assert.equal(normalizeCrmPhoneInput("(11) 98765-4321"), "+5511987654321");
  assert.equal(validateCrmPhoneInput("11987654321"), "");
});

test("Brazilian area code 55 is not confused with an explicitly international country code", () => {
  assert.equal(formatCrmPhoneInput("55123456789"), "(55) 12345-6789");
  assert.equal(normalizeCrmPhoneInput("55123456789"), "+5555123456789");
  assert.equal(formatCrmPhoneInput("+55 11 98765-4321"), "(11) 98765-4321");
  assert.equal(formatCrmPhoneInput("0055 11 98765-4321"), "(11) 98765-4321");
});

test("explicit international number keeps its country calling code", () => {
  assert.equal(formatCrmPhoneInput("+1 415 555 2671"), "+1 415 555 2671");
  assert.equal(normalizeCrmPhoneInput("+1 415 555 2671"), "+14155552671");
  assert.equal(validateCrmPhoneInput("+1 415 555 2671"), "");
});

test("short local numbers receive a friendly validation message", () => {
  assert.equal(validateCrmPhoneInput("11999"), "Informe um telefone válido com DDD.");
});

test("email validation uses a friendly message and permits an empty optional field", () => {
  assert.equal(validateCrmEmailInput("invalid"), "Confira o formato do e-mail.");
  assert.equal(validateCrmEmailInput("joao@fazenda.com.br"), "");
  assert.equal(validateCrmEmailInput(""), "");
});
