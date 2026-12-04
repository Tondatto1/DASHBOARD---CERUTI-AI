import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { test } from 'node:test';
import type { DashboardBillingSummary } from '../src/auth/api.ts';
import {
  billingAccessModeLabel,
  billingFinancialStatusLabel,
  billingFrequencyLabel,
  billingPaymentMethodLabel,
  billingPaymentStatusLabel,
  billingPlanLabel,
  billingRenewalLabel,
  billingSeatCount,
  formatBillingInstant,
  formatBillingMoney,
  formatCivilBillingDate,
  isConfirmedBillingPayment,
} from '../src/dashboard/billing-presentation.ts';
import { PlansSummaryContent } from '../src/components/PlansView.tsx';
import { LicenseUsage } from '../src/components/plans/LicenseUsage.tsx';
import { PeriodSelector } from '../src/components/PeriodSelector.tsx';
import { sourceOrderInvoiceUrl, safeInvoiceUrl } from '../src/dashboard/billing-links.ts';

const summary: DashboardBillingSummary = {
  orderId: 'order-1', productCode: 'agent_campo', contractedSeats: 3,
  financialStatus: 'ACTIVE', dashboardAccessMode: 'FULL', graceEndsAt: null,
  delinquencyEndsAt: null, paidUntil: '2027-04-15T10:00:00.000Z', recoveryEndsAt: null,
  frequency: 'semiannual', unitMonthlyAmount: '47.0000', monthlyAmount: '141.0000',
  nextDueDate: '2026-10-15', invoiceUrl: 'https://asaas.com/i/1', occupiedSeats: 2, availableSeats: 1,
  contract: {
    id: 'contract-1', sourceOrderId: 'order-1', productCode: 'agent_campo', plan: 'semiannual', planResolution: 'KNOWN',
    capabilities: { overview: true, team: true, monitoring: true, automaticScheduling: true, intelligentCrm: false },
    financialStatus: 'ACTIVE', dashboardAccessMode: 'FULL',
    periodStartsAt: { value: '2026-10-15T10:00:00.000Z', state: 'KNOWN' },
    periodStartsOn: { value: '2026-10-15', state: 'KNOWN' }, periodStartSemantics: 'actual_instant',
    periodEndsAt: { value: '2027-04-15T10:00:00.000Z', state: 'KNOWN' },
    periodEndSemantics: 'EXCLUSIVE_ACCESS_BOUNDARY', periodEndSource: 'orders.access_ends_at',
    renewalMode: 'MANUAL', renewalStatus: 'KNOWN', supportRequired: false,
  },
  seats: { contracted: 3, occupied: 2, available: 1, capacityStatus: 'CONSISTENT', inconsistencies: [] },
  pricing: {
    currency: 'BRL', billingBasis: 'PER_COLLABORATOR_MONTHLY_EQUIVALENT',
    unitMonthlyAmount: { value: '47.0000', state: 'KNOWN' },
    monthlyEquivalentAmount: { value: '141.0000', state: 'KNOWN' },
    cycleTotalAmount: { value: '846.0000', state: 'KNOWN' },
    contractMonths: { value: 6, state: 'KNOWN' }, catalogVersion: { value: 'catalog-v1', state: 'KNOWN' },
  },
  payment: {
    paymentFlow: 'PIX_UPFRONT', paymentMethod: 'PIX', billingMode: 'PREPAID_SINGLE_PAYMENT',
    paymentStatus: { value: 'received', state: 'KNOWN' },
    paidAt: { value: '2026-10-15T10:00:00.000Z', state: 'KNOWN' }, paidOn: { value: '2026-10-15', state: 'KNOWN' },
    latestPayment: { id: 'payment-1', status: 'received', type: 'initial', amount: '846.0000', paymentMethod: 'PIX', dueOn: '2026-10-15', paidAt: '2026-10-15T10:00:00.000Z', paidOn: '2026-10-15', invoiceUrl: null },
    payments: { value: [], state: 'KNOWN' }, paymentHistoryTruncated: false,
    nextCharge: { value: null, state: 'NOT_APPLICABLE' },
  },
};

