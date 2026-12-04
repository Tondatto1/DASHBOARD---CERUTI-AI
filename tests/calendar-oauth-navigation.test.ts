import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initialDashboardTab } from '../src/dashboard/navigation.ts';

const calendarAllowed = { automaticScheduling: true, intelligentCrm: false };
const calendarLocked = { automaticScheduling: false, intelligentCrm: false };
const allCommercialFeatures = { automaticScheduling: true, intelligentCrm: true };

test('Calendar OAuth success and error callbacks navigate to Calendar for Google', () => {
  assert.equal(initialDashboardTab('?calendarOAuth=success&provider=google', calendarAllowed), 'calendario');
  assert.equal(initialDashboardTab('?calendarOAuth=error&provider=google', calendarAllowed), 'calendario');
});

test('Calendar OAuth navigation is provider-agnostic for Microsoft', () => {
  assert.equal(initialDashboardTab('?calendarOAuth=success&provider=microsoft', calendarAllowed), 'calendario');
});

test('Calendar OAuth query intent does not bypass the organization capability gate', () => {
  assert.equal(initialDashboardTab('?calendarOAuth=success&provider=google', calendarLocked), 'visao-geral');
  assert.equal(initialDashboardTab('?tab=calendario', calendarLocked), 'visao-geral');
});

test('existing Dashboard tab links continue to select their existing modules', () => {
  assert.equal(initialDashboardTab('?tab=equipe', calendarAllowed), 'equipe');
  assert.equal(initialDashboardTab('?tab=monitoramento', calendarAllowed), 'monitoramento');
  assert.equal(initialDashboardTab('?tab=planos', calendarAllowed), 'planos');
  assert.equal(initialDashboardTab('?deal=deal-1', allCommercialFeatures), 'crm');
});
