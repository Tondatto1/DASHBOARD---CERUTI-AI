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

test("selection change hides previous metrics until the new response wins", async () => {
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

  currentKey = overviewSelectionKey("org-2", "30d");
  const newKey = currentKey;
  const newRequest = loader.run(() => new Promise<string>((resolve) => {
    resolveNew = resolve;
  })).then((result) => {
    if (result !== undefined && currentKey === newKey) {
      loadedKey = newKey;
      loadedOverview = result;
    }
  });

  assert.deepEqual(overviewRequestView("ready", loadedKey, currentKey, loadedOverview), {
    status: "loading",
    overview: null,
  });

  resolveNew("B");
  await newRequest;
  assert.deepEqual(overviewRequestView("ready", loadedKey, currentKey, loadedOverview), {
    status: "ready",
    overview: "B",
  });

  resolveOld("A tardio");
  await oldRequest;
  assert.deepEqual(overviewRequestView("ready", loadedKey, currentKey, loadedOverview), {
    status: "ready",
    overview: "B",
  });
});
