import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { BrandLoadingScreen, calculateLoaderExitScale, loaderExitMotion } from '../src/components/BrandLoadingScreen.tsx';
import { Overview } from '../src/components/Overview.tsx';
import { TeamAccessPanel } from '../src/components/TeamAccessPanel.tsx';

test('brand loading view renders only the recovered C geometry accessibly', () => {
  const html = renderToStaticMarkup(createElement(BrandLoadingScreen));
  assert.match(html, /Carregando Dashboard/);
  assert.match(html, /role="status"/);
  assert.match(html, /viewBox="0 0 256 256"/);
  assert.match(html, /M 178 69 C 163 56 146 49 128 49 C 83 49 51 83 51 128 C 51 173 83 207 128 207 C 146 207 163 200 178 187/);
  assert.equal((html.match(/ceruti-loader-symbol ceruti-loader-trail/g) ?? []).length, 2);
  assert.equal((html.match(/data-trail-index="[0-1]"[^>]*style="opacity:0;/g) ?? []).length, 2);
  assert.doesNotMatch(html, /data-trail-index="2"/);
  assert.doesNotMatch(html, /<img\b|favicon|>CERUTI<|wordmark|halo/i);
  assert.doesNotMatch(html, /tabindex="0"/i);
});

test('exit scale carries the recovered C beyond mobile and desktop viewport bounds', () => {
  for (const [viewportWidth, viewportHeight, symbolWidth] of [[390, 844, 112], [1920, 1080, 128]]) {
    const scale = calculateLoaderExitScale(viewportWidth, viewportHeight, symbolWidth);
    assert.ok(scale * symbolWidth * ((178 - 128) / 256) > viewportWidth / 2);
    assert.ok(scale * symbolWidth * ((128 - 49) / 256) > viewportHeight / 2);
  }
});

test('exit keeps the background opaque until the C grows, then fades once', () => {
  const exit = loaderExitMotion(false, 48);
  assert.equal(exit.overlay.transition.duration, 3.15);
  assert.deepEqual(exit.symbol.scale, [1, 1.2, 48, 48 * 1.4]);
  assert.equal(exit.symbol.transition.duration, exit.overlay.transition.duration);
  assert.deepEqual(exit.overlay.opacity, [1, 1, 1, 0]);
  assert.ok(exit.overlay.transition.times[2] >= 0.75);
  assert.ok(exit.symbol.transition.times[2] < exit.overlay.transition.times[2]);
  assert.equal('opacity' in exit.symbol, false);

  const reduced = loaderExitMotion(true, 48);
  assert.equal(reduced.symbol.scale, 1);
  assert.equal(reduced.overlay.opacity, 0);
  assert.ok(reduced.overlay.transition.duration < 0.2);
});

test('zoom exit has two visible afterimages at successively earlier scales', () => {
  const exit = loaderExitMotion(false, 48);
  assert.equal(exit.trails.length, 2);

  const firstScales = exit.trails[0].scale;
  assert.ok(Array.isArray(firstScales));
  const middle = Math.round((firstScales.length - 1) * 0.55);
  const scales = exit.trails.map((trail) => {
    assert.ok(Array.isArray(trail.scale));
    assert.ok(Array.isArray(trail.opacity));
    return trail.scale[middle];
  });
  assert.ok(scales[0] > scales[1]);
  assert.ok(scales[0] > 13 && scales[0] < 17);
  assert.ok(scales[1] > 7 && scales[1] < 11);
  assert.ok(exit.trails[0].opacity[middle] >= 0.25);
  assert.ok(exit.trails[1].opacity[middle] >= 0.15);
});

test('afterimages follow delayed zoom positions and disappear at both ends', () => {
  const exit = loaderExitMotion(false, 48);
  const firstScales = exit.trails[0].scale;
  assert.ok(Array.isArray(firstScales));
  const frames = firstScales.length - 1;
  for (const trail of exit.trails) {
    assert.ok(Array.isArray(trail.opacity));
    assert.ok(Array.isArray(trail.scale));
    assert.equal(trail.opacity[0], 0);
    assert.equal(trail.opacity[frames], 0);
    assert.equal(trail.scale[0], 1);
  }

  const firstAt50 = exit.trails[0].scale[Math.round(frames * 0.5)];
  const firstAtEarlierTime = exit.trails[0].scale[Math.round(frames * 0.43)];
  assert.ok(firstAt50 > firstAtEarlierTime);
  assert.ok(exit.trails[0].scale[Math.round(frames * 0.5)] > exit.trails[1].scale[Math.round(frames * 0.5)]);
});

test('default exit shares one 3.15-second timeline, while reduced motion has no trail', () => {
  const normal = loaderExitMotion(false, 48);
  assert.equal(normal.overlay.transition.duration, 3.15);
  assert.equal(normal.symbol.transition.duration, 3.15);
  assert.ok(normal.trails.every((trail) => trail.transition.duration === 3.15));

  const reduced = loaderExitMotion(true, 48);
  assert.equal(reduced.trails.length, 2);
  assert.ok(reduced.trails.every((trail) => trail.opacity === 0 && trail.scale === 1));
});

test('loader has no point tracing loop, logo image, wordmark or halo', () => {
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
  assert.match(css, /\.ceruti-loader-symbol\s*\{[^}]*will-change:\s*transform;/su);
  assert.doesNotMatch(css, /animation:\s*ceruti-loader-point|@keyframes ceruti-loader-point|ceruti-loader-wordmark|brand-loader-halo/u);
});

test('brand loader keeps Dashboard colors regardless of the operating system theme', () => {
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
  assert.match(css, /\.ceruti-loader-overlay\s*\{\s*background-color:\s*var\(--color-gray-50\);\s*color:\s*var\(--color-slate-800\);/);
  assert.match(css, /width:\s*clamp\(7rem, 24vw, 8rem\)/);
  assert.doesNotMatch(css, /@media\s*\(prefers-color-scheme:\s*dark\)/);
});

test('initial loader presence follows real readiness and waits for its Motion exit', () => {
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.match(app, /showInitialBrandLoader\(\{ session: loaderSession, awaitingInitialData: initialDashboardPending \}\)/u);
  assert.match(app, /<AnimatePresence initial=\{false\}>\s*\{showLoader && <BrandLoadingScreen key="initial-dashboard-loader" \/>\}\s*<\/AnimatePresence>/u);
  assert.doesNotMatch(app, /setTimeout\(/u);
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
    plansPeriod: '7d',
    usagePeriod: '7d',
    onPlansPeriodChange: () => {},
    onUsagePeriodChange: () => {},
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
    plansPeriod: '7d',
    usagePeriod: '7d',
    onPlansPeriodChange: () => {},
    onUsagePeriodChange: () => {},
    onRetry: () => {},
  }));
  assert.match(html, /Não foi possível carregar a visão geral/);
  assert.doesNotMatch(html, /overview-skeleton/);
  assert.match(html, /Tentar novamente/);
});
