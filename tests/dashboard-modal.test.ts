import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const modalSource = readFileSync(new URL('../src/components/DashboardModal.tsx', import.meta.url), 'utf8');
const teamSource = readFileSync(new URL('../src/components/TeamAccessPanel.tsx', import.meta.url), 'utf8');
const teamLayoutSource = readFileSync(new URL('../src/components/team/TeamSharedLayout.tsx', import.meta.url), 'utf8');

test('team dialogs share a body portal that covers the full app and provides modal keyboard/focus behavior', () => {
  assert.match(modalSource, /createPortal\([\s\S]*document\.body/u);
  assert.match(modalSource, /z-\[var\(--layer-modal\)\]/u);
  assert.match(modalSource, /aria-modal="true"/u);
  assert.match(modalSource, /event\.key === 'Escape'/u);
  assert.match(modalSource, /document\.body\.style\.overflow = 'hidden'/u);
  assert.match(modalSource, /openerRef\.current\?\.focus\(\)/u);
  assert.match(modalSource, /onClick=\{onClose\}/u);
});

test('shared dialog supports a wide content surface for dashboard history', () => {
  assert.match(modalSource, /variant\?: 'default' \| 'wide'/u);
  assert.match(modalSource, /variant === 'wide'[\s\S]*max-w-none/u);
  assert.match(modalSource, /prefers-reduced-motion|useReducedMotion/u);
});

test('team edit dialogs keep their real mutations and visual inputs', () => {
  assert.match(teamSource, /<DashboardModal[\s\S]*Alterar e-mail/u);
  assert.match(teamSource, /<DashboardModal[\s\S]*Alterar WhatsApp/u);
  assert.match(teamSource, /changeTeamEmail\(accessToken, organizationId/u);
  assert.match(teamSource, /changeTeamPhone\(accessToken, organizationId/u);
  assert.match(teamSource, /toBrazilianWhatsAppE164\(phone\)/u);
  assert.match(teamSource, /🇧🇷[\s\S]*\+55/u);
  assert.match(teamSource, /Salvar alteração/u);
});

test('team table presents real fields with restrained hover and technical contact typography', () => {
  assert.match(teamLayoutSource, /Clock3/);
  assert.match(teamLayoutSource, /lastUsedLabel/);
  assert.match(teamLayoutSource, /break-words[\s\S]*?\[overflow-wrap:anywhere\]/);
  assert.match(teamLayoutSource, /font-mono text-sm/);
  assert.match(teamLayoutSource, /hover:bg-slate-50\/80/);
  assert.doesNotMatch(teamSource, /hover:scale/u);
});
