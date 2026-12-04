import assert from "node:assert/strict";
import { test } from "node:test";
import { buildCrmDealWhatsAppLink, crmDealLink } from "../src/dashboard/crm/share.ts";

test("CRM share link preserves the Dashboard origin and points to a server deal", () => {
  assert.equal(crmDealLink("https://dashboard.example/app?tab=crm&q=soja", "deal/1"), "https://dashboard.example/app?tab=crm&deal=deal%2F1");
});

test("CRM WhatsApp link opens with consultant, customer, and direct deal link in the message", () => {
  const url = new URL(buildCrmDealWhatsAppLink("+5511991234567", "Maria Oliveira", "Valdomiro Bressan", "https://dashboard.example/?tab=crm&deal=deal-5"));
  assert.equal(url.origin + url.pathname, "https://api.whatsapp.com/send");
  assert.equal(url.searchParams.get("phone"), "5511991234567");
  assert.equal(url.searchParams.get("text"), "Maria Oliveira, como está a situação do Valdomiro Bressan?\n\nLink direto do card: https://dashboard.example/?tab=crm&deal=deal-5");
});
