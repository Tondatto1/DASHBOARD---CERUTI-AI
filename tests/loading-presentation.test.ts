import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as loading from '../src/dashboard/loading-presentation.ts';
import * as team from '../src/dashboard/team-interactions.ts';

test('brand loader is limited to initial session and first Dashboard data resolution', () => {
  assert.equal(loading.showInitialBrandLoader({ session: 'loading', awaitingInitialData: false }), true);
  assert.equal(loading.showInitialBrandLoader({ session: 'authenticated', awaitingInitialData: true }), true);
  assert.equal(loading.showInitialBrandLoader({ session: 'authenticated', awaitingInitialData: false }), false);
  assert.equal(loading.showInitialBrandLoader({ session: 'terminal', awaitingInitialData: false }), false);
});

test('Team renders a compact initial skeleton and retains loaded rows during a search refresh', () => {
  assert.deepEqual(loading.teamLoadingPresentation('loading', 0, false), {
    skeleton: true,
    keepResults: false,
    busy: true,
    desktopRows: 3,
    mobileCards: 2,
  });
  assert.deepEqual(loading.teamLoadingPresentation('ready', 4, true), {
    skeleton: false,
    keepResults: true,
    busy: true,
    desktopRows: 0,
    mobileCards: 0,
  });
});

test('adding a collaborator requires confirmed positive capacity', () => {
  assert.equal(loading.teamAddCapacityDecision('loading', null), 'unavailable');
  assert.equal(loading.teamAddCapacityDecision('error', null), 'unavailable');
  assert.equal(loading.teamAddCapacityDecision('ready', 0), 'no-seats');
  assert.equal(loading.teamAddCapacityDecision('ready', -1), 'no-seats');
  assert.equal(loading.teamAddCapacityDecision('ready', 2), 'open');
});

test('reduced motion disables continuous shimmer and animated capacity alert', () => {
  assert.equal(loading.loadingMotionPolicy(false).shimmer, true);
  assert.equal(loading.loadingMotionPolicy(true).shimmer, false);
  assert.equal(loading.capacityAlertPresentation(false), 'pulse');
  assert.equal(loading.capacityAlertPresentation(true), 'static');
});

test('a consumed Team add request cannot reopen after navigation or remount', () => {
  assert.equal(team.shouldOpenTeamAddRequest(5, 4), true);
  assert.equal(team.shouldOpenTeamAddRequest(5, 5), false);
});

test('the first enabled dialog input receives focus when a modal opens', () => {
  let focused = 0;
  const firstInput = { focus: () => { focused += 1; } };
  const dialog = {
    querySelector: (selector: string) => selector.startsWith('input') ? firstInput : null,
  };
  assert.equal(team.focusFirstDialogControl(dialog), firstInput);
  assert.equal(focused, 1);
});
