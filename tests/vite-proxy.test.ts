import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { localApiProxy, createLocalApiProxy } from "../src/config/apiProxy.ts";

test("Vite local API proxy targets the loopback B1 API", () => {
  assert.equal(localApiProxy.target, "http://127.0.0.1:3101");
  assert.equal(localApiProxy.changeOrigin, false);
});

test("Vite local API proxy can target the SSH tunnel from .env.local", () => {
  assert.equal(createLocalApiProxy({ VITE_API_PROXY_TARGET: "http://127.0.0.1:3102" }).target, "http://127.0.0.1:3102");
  assert.equal(createLocalApiProxy({}).target, "http://127.0.0.1:3101");
});

test("the versioned environment example never fixes the staging proxy port", () => {
  const example = readFileSync(new URL("../.env.example", import.meta.url), "utf8");

  assert.doesNotMatch(example, /127\.0\.0\.1:3102/);
  assert.equal(createLocalApiProxy({}).target, "http://127.0.0.1:3101");
});
