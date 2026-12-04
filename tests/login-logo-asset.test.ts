import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

test("Vite serves the tracked logo from the case-sensitive public directory", () => {
  const viteConfig = readFileSync(new URL("../vite.config.ts", import.meta.url), "utf8");
  const logoSource = readFileSync(new URL("../src/components/Logo.tsx", import.meta.url), "utf8");
  const faviconPath = new URL("../public/favicon.svg", import.meta.url);

  assert.match(viteConfig, /publicDir:\s*["']public["']/u);
  assert.equal(existsSync(faviconPath), true);
  assert.match(logoSource, /src=["']\/favicon\.svg["']/u);
});