const noContract: DashboardBillingSummary = {
  ...summary,
  orderId: null, productCode: null, contractedSeats: null, financialStatus: null, dashboardAccessMode: null,
  graceEndsAt: null, delinquencyEndsAt: null, paidUntil: null, recoveryEndsAt: null, frequency: null,
  unitMonthlyAmount: null, monthlyAmount: null, nextDueDate: null, invoiceUrl: null, occupiedSeats: 2, availableSeats: null,
  contract: {
    ...summary.contract, id: null, sourceOrderId: null, productCode: null, plan: null,
    planResolution: 'UNKNOWN', planResolutionReason: 'NO_CURRENT_CONTRACT', financialStatus: null,
    dashboardAccessMode: null, capabilities: { overview: false, team: false, monitoring: false, automaticScheduling: false, intelligentCrm: false },
    periodStartsAt: { value: null, state: 'UNKNOWN' }, periodStartsOn: { value: null, state: 'UNKNOWN' },
    periodEndsAt: { value: null, state: 'UNKNOWN' }, periodEndSemantics: 'UNKNOWN',
    renewalMode: 'UNKNOWN', renewalStatus: 'UNKNOWN', supportRequired: true,
  },
  seats: {
    contracted: { value: null, state: 'UNKNOWN' }, occupied: 2, available: { value: null, state: 'UNKNOWN' },
    capacityStatus: 'UNKNOWN', inconsistencies: ['ASSIGNMENTS_WITHOUT_CURRENT_CONTRACT'],
  },
  pricing: {
    ...summary.pricing,
    unitMonthlyAmount: { value: null, state: 'UNKNOWN' }, monthlyEquivalentAmount: { value: null, state: 'UNKNOWN' },
    cycleTotalAmount: { value: null, state: 'UNKNOWN' }, contractMonths: { value: null, state: 'UNKNOWN' },
    catalogVersion: { value: null, state: 'UNKNOWN' },
  },
  payment: {
    ...summary.payment,
    paymentFlow: null, paymentMethod: null, billingMode: 'UNKNOWN',
    paymentStatus: { value: null, state: 'UNKNOWN' }, paidAt: { value: null, state: 'UNKNOWN' },
    paidOn: { value: null, state: 'UNKNOWN' }, latestPayment: { value: null, state: 'UNKNOWN' },
    payments: { value: [], state: 'UNKNOWN' }, nextCharge: { value: null, state: 'UNKNOWN' },
  },
};

test('maps plan, financial, access, payment and renewal states to customer-facing Portuguese', () => {
  assert.equal(billingPlanLabel('semiannual'), 'Semestral');
  assert.equal(billingPlanLabel('unsupported'), 'Plano não identificado');
  assert.equal(billingFinancialStatusLabel('PAYMENT_RETRY'), 'Pagamento em processamento');
  assert.equal(billingFinancialStatusLabel('PAST_DUE'), 'Pagamento em atraso');
  assert.equal(billingFinancialStatusLabel('ACTIVE'), 'Contrato ativo');
  assert.equal(billingFinancialStatusLabel('INTERNAL_NEW_CODE'), 'Situação financeira indisponível');
  assert.equal(billingAccessModeLabel('BILLING_ONLY'), 'Acesso restrito à cobrança');
  assert.equal(billingAccessModeLabel('DENIED'), 'Acesso indisponível');
  assert.equal(billingPaymentMethodLabel('CREDIT_CARD'), 'Cartão de crédito');
  assert.equal(billingPaymentStatusLabel('received'), 'Recebido');
  assert.equal(billingRenewalLabel('MANUAL'), null);
  assert.equal(billingRenewalLabel('UNKNOWN'), 'Condição de renovação indisponível');
});

test('formats backend decimal strings, civil dates and UTC instants without inventing absent values', () => {
  assert.match(formatBillingMoney('141.0000', 'BRL') ?? '', /141,00/u);
  assert.equal(formatBillingMoney(null, 'BRL'), null);
  assert.equal(formatBillingMoney('141.00', null), null);
  assert.equal(formatCivilBillingDate('2026-10-15'), '15/10/2026');
  assert.equal(formatCivilBillingDate('invalid-date'), null);
  assert.equal(formatBillingInstant('2026-11-15T03:00:00.000Z'), '15/11/2026, 00:00');
  assert.equal(formatBillingInstant('invalid-date'), null);
});

