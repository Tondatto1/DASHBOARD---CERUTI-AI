import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ApiError } from "../src/auth/api.ts";

const urlHelpers = await import("../src/auth/magic-link-url.ts").catch(() => null);
const api = await import("../src/auth/api.ts").catch(() => null);
const accessPage = await import("../src/components/MagicLinkAccess.tsx").catch(() => null);

test("takes the opaque token from the /acesso fragment and removes it while preserving path and query", () => {
  assert.ok(urlHelpers, "Magic Link URL helper should exist");
  let replacement: { state: unknown; title: string; url: string | URL | null | undefined } | null = null;
  const state = { navigation: 3 };
  const token = urlHelpers.takeMagicLinkTokenFromLocation(
    { pathname: "/acesso", search: "?source=agent", hash: "#token=opaque.secret-value" },
    { state, replaceState: (nextState, title, url) => { replacement = { state: nextState, title, url }; } },
  );

  assert.equal(token, "opaque.secret-value");
  assert.deepEqual(replacement, { state, title: "", url: "/acesso?source=agent" });
});

test("does not read tokens from queries or unrelated routes", () => {
  assert.ok(urlHelpers, "Magic Link URL helper should exist");
  let replacements = 0;
  const history = { state: null, replaceState: () => { replacements += 1; } };
  assert.equal(urlHelpers.takeMagicLinkTokenFromLocation({ pathname: "/login", search: "?token=query-secret", hash: "#token=hash-secret" }, history), null);
  assert.equal(urlHelpers.takeMagicLinkTokenFromLocation({ pathname: "/acesso", search: "?token=query-secret", hash: "#state=other" }, history), null);
  assert.equal(replacements, 1, "only the /acesso fragment should be removed");
});

test("Magic Link consume uses the documented relative POST and adopts only a successful session", async (t) => {
  assert.ok(api?.consumeDashboardMagicLink, "Magic Link API client should exist");
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = (async () => Response.json({ ok: true, session: {
    accessToken: "ordinary-dashboard-access-token",
    accessExpiresAt: "2026-12-08T13:00:00.000Z",
  } })) as typeof fetch;
  await api.login("existing@example.test", "password");
  assert.equal(api.getCurrentAccessToken(), "ordinary-dashboard-access-token");

  let request: { input: RequestInfo | URL; init?: RequestInit } | null = null;
  globalThis.fetch = (async (input, init) => {
    request = { input, init };
    return Response.json({ ok: true, session: {
      accessToken: "magic-link-access-token",
      accessExpiresAt: "2026-12-08T13:05:00.000Z",
    } });
  }) as typeof fetch;
  const session = await api.consumeDashboardMagicLink("opaque-token-only-in-memory");

  assert.equal(session.accessToken, "magic-link-access-token");
  assert.equal(api.getCurrentAccessToken(), "magic-link-access-token");
  assert.equal(request?.input, "/identity/magic-link/consume");
  assert.equal(request?.init?.method, "POST");
  assert.equal(request?.init?.credentials, "include");
  assert.equal(request?.init?.cache, "no-store");
  assert.equal(new Headers(request?.init?.headers).get("content-type"), "application/json");
  assert.equal(new Headers(request?.init?.headers).has("origin"), false, "the browser controls Origin");
  assert.deepEqual(JSON.parse(String(request?.init?.body)), { token: "opaque-token-only-in-memory" });
});

test("a failed Magic Link consume preserves the existing access session", async (t) => {
  assert.ok(api?.consumeDashboardMagicLink, "Magic Link API client should exist");
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = (async () => Response.json({ ok: true, session: {
    accessToken: "existing-access-token",
    accessExpiresAt: "2026-12-08T13:00:00.000Z",
  } })) as typeof fetch;
  await api.login("existing@example.test", "password");
  globalThis.fetch = (async () => Response.json({ ok: false, error: { code: "MAGIC_LINK_SESSION_CONFLICT", message: "conflict" } }, { status: 409 })) as typeof fetch;

  await assert.rejects(api.consumeDashboardMagicLink("opaque-token"), (error: unknown) => (error as { code?: string }).code === "MAGIC_LINK_SESSION_CONFLICT");
  assert.equal(api.getCurrentAccessToken(), "existing-access-token");
});

test("rate limiting exposes Retry-After and never retries consumption automatically", async (t) => {
  assert.ok(api?.consumeDashboardMagicLink, "Magic Link API client should exist");
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  let calls = 0;
  globalThis.fetch = (async () => {
    calls += 1;
    return Response.json({ ok: false, error: { code: "RATE_LIMITED", message: "slow down" } }, {
      status: 429,
      headers: { "retry-after": "37" },
    });
  }) as typeof fetch;

  await assert.rejects(api.consumeDashboardMagicLink("opaque-token"), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.code, "RATE_LIMITED");
    assert.equal(error.retryAfter, "37");
    return true;
  });
  assert.equal(calls, 1);
});

test("a lost consume response is not retried and does not clear the current in-memory session", async (t) => {
  assert.ok(api?.consumeDashboardMagicLink, "Magic Link API client should exist");
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = (async () => Response.json({ ok: true, session: {
    accessToken: "existing-session-token",
    accessExpiresAt: "2026-12-08T13:00:00.000Z",
  } })) as typeof fetch;
  await api.login("existing@example.test", "password");
  let calls = 0;
  globalThis.fetch = (async () => {
    calls += 1;
    throw new TypeError("network response lost");
  }) as typeof fetch;

  await assert.rejects(api.consumeDashboardMagicLink("opaque-token"));
  assert.equal(calls, 1);
  assert.equal(api.getCurrentAccessToken(), "existing-session-token");
});

test("the access page keeps the token out of markup and waits for an explicit action", async () => {
  assert.ok(accessPage?.MagicLinkAccess, "Magic Link access page should exist");
  const React = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const html = renderToStaticMarkup(React.createElement(accessPage.MagicLinkAccess, {
    initialToken: "opaque-never-render-this",
    onAuthenticated: async () => undefined,
    hasCurrentSession: false,
    onSignOutCurrentSession: async () => true,
  }));

  assert.match(html, /Acesse seu Dashboard/u);
  assert.match(html, /Continuar/u);
  assert.doesNotMatch(html, /opaque-never-render-this/u);
  assert.doesNotMatch(html, /Validando acesso/u, "rendering the page must not consume the token");
});

test("the production document loads only the first-party app entry and does not install analytics", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const vercel = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8")) as {
    headers?: Array<{ source?: string; headers?: Array<{ key?: string; value?: string }> }>;
    rewrites?: Array<{ source?: string; destination?: string }>;
  };
  assert.doesNotMatch(html, /<script[^>]+src=["']https?:/iu);
  assert.doesNotMatch(html, /gtag|googletagmanager|posthog|segment\.com|clarity\.ms/iu);
  assert.ok(vercel.headers?.some((item) => item.source === "/acesso" && item.headers?.some((header) => header.key?.toLowerCase() === "referrer-policy" && header.value === "no-referrer")));
  assert.ok(vercel.headers?.some((item) => item.source === "/acesso" && item.headers?.some((header) => header.key?.toLowerCase() === "cache-control" && header.value?.includes("no-store"))));
  assert.ok(vercel.rewrites?.some((item) => item.source === "/acesso" && item.destination === "/index.html"));
});
