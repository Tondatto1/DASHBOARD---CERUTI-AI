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

function renderRow(expanded: boolean, selectedConnection: CalendarConnectionDTO | null = connection, currentMembershipId = member.membershipId, connections = selectedConnection ? [selectedConnection] : []) {
  return renderToStaticMarkup(createElement(CalendarMemberRow, {
    member, index: 0, connection: selectedConnection, currentMembershipId, expanded, events: [], eventLoading: false,
    ...({ connections } as object),
    eventError: null, period: 'week', rangeFrom: '2026-10-19', customFrom: '', customTo: '', busy: false, syncBlocked: false, syncCountdown: null, syncStatusMessage: null,
    trackingPhase: null, rangeLabel: '19–25 de outubro de 2026', navigationDisabled: false,
    todayDisabled: false, selectedDate: '2026-10-21', calendarViewMode: 'calendar', onCalendarViewModeChange() {}, retryableError: true, onToggleAgenda() {}, onConnect() {}, onSync() {},
    onCheckSyncStatus() {}, onAskDisconnect(_connection: CalendarConnectionDTO) {}, onPrevious() {},
    onNext() {}, onToday() {}, onDateSelect() {}, onPeriodChange() {}, onCustomFromChange() {}, onCustomToChange() {}, onRetryEvents() {},
  }));
}

test('main member row prioritizes name, phone, provider and sync without either email', () => {
  const html = renderRow(false);
  assert.match(html, /Maria de Oliveira e Souza/u);
  assert.match(html, /Você/u);
  assert.match(html, /\+55 \(11\) 99999-8888/u);
  assert.match(html, /Google Calendar/u);
  assert.match(html, /Conectado/u);
  assert.match(html, /Última sincronização bem-sucedida/u);
  assert.doesNotMatch(html, /maria@ceruti\.test|agenda@google\.test|>Ativo</u);
  assert.match(html, /aria-expanded="false"/u);
  assert.match(html, />Sincronizar</u);
  assert.match(html, />Mais ações</u);
  assert.doesNotMatch(html, /Sincronizado agora/u);
});

test('expanded agenda presents the connected account as integration detail for self and colleague', () => {
  for (const currentMembershipId of [member.membershipId, 'another-member']) {
    const html = renderRow(true, connection, currentMembershipId);
    assert.match(html, /Contas conectadas/u);
    assert.match(html, /agenda@google\.test/u);
    assert.doesNotMatch(html, /maria@ceruti\.test/u);
    if (currentMembershipId !== member.membershipId) assert.doesNotMatch(html, /Mais ações|Sincronizar/u);
  }
});

test('disconnected member keeps a compact row and does not show connected-account detail', () => {
  const html = renderRow(true, null);
  assert.match(html, /Nenhum calendário conectado/u);
  assert.doesNotMatch(html, /Conta conectada|agenda@google\.test/u);
  assert.doesNotMatch(html, /xl:col-start-4/u);
});

test('Microsoft connection and reconnection state remain visible without exposing its email in the row', () => {
  const html = renderRow(false, { ...connection, provider: 'microsoft', status: 'REAUTH_REQUIRED', syncStatus: 'REAUTH_REQUIRED' });
  assert.match(html, /Microsoft Outlook/u);
  assert.match(html, /Reconexão necessária/u);
  assert.doesNotMatch(html, /agenda@google\.test/u);
});

test('row presents every provider connection and keeps successful sync separate from connection status', () => {
  const microsoft = { ...connection, provider: 'microsoft' as const, accountEmail: 'agenda@outlook.test', lastSuccessfulSyncAt: null, status: 'REAUTH_REQUIRED' as const, syncStatus: 'REAUTH_REQUIRED' as const };
  const html = renderRow(false, connection, member.membershipId, [connection, microsoft]);

  assert.match(html, /Google Calendar/u);
  assert.match(html, /Microsoft Outlook/u);
  assert.match(html, /Conectado/u);
  assert.match(html, /Reconexão necessária/u);
  assert.match(html, /Última sincronização bem-sucedida/u);
  assert.match(html, /Sem sincronização concluída/u);
});

test('expanded agenda exposes each connected account as separate integration detail', () => {
  const microsoft = { ...connection, provider: 'microsoft' as const, accountEmail: 'agenda@outlook.test' };
  const html = renderRow(true, connection, member.membershipId, [connection, microsoft]);

  assert.match(html, /Contas conectadas/u);
  assert.match(html, /agenda@google\.test/u);
  assert.match(html, /agenda@outlook\.test/u);
});

test('collapsing a member agenda keeps it mounted for the closing animation and removes it afterward', () => {
  assert.match(source, /const \[agendaPanelMounted, setAgendaPanelMounted\] = useState\(expanded\)/u);
  assert.match(source, /if \(!agendaPanelWasMounted\.current\) return;\s*setAgendaPanelClosing\(true\);/u);
  assert.match(source, /window\.setTimeout\(\(\) => \{\s*agendaPanelWasMounted\.current = false;\s*setAgendaPanelMounted\(false\);/u);
  assert.match(source, /data-closing=\{agendaPanelClosing \|\| undefined\}/u);
  assert.match(source, /aria-hidden=\{!expanded\} inert=\{!expanded\}/u, 'the fading panel is unavailable to assistive technology and keyboard focus');
});

test('connection failure is described separately from the connected provider', () => {
  const html = renderRow(false, { ...connection, syncStatus: 'FAILED' });

  assert.match(html, /Google Calendar/u);
  assert.match(html, /Conectado/u);
  assert.match(html, /Última tentativa não concluída/u);
});

test('context stays grouped at the left and wraps independently from the actions', () => {
  assert.match(source, /group col-start-1 row-start-1 flex min-h-10 min-w-0 flex-wrap items-center gap-x-5 gap-y-3/u);
  assert.match(source, /flex min-w-0 items-center gap-3/u);
  assert.doesNotMatch(source, /justify-between/u);
  const primaryButtonEnd = source.indexOf('</button>');
  assert.ok(primaryButtonEnd >= 0 && source.indexOf('<CalendarConnectionActions') > primaryButtonEnd);
});
