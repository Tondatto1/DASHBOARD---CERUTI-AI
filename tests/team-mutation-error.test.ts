import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { teamErrorMessage } from '../src/dashboard/team.ts';

const panelSource = readFileSync(new URL('../src/components/TeamAccessPanel.tsx', import.meta.url), 'utf8');

test('preserves the API validation message for an invalid Brazilian phone', () => {
  const message = 'Informe um WhatsApp celular brasileiro valido, com DDD e nono digito.';
  assert.equal(teamErrorMessage('INVALID_BRAZILIAN_PHONE', message), message);
});

test('preserves API messages for unrecognized mutation errors', () => {
  assert.equal(teamErrorMessage('UNEXPECTED_FAILURE', 'Falha detalhada da API.'), 'Falha detalhada da API.');
});

test('add collaborator keeps API phone validation associated with its field and posts normalized E.164', () => {
  assert.match(panelSource, /aria-invalid=\{errorCode === 'INVALID_BRAZILIAN_PHONE'/);
  assert.match(panelSource, /aria-describedby=\{errorCode === 'INVALID_BRAZILIAN_PHONE' \? 'add-phone-error'/);
  assert.match(panelSource, /id="add-phone-error" role="alert"/);
  assert.match(panelSource, /addTeamMember\(accessToken, organizationId, \{ name, phone: toBrazilianWhatsAppE164\(phone\), email \}/);
  assert.match(panelSource, /addOpen && errorCode === 'INVALID_BRAZILIAN_PHONE'.*?focus\(\)/s);
  assert.match(panelSource, /value=\{formatBrazilianWhatsApp\(phone\)\}/);
});
