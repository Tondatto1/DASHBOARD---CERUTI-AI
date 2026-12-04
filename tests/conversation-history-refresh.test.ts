import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { test } from 'node:test';

import { ConversationHistoryPanel } from '../src/components/ConversationHistoryDialog.tsx';
import { mergeConversationMessagePages, refreshConversationMessagePages, type ConversationMessagePage } from '../src/dashboard/conversation-messages.ts';
import { parseTeamMembersPage } from '../src/dashboard/team.ts';

const member = parseTeamMembersPage({ items: [{
  membershipId: 'member-history', name: 'Ana Souza', email: null, roles: ['SELLER'], membershipStatus: 'ACTIVE',
  phone: { activePhoneE164: '+5511999999999', requestedPhoneE164: null, display: '+5511999999999', status: 'ACTIVE' }, lastUsageAt: null,
}], nextCursor: null }).items[0];

const oldPage: ConversationMessagePage = {
  items: [{ id: 'm-old', author: 'COLLABORATOR', content: 'Mensagem anterior', sentAt: '2026-10-14T12:00:00.000Z' }],
  nextCursor: null,
};

function panel(refreshing: boolean, newMessageDateKeys: string[] = []) {
  return renderToStaticMarkup(createElement(ConversationHistoryPanel, {
    member, groups: [{ dateKey: '2026-10-08', label: '08 de outubro de 2026', messages: [{ id: 'new-message', author: 'COLLABORATOR', content: 'Nova mensagem', sentAt: '2026-10-08T12:00:00.000Z' }] }], loading: false, error: null, hasOlder: false, loadingOlder: false,
    paginationError: null, onRetry() {}, onLoadOlder() {}, onJumpToDate() {}, searchValue: '', onSearchChange() {},
    hasIncompleteHistory: false, onClose() {}, onRefresh() {}, refreshing,
    activeDateKey: '2026-10-07', newMessageDateKeys,
  }));
}

test('history refresh action is available with an update icon and disables while loading', () => {
  const idle = panel(false);
  assert.match(idle, />Atualizar histórico</);
  assert.match(panel(true), /Atualizando\.\.\./);
  assert.match(idle, /<svg[^>]*aria-hidden="true"/);
  assert.doesNotMatch(idle, /<button[^>]*aria-label="Atualizar histórico"[^>]*disabled=""/);
  assert.match(panel(true), /<button[^>]*aria-label="Atualizar histórico"[^>]*disabled=""/);
  assert.match(idle, /Fechar histórico de conversas/);
  assert.match(idle.slice(idle.indexOf('<header'), idle.indexOf('</header>')), /aria-label="Atualizar histórico"/);
  assert.match(idle, /Histórico de conversas de Ana Souza/);
  assert.match(idle, /\+55 \(11\) 99999-9999/);
  assert.match(idle, /aria-label="Atualizar histórico"/);
});

test('history header keeps only close and one compact refresh action follows the member phone', () => {
  const idle = panel(false);
  const header = idle.slice(idle.indexOf('<header'), idle.indexOf('</header>'));
  assert.match(header, /Fechar histórico de conversas/);
  assert.match(header, /aria-label="Atualizar histórico"/);
  assert.doesNotMatch(header, /Atualizando/);
  assert.equal((idle.match(/aria-label="Atualizar histórico"/g) ?? []).length, 1);
  assert.match(idle, /\+55 \(11\) 99999-9999/);
  assert.match(header, /aria-label="Atualizar histórico"/);
});

test('history marks an unseen date and offers it in the date selector', () => {
  const html = panel(false, ['2026-10-08']);
  assert.match(html, /Novas mensagens/);
  assert.match(html, /08 de outubro de 2026 · novas mensagens/);
  assert.match(html, /bg-emerald-50\/50/);
});

test('history manual refresh has success and error toasts while external refreshes stay silent', () => {
  const source = readFileSync(new URL('../src/components/ConversationHistoryDialog.tsx', import.meta.url), 'utf8');
  assert.match(source, /const isManualRefresh = manualRefreshSignal !== lastManualRefreshSignalRef\.current/u);
  assert.match(source, /if \(isManualRefresh\) showToast\('success', 'Histórico atualizado'/u);
  assert.match(source, /if \(isManualRefresh\) showToast\('error', 'Não foi possível atualizar o histórico'/u);
  assert.match(source, /showDashboardToast\(\{ kind, title, message \}\)/u);
  assert.doesNotMatch(source, /<DashboardToast/u);
  assert.match(source, /retryTimer\) clearTimeout\(retryTimer\)/u);
});

test('manual refresh does not own or recreate the organization-level SSE subscription', () => {
  const dialog = readFileSync(new URL('../src/components/ConversationHistoryDialog.tsx', import.meta.url), 'utf8');
  const dashboard = readFileSync(new URL('../src/components/Dashboard.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(dialog, /createDashboardEventStream|new EventSource/u);
  assert.match(dashboard, /createDashboardEventStream\(/u);
  assert.match(dashboard, /stream\.start\(\);[\s\S]*?stream\.close\(\);[\s\S]*?\[accessToken, restrictedMode, session\.organization\.dashboardAccessMode, session\.organization\.id\]/u);
});

test('manual refresh reloads only the loaded cursor chain and merges new IDs without duplicates', async () => {
  const calls: Array<string | undefined> = [];
  const refreshed = await refreshConversationMessagePages([oldPage], async (cursor) => {
    calls.push(cursor);
    return { items: [
      { id: 'm-new', author: 'AGENT', content: 'Mensagem nova', sentAt: '2026-10-14T12:01:00.000Z' },
      oldPage.items[0],
    ], nextCursor: null };
  });
  assert.deepEqual(calls, [undefined]);
  assert.deepEqual(mergeConversationMessagePages(refreshed).map(({ id }) => id), ['m-old', 'm-new']);
});

test('initial HTTP snapshot reconciles against messages already received by SSE', () => {
  const source = readFileSync(new URL('../src/components/ConversationHistoryDialog.tsx', import.meta.url), 'utf8');
  assert.match(source, /const currentPages = pagesRef\.current;[\s\S]*?reconcileRefreshedConversationPages\(snapshotPages, currentPages\)/u);
});

test('a failed manual refresh leaves the previously loaded message objects available', async () => {
  const pages = [oldPage];
  await assert.rejects(refreshConversationMessagePages(pages, async () => { throw new Error('temporary'); }));
  assert.equal(mergeConversationMessagePages(pages)[0].content, 'Mensagem anterior');
});
