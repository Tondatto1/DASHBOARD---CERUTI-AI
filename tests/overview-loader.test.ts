import assert from "node:assert/strict";
import { test } from "node:test";

import {
  createLatestOverviewLoader,
  overviewRequestView,
  overviewSelectionKey,
} from "../src/dashboard/overview-loader.ts";

test("latest overview request wins when responses resolve out of order", async () => {
  const loader = createLatestOverviewLoader();
  let resolveFirst!: (value: string) => void;
  let resolveSecond!: (value: string) => void;

  const first = loader.run(() => new Promise<string>((resolve) => {
    resolveFirst = resolve;
  }));
  const second = loader.run(() => new Promise<string>((resolve) => {
    resolveSecond = resolve;
  }));

  resolveSecond("30d");
  assert.equal(await second, "30d");

  resolveFirst("7d");
  assert.equal(await first, undefined);
});

test("stale overview errors are ignored after a newer request starts", async () => {
  const loader = createLatestOverviewLoader();
  let rejectFirst!: (reason: Error) => void;
  let resolveSecond!: (value: string) => void;

  const first = loader.run(() => new Promise<string>((_resolve, reject) => {
    rejectFirst = reject;
  }));
  const second = loader.run(() => new Promise<string>((resolve) => {
    resolveSecond = resolve;
  }));

  rejectFirst(new Error("stale"));
  assert.equal(await first, undefined);

  resolveSecond("15d");
  assert.equal(await second, "15d");
});

test("period change keeps previous organization data visible until the new response wins", async () => {
  const loader = createLatestOverviewLoader();
  let currentKey = overviewSelectionKey("org-1", "7d");
  let loadedKey: string | null = currentKey;
  let loadedOverview: string | null = "A";
  let resolveOld!: (value: string) => void;
  let resolveNew!: (value: string) => void;

  const oldKey = currentKey;
  const oldRequest = loader.run(() => new Promise<string>((resolve) => {
    resolveOld = resolve;
  })).then((result) => {
    if (result !== undefined && currentKey === oldKey) {
      loadedKey = oldKey;
      loadedOverview = result;
    }
  });

  currentKey = overviewSelectionKey("org-1", "30d");
  const newKey = currentKey;
  const newRequest = loader.run(() => new Promise<string>((resolve) => {
    resolveNew = resolve;
  })).then((result) => {
    if (result !== undefined && currentKey === newKey) {
      loadedKey = newKey;
      loadedOverview = result;
    }
  });

  assert.deepEqual(overviewRequestView("loading", loadedKey, currentKey, loadedOverview), {
    status: "ready", overview: "A", stale: true, refreshing: true, refreshError: false,
  });

  resolveNew("B");
  await newRequest;
  assert.deepEqual(overviewRequestView("ready", loadedKey, currentKey, loadedOverview), {
    status: "ready", overview: "B", stale: false, refreshing: false, refreshError: false,
  });

  resolveOld("A tardio");
  await oldRequest;
  assert.deepEqual(overviewRequestView("ready", loadedKey, currentKey, loadedOverview), {
    status: "ready", overview: "B", stale: false, refreshing: false, refreshError: false,
  });
});

test("organization change never carries a previous tenant's overview into the new selection", () => {
  const view = overviewRequestView(
    'loading',
    overviewSelectionKey('org-1', '7d'),
    overviewSelectionKey('org-2', '30d'),
    'old organization data',
  );
  assert.deepEqual(view, { status: 'loading', overview: null, stale: false, refreshing: false, refreshError: false });
});

test('failed background refetch preserves cached overview and reports a localized refresh error state', () => {
  const key = overviewSelectionKey('org-1', '7d');
  assert.deepEqual(overviewRequestView('error', key, key, 'cached'), {
    status: 'ready', overview: 'cached', stale: false, refreshing: false, refreshError: true,
  });
});