test('uses only values and available-seat facts supplied by the backend', () => {
  assert.equal(billingSeatCount(3), 3);
  assert.equal(billingSeatCount({ value: 2, state: 'KNOWN' }), 2);
  assert.equal(billingSeatCount({ value: null, state: 'UNKNOWN' }), null);
});

test('license capacity clearly handles zero, missing values and over-capacity without clipping the percentage', () => {
  const zero = renderToStaticMarkup(createElement(LicenseUsage, { contracted: 0, occupied: 0, available: 0, capacityStatus: 'CONSISTENT' }));
  assert.match(zero, /Sem capacidade contratada/u);
  assert.match(zero, /Taxa de ocupação indisponível/u);
  const exceeded = renderToStaticMarkup(createElement(LicenseUsage, { contracted: 2, occupied: 3, available: 0, capacityStatus: 'OVER_CAPACITY' }));
  assert.match(exceeded, /150% · acima da capacidade/u);
  assert.match(exceeded, /Capacidade excedida/u);
  const unknown = renderToStaticMarkup(createElement(LicenseUsage, { contracted: null, occupied: 2, available: null, capacityStatus: 'UNKNOWN' }));
  assert.match(unknown, /Taxa de ocupação indisponível/u);
  assert.match(unknown, /Disponíveis[\s\S]*?—/u);
});

test('invoice links remain restricted to secure Asaas hosts', () => {
  assert.equal(safeInvoiceUrl('https://asaas.com/i/123'), 'https://asaas.com/i/123');
  assert.equal(safeInvoiceUrl('https://checkout.asaas.com/i/123'), 'https://checkout.asaas.com/i/123');
  assert.equal(safeInvoiceUrl('http://asaas.com/i/123'), null);
  assert.equal(safeInvoiceUrl('https://asaas.com.attacker.example/i/123'), null);
  assert.equal(safeInvoiceUrl('https://user:pass@asaas.com/i/123'), null);
});

test('billing period selector adds the emerald accent without changing existing accent options', () => {
  const emerald = renderToStaticMarkup(createElement(PeriodSelector, { value: '30d', onChange: () => undefined, accent: 'emerald', ariaLabel: 'Período' }));
  const purple = renderToStaticMarkup(createElement(PeriodSelector, { value: '30d', onChange: () => undefined, accent: 'purple', ariaLabel: 'Período' }));
  const blue = renderToStaticMarkup(createElement(PeriodSelector, { value: '30d', onChange: () => undefined, accent: 'blue', ariaLabel: 'Período' }));
  assert.match(emerald, /hover:text-emerald-800/u);
  assert.match(purple, /hover:text-purple-700/u);
  assert.match(blue, /hover:text-blue-700/u);
});

test('payment method labels are concise and preserve unsupported or absent methods safely', () => {
  assert.equal(billingPaymentMethodLabel('PIX'), 'PIX');
  assert.equal(billingPaymentMethodLabel('CREDIT_CARD'), 'Cartão de crédito');
  assert.equal(billingPaymentMethodLabel('BOLETO'), 'Boleto bancário');
  assert.equal(billingPaymentMethodLabel('BANK_TRANSFER'), 'Transferência bancária');
  assert.equal(billingPaymentMethodLabel(null), null);
  assert.equal(billingPaymentMethodLabel('UNSUPPORTED'), 'Forma não identificada');
});

