import assert from "node:assert/strict";
import { test } from "node:test";

import { capacityDisplayState } from "../src/dashboard/capacity.ts";

test("team capacity is explicit while the shared overview request is loading", () => {
  assert.deepEqual(capacityDisplayState("loading", null), {
    kind: "loading",
    label: "Carregando capacidade...",
  });
});

test("team capacity is explicit when the shared overview request failed", () => {
  assert.deepEqual(capacityDisplayState("error", null), {
    kind: "error",
    label: "Capacidade indisponível",
  });
});
