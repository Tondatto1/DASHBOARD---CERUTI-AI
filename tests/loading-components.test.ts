import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { BrandLoadingScreen } from '../src/components/BrandLoadingScreen.tsx';
import { Overview } from '../src/components/Overview.tsx';
import { TeamAccessPanel } from '../src/components/TeamAccessPanel.tsx';

test('brand loading view renders the existing Ceruti mark without a focus target', () => {
  const html = renderToStaticMarkup(createElement(BrandLoadingScreen));
  assert.match(html, /Carregando Dashboard/);
  assert.match(html, /src="\/favicon\.svg"/);
  assert.doesNotMatch(html, /tabindex="0"/i);
});

test('initial Team loading renders accessible skeletons for the list and capacity', () => {
  const html = renderToStaticMarkup(createElement(TeamAccessPanel, {
    accessToken: 'token', organizationId: 'org', actorMembershipId: 'actor',
    activeCollaborators: null, openAddRequest: 0, consumedAddRequest: 0, onConsumeAddRequest: () => {}, onIncreaseSeats: () => {},
  }));
  assert.match(html, /Carregando colaboradores/);
  assert.match(html, /aria-busy="true"/);
  assert.match(html, /ceruti-skeleton/);
  assert.match(html, /team-table-skeleton/);
  assert.match(html, /team-mobile-skeleton/);
});

test('Overview data loading renders stable skeleton cards instead of a text-only placeholder', () => {
  const html = renderToStaticMarkup(createElement(Overview, {
    overview: null,
    overviewStatus: 'loading',
    overviewError: null,
    period: '7d',
    onPeriodChange: () => {},
    onRetry: () => {},
  }));
  assert.match(html, /overview-skeleton/);
  assert.match(html, /aria-busy="true"/);
});

test('Overview API error is rendered as an error state and not trapped in loading', () => {
  const html = renderToStaticMarkup(createElement(Overview, {
    overview: null,
    overviewStatus: 'error',
    overviewError: null,
    period: '7d',
    onPeriodChange: () => {},
    onRetry: () => {},
  }));
  assert.match(html, /Não foi possível carregar a visão geral/);
  assert.doesNotMatch(html, /overview-skeleton/);
  assert.match(html, /Tentar novamente/);
});