test('a mismatched three-seat monthly contract preserves API amounts, warning and extended access dates', () => {
  const mismatch: DashboardBillingSummary = {
    ...summary, frequency: 'monthly',
    contract: { ...summary.contract, plan: 'monthly',
      periodStartsOn: { state: 'KNOWN', value: '2026-09-18' },
      periodEndsAt: { state: 'KNOWN', value: '2026-11-13T03:00:00.000Z' } },
    seats: { contracted: 3, occupied: 3, available: 0, capacityStatus: 'ITEM_QUANTITY_MISMATCH', inconsistencies: ['ORDER_ITEM_QUANTITY_DIFFERS_FROM_CONTRACT'] },
    pricing: { ...summary.pricing, unitMonthlyAmount: { state: 'KNOWN', value: '57.0000' },
      monthlyEquivalentAmount: { state: 'KNOWN', value: '114.0000' }, cycleTotalAmount: { state: 'KNOWN', value: '114.0000' },
      contractMonths: { state: 'KNOWN', value: 1 } },
  };
  const html = renderToStaticMarkup(createElement(PlansSummaryContent, { state: { kind: 'ready', summary: mismatch } }));
  assert.match(html, /R\$\s?114,00/u);
  assert.doesNotMatch(html, /R\$\s?171,00/u);
  assert.match(html, /Precisamos conferir sua capacidade/u);
  assert.match(html, /Utilizadas[\s\S]*?3/u);
  assert.match(html, /Disponíveis[\s\S]*?0/u);
  assert.match(html, /Acesso desde[\s\S]*18\/09\/2026/u);
  assert.match(html, /Acesso até[\s\S]*13\/11\/2026, 00:00/u);
  assert.match(html, /Cobrança mensal/u);
  assert.doesNotMatch(html, /Período contratado|Início do período|Fim da vigência|Agendamento Automático|Pagamento via/u);
});

test('financial access modes remain backend facts independent of the displayed plan or access dates', () => {
  const labels = { FULL: 'Acesso completo', BILLING_ONLY: 'Acesso restrito à cobrança', RECOVERY_ONLY: 'Acesso em recuperação', DENIED: 'Acesso indisponível' };
  for (const [mode, label] of Object.entries(labels)) {
    const payload = { ...summary, contract: { ...summary.contract, dashboardAccessMode: mode } };
    const html = renderToStaticMarkup(createElement(PlansSummaryContent, { state: { kind: 'ready', summary: payload } }));
    assert.ok(html.includes(label));
  }
});

test('renders actual plan, separately labeled prices, payment and API seat counts', () => {
  const html = renderToStaticMarkup(createElement(PlansSummaryContent, { state: { kind: 'ready', summary } }));

  assert.match(html, /Plano Semestral/u);
  assert.match(html, /R\$\s?141,00/u);
  assert.match(html, /R\$\s?846,00/u);
  assert.match(html, /Equivalente mensal contratado/u);
  const planHtml = renderToStaticMarkup(createElement(PlansSummaryContent, { state: { kind: 'ready', summary }, area: 'plans' }));
  assert.match(planHtml, /R\$\s?47,00/u);
  assert.match(html, /Equivalente mensal contratado/u);
  assert.match(html, /Total do ciclo[\s\S]*?R\$\s?846,00/u);
  assert.match(html, /Último pagamento[\s\S]*?R\$\s?846,00/u);
  assert.match(html, /Contrato ativo/u);
  assert.match(html, /Acesso completo/u);
  assert.match(html, /Forma de pagamento[\s\S]*?PIX/u);
  assert.match(html, /Contratadas[\s\S]*?3/u);
  assert.match(html, /Utilizadas[\s\S]*?2/u);
  assert.match(html, /Disponíveis[\s\S]*?1/u);
  assert.doesNotMatch(html, /2027-04-15T10:00:00/u);
  assert.match(html, /href="https:\/\/asaas\.com\/i\/1"/u);
});

test('no-contract presentation omits all financial values and preserves independently observed occupancy', () => {
  const html = renderToStaticMarkup(createElement(PlansSummaryContent, { state: { kind: 'ready', summary: noContract } }));

  assert.match(html, /Nenhuma assinatura vigente/u);
  assert.match(html, /dados de assinatura não estão disponíveis/u);
  assert.match(html, /Utilizadas[\s\S]*?2/u);
  assert.doesNotMatch(html, /R\$\s?47,00|R\$\s?141,00|R\$\s?846,00/u);
  assert.doesNotMatch(html, /asaas\.com\/i\/1/u);
  assert.doesNotMatch(html, /Renovação automática/u);
});

