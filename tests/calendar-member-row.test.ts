import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CalendarMemberRow } from '../src/components/calendar/CalendarMemberRow.tsx';
import type { CalendarConnectionDTO } from '../src/calendar/types.ts';
import type { TeamMember } from '../src/dashboard/team.ts';

const member: TeamMember = {
  membershipId: 'member-1', name: 'Maria de Oliveira e Souza', email: 'maria@ceruti.test', emailLabel: 'maria@ceruti.test',
  roles: ['SELLER'], membershipStatus: 'ACTIVE', membershipStatusLabel: 'Ativo', roleLabel: 'Vendedor', assignmentStatus: null,
  phone: { activePhoneE164: '+5511999998888', requestedPhoneE164: null, display: '+5511999998888', status: 'ACTIVE' },
  phoneStatusLabel: 'Ativo', lastUsageAt: null, lastUsedLabel: 'Sem uso',
};
const connection: CalendarConnectionDTO = {
  membershipId: 'member-1', memberName: member.name, provider: 'google', status: 'CONNECTED',
  accountEmail: 'agenda@google.test', connectedAt: '2026-10-18T18:00:00Z',
  lastSuccessfulSyncAt: '2026-10-18T19:00:00Z', syncStatus: 'SUCCEEDED', lastErrorCode: null,
};
const source = readFileSync(new URL('../src/components/calendar/CalendarMemberRow.tsx', import.meta.url), 'utf8');

function renderRow(expanded: boolean, selectedConnection: CalendarConnectionDTO | null = connection, currentMembershipId = member.membershipId) {
  return renderToStaticMarkup(createElement(CalendarMemberRow, {
    member, index: 0, connection: selectedConnection, currentMembershipId, expanded, events: [], eventLoading: false,
    eventError: null, period: 'week', customFrom: '', customTo: '', busy: false, syncBlocked: false,
    confirmingDisconnect: false, trackingPhase: null, rangeLabel: '19–25 de outubro de 2026', navigationDisabled: false,
    todayDisabled: false, retryableError: true, onToggleAgenda() {}, onConnect() {}, onSync() {},
    onCheckSyncStatus() {}, onAskDisconnect() {}, onDisconnect() {}, onCancelDisconnect() {}, onPrevious() {},
    onNext() {}, onToday() {}, onPeriodChange() {}, onCustomFromChange() {}, onCustomToChange() {}, onRetryEvents() {},
  }));
}

test('main member row prioritizes name, phone, provider and sync without either email', () => {
  const html = renderRow(false);
  assert.match(html, /Maria de Oliveira e Souza/u);
  assert.match(html, /Você/u);
  assert.match(html, /\+55 \(11\) 99999-8888/u);
  assert.match(html, /Google Calendar · Conectado/u);
  assert.match(html, /Sincronizado/u);
  assert.doesNotMatch(html, /maria@ceruti\.test|agenda@google\.test|>Ativo</u);
  assert.match(html, /aria-expanded="false"/u);
  assert.match(html, />Sincronizar</u);
  assert.match(html, />Mais ações</u);
});

test('expanded agenda presents the connected account as integration detail for self and colleague', () => {
  for (const currentMembershipId of [member.membershipId, 'another-member']) {
    const html = renderRow(true, connection, currentMembershipId);
    assert.match(html, /Conta conectada/u);
    assert.match(html, /agenda@google\.test/u);
    assert.doesNotMatch(html, /maria@ceruti\.test/u);
    if (currentMembershipId !== member.membershipId) assert.doesNotMatch(html, /Mais ações|Sincronizar/u);
  }
});

test('disconnected member keeps a compact row and does not show connected-account detail', () => {
  const html = renderRow(true, null);
  assert.match(html, /Calendário não conectado/u);
  assert.doesNotMatch(html, /Conta conectada|agenda@google\.test/u);
  assert.doesNotMatch(html, /xl:col-start-4/u);
});

test('Microsoft connection and reconnection state remain visible without exposing its email in the row', () => {
  const html = renderRow(false, { ...connection, provider: 'microsoft', status: 'REAUTH_REQUIRED', syncStatus: 'REAUTH_REQUIRED' });
  assert.match(html, /Microsoft Outlook · Reconexão necessária/u);
  assert.doesNotMatch(html, /agenda@google\.test/u);
});

test('row has distinct responsive columns for identity, connection, sync and separate actions', () => {
  assert.match(source, /xl:grid-cols-\[auto_minmax\(0,1\.25fr\)_minmax\(0,1fr\)_minmax\(0,\.8fr\)\]/u);
  assert.match(source, /xl:col-start-3/u);
  assert.match(source, /xl:col-start-4/u);
  const primaryButtonEnd = source.indexOf('</button>');
  assert.ok(primaryButtonEnd >= 0 && source.indexOf('<CalendarConnectionActions') > primaryButtonEnd);
});
