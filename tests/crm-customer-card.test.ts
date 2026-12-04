import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CRMCustomerCard } from '../src/components/crm/CRMCustomerCard.tsx';

test('same-name customers stay distinct using their real record identifiers', () => {
  const customers = [
    { id: 'customer-aaaaaa', organizationId: 'org', displayName: 'Fazenda Boa Vista', personKind: null, version: 1, createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z' },
    { id: 'customer-bbbbbb', organizationId: 'org', displayName: 'Fazenda Boa Vista', personKind: 'COMPANY' as const, version: 1, createdAt: '2026-11-02T00:00:00Z', updatedAt: '2026-11-02T00:00:00Z' },
  ];
  const html = customers.map((customer) => renderToStaticMarkup(React.createElement(CRMCustomerCard, { customer, selected: false, isOwner: true, canEdit: true, onOpen() {}, onEdit() {} }))).join('');
  assert.match(html, /#aaaaaa/u);
  assert.match(html, /#bbbbbb/u);
  assert.match(html, /Sem responsável/u);
  assert.doesNotMatch(html, /duplicad/u);
  assert.doesNotMatch(html, /Tipo n.{0,2}o informado/u);
});

test('seller customer presentation does not expose owner-only assignment actions', () => {
  const html = renderToStaticMarkup(React.createElement(CRMCustomerCard, {
    customer: { id: 'customer-aaaaaa', organizationId: 'org', displayName: 'Cliente', personKind: 'PERSON', version: 1, createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z' },
    selected: true, isOwner: false, canEdit: true, onOpen() {}, onEdit() {},
  }));
  assert.match(html, /Na minha carteira/u);
  assert.doesNotMatch(html, /Atribuir respons/u);
});
