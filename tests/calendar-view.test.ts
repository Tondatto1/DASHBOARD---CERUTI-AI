import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const source = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const page = source('../src/components/CalendarView.tsx');
const connections = source('../src/components/calendar/CalendarConnectionActions.tsx');
const api = source('../src/calendar/api.ts');
const dashboard = source('../src/components/Dashboard.tsx');
const syncTracker = source('../src/calendar/sync-tracker.ts');
const memberRow = source('../src/components/calendar/CalendarMemberRow.tsx');
const connectionSummary = source('../src/components/calendar/CalendarConnectionSummary.tsx');
const disconnectDialog = source('../src/components/calendar/CalendarDisconnectDialog.tsx');
const actionMenu = source('../src/components/calendar/CalendarActionMenu.tsx');

test('calendar page receives the access token and membership identity within the existing feature gate', () => {
  assert.match(dashboard, /<CommercialFeatureGate[\s\S]*?featureName="Calendário"[\s\S]*?<CalendarView[\s\S]*?accessToken=\{accessToken\}[\s\S]*?currentMembershipId=\{session\.organization\.membershipId\}/u);
  assert.doesNotMatch(dashboard, /<CalendarView[\s\S]*?currentUserId=\{session\.userId\}/u);
});

test('calendar page starts with monthly query state and enables Today for another date in the current month', () => {
  assert.match(page, /useState<CalendarPeriod>\('month'\)/u);
  assert.match(page, /getCalendarRange\(period, rangeReference/u, 'the API range follows the visible period state');
  assert.match(page, /period === 'month'[\s\S]*dateInput\(rangeReference\) === dateInput\(new Date\(\)\)/u);
  const agenda = source('../src/components/calendar/CalendarMemberAgenda.tsx');
  assert.match(agenda, /viewMode === 'calendar' && <div[\s\S]*<CalendarGridView events=\{filteredEvents\} period="month"/u);
  assert.match(agenda, /periods\.map/u);
  assert.match(agenda, /viewMode === 'list' && <div role="group" aria-label="Período da agenda"/u);
  assert.match(agenda, /Recolher painel|Mostrar painel/u);
  assert.match(agenda, /Lista[\s\S]*Calendário/u);
});

test('page requests real team and calendar APIs and clears stale organization data', () => {
  assert.match(page, /loadCalendarTeam\(accessToken, organizationId, controller\.signal, \{ roles, membershipId: currentMembershipId, name: currentUserName \}\)/u);
  assert.match(api, /getTeamMembers\(accessToken, organizationId, \{ limit: 100, cursor, signal \}\)/u);
  assert.match(page, /setData\(null\);[\s\S]*setExpandedMembershipId\(null\)/u);
  assert.match(page, /data\?\.organizationId === organizationId/u);
  assert.doesNotMatch(page, /mockCalendarAdapter|FullCalendar/u);
});

test('own connection controls use membership-scoped permissions and never render for colleagues', () => {
  assert.match(connections, /calendarMemberActions\(membershipId, currentMembershipId, connection\)/u);
  assert.match(connections, /if \(!actions\.canConnect && !actions\.canSync && !actions\.canDisconnect && !actions\.canReconnect && !canManageGoogleCalendars\) return null/u);
  assert.match(connections, /membershipId === currentMembershipId && connection\?\.provider === 'google' && connection\.status === 'CONNECTED'/u);
  assert.match(api, /\/dashboard\/calendar\/connections\/me/u);
  assert.match(api, /\/dashboard\/calendar\/sync\/me/u);
});

test('manual sync follows server state with bounded polling and refreshes connection and open agenda after success', () => {
  assert.match(page, /const accepted = await requestCalendarSync\(accessToken, organizationId, crypto\.randomUUID\(\), controller\.signal\)/u);
  assert.match(page, /const trackingKey = crypto\.randomUUID\(\);[\s\S]*phase: 'REQUESTING'/u);
  assert.match(page, /pollCalendarSyncStatus\([\s\S]*timeoutMs: 45_000/u);
  assert.doesNotMatch(page, /intervalMs: 1_500/u);
  assert.match(page, /if \(result\.kind === 'succeeded'\)[\s\S]*refreshOwnCalendarConnection\(controller\.signal\)[\s\S]*setAgendaReload/u);
  assert.match(page, /result\.kind === 'failed'[\s\S]*showToast\('error', failedSyncMessage\(result\)/u);
  assert.match(page, /result\.kind === 'timeout'[\s\S]*phase: 'TIMED_OUT'[\s\S]*showToast\('warning', 'A sincronização está demorando'/u);
  assert.match(syncTracker, /snapshot\.status === 'SUCCEEDED'/u);
  assert.match(syncTracker, /snapshot\.status === 'FAILED'/u);
  assert.match(syncTracker, /return \{ kind: 'timeout', snapshot \}/u);
  assert.doesNotMatch(page, /await requestCalendarSync\(accessToken, organizationId\);\s*setData\([\s\S]*syncStatus: 'QUEUED'/u);
});

test('manual sync renders accessible local phase, cooldown, and timeout follow-up feedback', () => {
  assert.match(connectionSummary, /aria-live="polite"/u);
  assert.match(connectionSummary, /Atualizando\.\.\./u);
  assert.doesNotMatch(connections, /syncCountdown|syncStatusMessage|Na fila|Sincronizando/u);
  assert.match(page, /showToast\('info', 'Agenda na fila'/u);
  assert.match(page, /showToast\('info', 'Sincronizando agenda'/u);
  assert.match(page, /showToast\('warning', 'Limite temporário do provedor'/u);
  assert.match(page, /showToast\('warning', 'A sincronização está demorando'/u);
  assert.match(connections, /Consultar status/u);
  assert.match(page, /showToast\('warning', 'Só um instante', 'Você poderá atualizar esta agenda novamente em alguns segundos\.'/u);
  assert.match(api, /calendarRetryAfterAt\(error\.retryAfter\)/u);
});

test('manual Calendar sync uses one temporary toast and keeps the server success timestamp as the only persistent success text', () => {
  assert.match(page, /showToast\('success', 'Sincronização concluída', 'Seus compromissos estão atualizados\.'/u);
  assert.match(page, /showToast\('error', failedSyncMessage\(result\)/u);
  assert.match(page, /showDashboardToast\(\{ kind, title, message \}\)/u);
  assert.doesNotMatch(page, /<DashboardToast/u);
  assert.match(page, /pendingAgendaSyncToast\.current = \{ trackingKey: tracking\.trackingKey, agendaKey: agendaContext\.agendaKey! \}/u);
  assert.doesNotMatch(memberRow, /Sincronizado agora/u);
  assert.match(connectionSummary, /lastSuccessfulSync\(connection\.lastSuccessfulSyncAt\)/u);
});

test('sync requests are single-flight, scoped, and aborted when the view leaves its organization', () => {
  assert.match(page, /if \(actionInFlight\.current\) return/u);
  assert.match(page, /syncRequestController\.current\?\.abort\(\)/u);
  assert.match(page, /return \(\) => controller\.abort\(\)/u);
  assert.match(page, /current\.organizationId !== organizationId/u);
  assert.match(page, /syncTracking\.membershipId !== currentMembershipId/u);
  assert.match(page, /tracking\.membershipId !== currentMembershipId/u);
  assert.match(page, /current\.trackingKey === tracking\.trackingKey/u);
  assert.match(api, /getCalendarSyncStatus\(accessToken: string, organizationId: string, signal\?: AbortSignal, jobId\?: string \| null\)/u);
});

test('member main region toggles agenda while connection actions stay in a separate control region', () => {
  assert.match(memberRow, /aria-expanded=\{expanded\}[\s\S]*aria-controls=\{agendaPanelId\}[\s\S]*onClick=\{onToggleAgenda\}/u);
  const primaryButtonEnd = memberRow.indexOf('</button>');
  const actionsPosition = memberRow.indexOf('<CalendarConnectionActions');
  assert.ok(primaryButtonEnd >= 0 && actionsPosition > primaryButtonEnd);
  assert.match(memberRow, /grid-cols-\[minmax\(0,1fr\)_auto\][\s\S]*lg:grid-cols-\[minmax\(0,1fr\)_auto_auto\]/u);
  assert.match(memberRow, /own && <div[\s\S]*<CalendarConnectionActions/u);
  assert.match(memberRow, /focus-visible:ring-2/u);
});

test('OAuth callback is cleaned and backend connection is checked before success is shown', () => {
  assert.match(page, /cleanUrl\.searchParams\.set\('tab', 'calendario'\)/u);
  assert.match(page, /window\.history\.replaceState\(window\.history\.state, '', `\$\{cleanUrl\.pathname\}\$\{cleanUrl\.search\}\$\{cleanUrl\.hash\}`\)/u);
  assert.match(page, /getCalendarConnectionMe\(accessToken, organizationId, controller\.signal\)/u);
  assert.match(page, /calendarOAuthCallback\.current = null[\s\S]*callback\.feedback\.status === 'success' && confirmed/u);
  assert.match(page, /currentConnection\.provider === callback\.feedback\.provider && currentConnection\.status === 'CONNECTED'/u);
  const callbackProcessing = page.slice(page.indexOf('const callback = calendarOAuthCallback.current;'), page.indexOf('const runAction'));
  assert.doesNotMatch(callbackProcessing, /setReload/u);
  assert.match(page, /window\.location\.assign\(result\.authorizationUrl\)/u);
  assert.match(dashboard, /parseOAuthCallback\(window\.location\.href\)[\s\S]*replaceState/u);
  assert.match(dashboard, /initialDashboardTab\(window\.location\.search, session\.organization\.capabilities \?\? \{\}, session\.organization\.roles\)/u);
  assert.doesNotMatch(api, /localStorage|code_verifier|state=/u);
});

test('Calendar disconnect uses a provider-aware modal and removes inline confirmation from collaborator actions', () => {
  assert.match(page, /disconnectTarget/u);
  assert.match(page, /<CalendarDisconnectDialog/u);
  assert.match(connections, /onAskDisconnect\(connection\)/u);
  assert.match(connections, /focusTriggerBeforeSelect: true/u);
  assert.match(actionMenu, /item\.focusTriggerBeforeSelect[\s\S]*triggerRef\.current\?\.focus\(\)/u);
  assert.doesNotMatch(connections, /Desconectar sua conta\?/u);
  assert.doesNotMatch(connections, /Confirmar<\/button>/u);
  assert.match(disconnectDialog, /<DashboardModal[\s\S]*titleId="calendar-disconnect-title"/u);
  assert.match(disconnectDialog, /accountEmail/u);
  assert.match(disconnectDialog, /Google Calendar[\s\S]*Microsoft Outlook/u);
  assert.match(disconnectDialog, /Os compromissos já sincronizados serão removidos do Dashboard/u);
  assert.match(disconnectDialog, /continuarão na sua agenda/u);
  assert.match(page, /disconnectCalendar\(accessToken, organizationId, target\.provider\)/u);
  assert.match(page, /item\.provider !== target\.provider/u);
  assert.match(disconnectDialog, /disabled=\{busy\}/u);
});

test('Calendar disconnect reports success only after API confirmation and keeps failures in the dialog', () => {
  assert.match(page, /disconnectError/u);
  assert.match(page, /showToast\('success', 'Conta desconectada'/u);
  assert.match(page, /if \(!target \|\| actionInFlight\.current\) return/u);
  assert.match(page, /const closeDisconnectDialog = \(\) => \{\s*if \(actionInFlight\.current\) return/u);
  assert.match(page, /onClose=\{closeDisconnectDialog\}/u);
});