test('an existing contract with an unknown plan is not presented as an organization without a contract', () => {
  const unknownPlan: DashboardBillingSummary = {
    ...summary,
    frequency: 'unrecognized',
    contract: { ...summary.contract, plan: null, planResolution: 'UNKNOWN', planResolutionReason: 'MISSING_OR_UNSUPPORTED_BILLING_FREQUENCY' },
  };
  const html = renderToStaticMarkup(createElement(PlansSummaryContent, { state: { kind: 'ready', summary: unknownPlan } }));

  assert.match(html, /Plano contratado/u);
  assert.match(html, /Contrato ativo/u);
  assert.doesNotMatch(html, /Nenhuma assinatura vigente/u);
});

test('renders loading, retryable error and missing-data states without financial placeholders', () => {
  const loading = renderToStaticMarkup(createElement(PlansSummaryContent, { state: { kind: 'loading' } }));
  const error = renderToStaticMarkup(createElement(PlansSummaryContent, { state: { kind: 'error' }, onRetry: () => undefined }));
  const unavailable = renderToStaticMarkup(createElement(PlansSummaryContent, { state: { kind: 'unavailable' } }));

  assert.match(loading, /aria-busy="true"/u);
  assert.match(error, /Não foi possível carregar a assinatura/u);
  assert.match(error, /Tentar novamente/u);
  assert.match(unavailable, /Dados financeiros indisponíveis/u);
  assert.doesNotMatch(`${loading}${error}${unavailable}`, /R\$\s?\d/u);
});

test('PlansView contains no fixed catalog amounts from the previous mocked pricing screen', () => {
  const source = readFileSync(new URL('../src/components/PlansView.tsx', import.meta.url), 'utf8');

  assert.doesNotMatch(source, /R\$\s?(57|47|37|147,50)/u);
});

test('Plans page stacks billing and seat details for narrow screens', () => {
  const source = readFileSync(new URL('../src/components/PlansView.tsx', import.meta.url), 'utf8');
  const licenseSource = readFileSync(new URL('../src/components/plans/LicenseUsage.tsx', import.meta.url), 'utf8');

  assert.match(source, /grid items-stretch gap-6 lg:grid-cols-\[minmax\(0,1\.5fr\)_minmax\(20rem,1fr\)\]/u);
  assert.match(licenseSource, /grid grid-cols-3 divide-x/u);
  assert.match(source, /sm:grid-cols-2/u);
});

test('plans area uses API capabilities and discloses missing active-contract change flow', () => {
  const html = renderToStaticMarkup(createElement(PlansSummaryContent, { state: { kind: 'ready', summary }, area: 'plans' }));

  assert.match(html, /Seu plano[\s\S]*Semestral/u);
  assert.match(html, /Visão geral/u);
  assert.match(html, /Equipe/u);
  assert.match(html, /Monitoramento/u);
  assert.match(html, /Calendário inteligente/u);
  assert.match(html, /CRM inteligente/u);
  assert.match(html, /Precisa alterar seu plano\?/u);
  assert.match(html, /Nossa equipe pode ajudar/u);
  assert.doesNotMatch(html, /Escolher (?:o )?(?:plano|Mensal|Semestral|Anual)|\d+% OFF|Economize/u);
});

test('license purchase action appears in Overview, Plans and Licenses only when authorized', () => {
  const open = () => undefined;
  for (const area of ['overview', 'plans', 'licenses'] as const) {
    const authorized = renderToStaticMarkup(createElement(PlansSummaryContent, {
      state: { kind: 'ready', summary }, area, canPurchaseLicenses: true, onAddLicenses: open,
    }));
    assert.match(authorized, /Adicionar licenças/u);
    const unauthorized = renderToStaticMarkup(createElement(PlansSummaryContent, {
      state: { kind: 'ready', summary }, area, canPurchaseLicenses: false, onAddLicenses: open,
    }));
    assert.doesNotMatch(unauthorized, /Adicionar licenças/u);
  }
});

