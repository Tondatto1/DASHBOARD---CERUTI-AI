import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { test } from 'node:test';
import { CommercialFeatureGate } from '../src/components/CommercialFeatureGate.tsx';

const dashboardSource = readFileSync(new URL('../src/components/Dashboard.tsx', import.meta.url), 'utf8');

test('locked Calendar renders a neutral state and excludes protected content from the DOM', () => {
  const html = renderToStaticMarkup(createElement(
    CommercialFeatureGate,
    { featureName: 'Calendário', requiredPlan: 'Semestral', allowed: false, children: createElement('div', null, 'PROTECTED_CALENDAR_CONTENT') },
  ));

  assert.match(html, /Calendário indisponível/u);
  assert.match(html, /Semestral/u);
  assert.doesNotMatch(html, /PROTECTED_CALENDAR_CONTENT/u);
});

test('locked CRM renders a neutral state and excludes protected content from the DOM', () => {
  const html = renderToStaticMarkup(createElement(
    CommercialFeatureGate,
    { featureName: 'CRM', requiredPlan: 'Anual', allowed: false, children: createElement('div', null, 'PROTECTED_CRM_CONTENT') },
  ));

  assert.match(html, /CRM indisponível/u);
  assert.match(html, /Anual/u);
  assert.doesNotMatch(html, /PROTECTED_CRM_CONTENT/u);
});

test('enabled commercial features render their existing content', () => {
  const html = renderToStaticMarkup(createElement(
    CommercialFeatureGate,
    { featureName: 'CRM', requiredPlan: 'Anual', allowed: true, children: createElement('div', null, 'EXISTING_CRM_CONTENT') },
  ));

  assert.match(html, /EXISTING_CRM_CONTENT/u);
  assert.doesNotMatch(html, /CRM indisponível/u);
});

test('Dashboard gates each commercial view directly on its current organization capability', () => {
  assert.match(dashboardSource, /<CommercialFeatureGate[^>]*featureName="Calendário"[^>]*allowed=\{session\.organization\.capabilities\?\.automaticScheduling === true\}[\s\S]*?<CalendarView/u);
  assert.match(dashboardSource, /<CommercialFeatureGate[^>]*featureName="CRM"[^>]*allowed=\{session\.organization\.capabilities\?\.intelligentCrm === true\}[\s\S]*?<CRMServerView key=\{`\$\{session\.organization\.id\}:\$\{session\.organization\.membershipId\}:\$\{dashboardRole\}`\} accessToken=\{accessToken\} session=\{session\}/u);
});