test('billing rows omit absent optional values and never use access validity as proof of payment', () => {
  const pending: DashboardBillingSummary = {
    ...summary,
    payment: { ...summary.payment, paymentStatus: { state: 'KNOWN', value: 'pending' },
      latestPayment: { value: null, state: 'UNKNOWN' }, paymentMethod: null },
    invoiceUrl: null, nextDueDate: null,
  };
  const html = renderToStaticMarkup(createElement(PlansSummaryContent, { state: { kind: 'ready', summary: pending } }));
  assert.match(html, /Sem confirmação registrada/u);
  assert.match(html, /Total do ciclo/u);
  assert.doesNotMatch(html, /Último pagamento confirmado|Visualizar fatura|Valor da última cobrança/u);
  assert.doesNotMatch(html, /Conforme informado pela API|Somente consulta|A consulta é somente informativa|catálogo de preços|proposta de contratação/u);
  const datedPending: DashboardBillingSummary = { ...pending, payment: { ...pending.payment,
    latestPayment: { id: 'pending-charge', status: 'pending', amount: '846.0000', type: 'initial', paymentMethod: 'PIX',
      paidAt: '2026-10-15T10:00:00.000Z', paidOn: '2026-10-15', dueOn: '2026-10-15', invoiceUrl: null },
  } };
  const datedHtml = renderToStaticMarkup(createElement(PlansSummaryContent, { state: { kind: 'ready', summary: datedPending } }));
  assert.match(datedHtml, /Sem confirmação registrada/u);
  assert.doesNotMatch(datedHtml, /Último pagamento confirmado|Data do último pagamento/u);
});

test('annual plan area identifies the current plan without promo pricing', () => {
  const annual: DashboardBillingSummary = { ...summary, contract: { ...summary.contract, plan: 'annual' } };
  const html = renderToStaticMarkup(createElement(PlansSummaryContent, { state: { kind: 'ready', summary: annual }, area: 'plans' }));
  assert.match(html, /Seu plano[\s\S]*Anual/u);
  assert.doesNotMatch(html, /Economize|promoção/iu);
});

test('confirmed-payment rules and periodicity labels depend on explicit financial facts', () => {
  for (const status of ['pending', 'overdue', 'refunded', 'failed', 'ACTIVE', undefined]) assert.equal(isConfirmedBillingPayment(status), false);
  for (const status of ['confirmed', 'received']) assert.equal(isConfirmedBillingPayment(status), true);
  assert.equal(billingFrequencyLabel('annual'), 'Anual');
  assert.equal(billingFrequencyLabel('unsupported'), null);
});

test('invoice actions retain safe external links and omit executable URLs', () => {
  const invalid: DashboardBillingSummary = { ...summary, invoiceUrl: 'javascript:alert(1)' };
  const html = renderToStaticMarkup(createElement(PlansSummaryContent, { state: { kind: 'ready', summary: invalid } }));
  assert.doesNotMatch(html, /javascript:|Visualizar fatura/u);
  const valid = renderToStaticMarkup(createElement(PlansSummaryContent, { state: { kind: 'ready', summary } }));
  assert.match(valid, /target="_blank" rel="noopener noreferrer"/u);
  const untrusted = renderToStaticMarkup(createElement(PlansSummaryContent, { state: { kind: 'ready', summary: { ...summary, invoiceUrl: 'https://billing.example/invoice/1' } } }));
  assert.doesNotMatch(untrusted, /billing\.example/u);
});

test('Ver fatura exclusively uses the active contract source-order invoice, ignoring payment history', () => {
  const withExpansionInvoice: DashboardBillingSummary = {
    ...summary,
    invoiceUrl: 'https://asaas.com/i/source-order',
    payment: {
      ...summary.payment,
      latestPayment: { id: 'expansion-payment', status: 'received', type: 'initial', amount: '74.00', paymentMethod: 'PIX', dueOn: null, paidAt: null, paidOn: null, invoiceUrl: 'https://asaas.com/i/seat-expansion' },
      payments: { state: 'KNOWN', value: [
        { id: 'expansion-payment', status: 'received', type: 'initial', amount: '74.00', paymentMethod: 'PIX', dueDate: null, paidAt: null, invoiceUrl: 'https://asaas.com/i/seat-expansion' },
        { id: 'initial-payment', status: 'received', type: 'initial', amount: '444.00', paymentMethod: 'PIX', dueDate: null, paidAt: null, invoiceUrl: 'https://asaas.com/i/initial-payment' },
      ] },
      nextCharge: { state: 'KNOWN', value: { amount: '37.00', dueOn: '2027-01-01', status: 'pending', invoiceUrl: 'https://asaas.com/i/next-charge' } },
    },
  };
  assert.equal(sourceOrderInvoiceUrl(withExpansionInvoice), 'https://asaas.com/i/source-order');
  const html = renderToStaticMarkup(createElement(PlansSummaryContent, { state: { kind: 'ready', summary: withExpansionInvoice } }));
  assert.match(html, /href="https:\/\/asaas\.com\/i\/source-order"/u);
  assert.doesNotMatch(html, /https:\/\/asaas\.com\/i\/(?:seat-expansion|initial-payment|next-charge)/u);
  const noSourceOrderInvoice = { ...withExpansionInvoice, invoiceUrl: null };
  assert.equal(sourceOrderInvoiceUrl(noSourceOrderInvoice), null);
  assert.equal(sourceOrderInvoiceUrl({ ...withExpansionInvoice, contract: { ...withExpansionInvoice.contract, sourceOrderId: null } }), null);
});

test('manual renewal and license-support copy are omitted from the customer-facing plan summary', () => {
  const html = renderToStaticMarkup(createElement(PlansSummaryContent, { state: { kind: 'ready', summary } }));
  assert.doesNotMatch(html, /Pagamento antecipado, sem renovação automática identificada/u);
  assert.doesNotMatch(html, /Para adicionar ou reduzir licenças, fale com a equipe Ceruti/u);
  assert.doesNotMatch(html, /Alterações dependem de confirmação contratual/u);
});

test('current and available plan cards stay horizontally grouped on desktop and stack on mobile', () => {
  const source = readFileSync(new URL('../src/components/PlansView.tsx', import.meta.url), 'utf8');
  const capabilities = readFileSync(new URL('../src/components/plans/PlanCapabilities.tsx', import.meta.url), 'utf8');

  assert.match(source, /grid items-stretch gap-6 lg:grid-cols-\[minmax\(0,1\.5fr\)_minmax\(20rem,1fr\)\]/u);
  assert.match(capabilities, /grid gap-4 sm:grid-cols-2 xl:grid-cols-5/u);
});

test('billing areas use the wide responsive container and avoid compressing page states', () => {
  const source = readFileSync(new URL('../src/components/PlansView.tsx', import.meta.url), 'utf8');
  const capabilities = readFileSync(new URL('../src/components/plans/PlanCapabilities.tsx', import.meta.url), 'utf8');
  const periodSelector = readFileSync(new URL('../src/components/PeriodSelector.tsx', import.meta.url), 'utf8');

  assert.match(source, /max-w-\[1440px\]/u);
  assert.doesNotMatch(source, /mx-auto w-full max-w-6xl/u);
  assert.doesNotMatch(source, /mx-auto max-w-3xl/u);
  assert.match(source, /text-\[1\.75rem\].*sm:text-\[2rem\]/u);
  assert.match(source, /minmax\(0,1\.5fr\)_minmax\(20rem,1fr\)/u);
  assert.match(capabilities, /xl:grid-cols-5/u);
  assert.match(periodSelector, /whitespace-nowrap/u);
  assert.match(readFileSync(new URL('../src/components/plans/LicenseUsage.tsx', import.meta.url), 'utf8'), /2xl:flex-row/u);
});

test('billing areas persist in the URL and payment pages use organization-scoped cache keys', () => {
  const source = readFileSync(new URL('../src/components/PlansView.tsx', import.meta.url), 'utf8');
  const keys = readFileSync(new URL('../src/dashboard/keys.ts', import.meta.url), 'utf8');

  assert.match(source, /new URLSearchParams\(window\.location\.search\)\.get\("billing"\)/u);
  assert.match(source, /searchParams\.set\("billing", area\)/u);
  const ledger = readFileSync(new URL('../src/components/plans/BillingLedger.tsx', import.meta.url), 'utf8');
  assert.match(ledger, /getDashboardBillingPayments\(accessToken, organizationId/u);
  assert.match(ledger, /getDashboardBillingCharges\(accessToken, organizationId/u);
  assert.match(keys, /billingLedger: \(organizationId: string, kind: 'charges' \| 'payments', cursor\?: string\)/u);
});

