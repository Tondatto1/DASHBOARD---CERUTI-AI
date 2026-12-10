import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { ApiError } from "../src/auth/api.ts";

const urlHelpers = await import("../src/auth/magic-link-url.ts").catch(() => null);
const api = await import("../src/auth/api.ts").catch(() => null);
const activationPage = await import("../src/components/FirstAccessActivation.tsx").catch(() => null);

test("first access reads the token only from /ativar-conta fragment and removes it from history", () => {
  assert.ok(urlHelpers?.takeDashboardAccessTokenFromLocation, "shared public access token reader should exist");
  let replaced: { state: unknown; title: string; url: string | URL | null | undefined } | null = null;
  const state = { navigation: 1 };
  const token = urlHelpers.takeDashboardAccessTokenFromLocation(
    { pathname: "/ativar-conta", search: "", hash: "#token=alpha.opaque-token" },
    { state, replaceState: (nextState, title, url) => { replaced = { state: nextState, title, url }; } },
  );
  assert.equal(token, "alpha.opaque-token");
  assert.deepEqual(replaced, { state, title: "", url: "/ativar-conta" });
});

test("the shared reader keeps /acesso behavior and never reads a token on another route", () => {
  assert.ok(urlHelpers?.takeDashboardAccessTokenFromLocation, "shared public access token reader should exist");
  const history = { state: null, replaceState: () => undefined };
  assert.equal(urlHelpers.takeDashboardAccessTokenFromLocation({ pathname: "/acesso", search: "", hash: "#token=magic" }, history), "magic");
  assert.equal(urlHelpers.takeDashboardAccessTokenFromLocation({ pathname: "/ativar-conta/confirmar", search: "", hash: "#token=excluded" }, history), null);
  assert.equal(urlHelpers.takeDashboardAccessTokenFromLocation({ pathname: "/ativar-conta", search: "?token=query", hash: "" }, history), null);
});

test("first access calls the official relative POST with token and email and adopts the returned session", async (t) => {
  assert.ok(api?.completeDashboardFirstAccess, "first access API operation should exist");
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  let request: { input: RequestInfo | URL; init?: RequestInit } | null = null;
  globalThis.fetch = (async (input, init) => {
    request = { input, init };
    return Response.json({ ok: true, session: { accessToken: "alpha-session", accessExpiresAt: "2026-12-08T13:00:00.000Z" } });
  }) as typeof fetch;

  const session = await api.completeDashboardFirstAccess("opaque-alpha-token", " user@example.test ");
  assert.deepEqual(session, { accessToken: "alpha-session", accessExpiresAt: "2026-12-08T13:00:00.000Z" });
  assert.equal(request?.input, "/identity/first-access/complete");
  assert.equal(request?.init?.method, "POST");
  assert.equal(request?.init?.credentials, "include");
  assert.equal(request?.init?.cache, "no-store");
  assert.deepEqual(JSON.parse(String(request?.init?.body)), { token: "opaque-alpha-token", email: "user@example.test" });
  assert.equal(new Headers(request?.init?.headers).has("origin"), false);
});

test("a failed first access preserves the current session and is not retried", async (t) => {
  assert.ok(api?.completeDashboardFirstAccess, "first access API operation should exist");
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = (async () => Response.json({ ok: true, session: { accessToken: "existing", accessExpiresAt: "" } })) as typeof fetch;
  await api.login("user@example.test", "password");
  let calls = 0;
  globalThis.fetch = (async () => {
    calls += 1;
    return Response.json({ ok: false, error: { code: "EMAIL_UNAVAILABLE", message: "unavailable" } }, { status: 409 });
  }) as typeof fetch;

  await assert.rejects(api.completeDashboardFirstAccess("opaque-token", "user@example.test"));
  assert.equal(api.getCurrentAccessToken(), "existing");
  assert.equal(calls, 1);
});

test("first access error states distinguish invalid links, email correction, conflict, rate limit, and uncertainty", async () => {
  assert.ok(activationPage?.resolveFirstAccessError, "first access error resolver should exist");
  for (const code of ["FIRST_ACCESS_TOKEN_INVALID", "FIRST_ACCESS_TOKEN_EXPIRED", "FIRST_ACCESS_TOKEN_USED"]) {
    const result = activationPage.resolveFirstAccessError(new ApiError("invalid", 401, code));
    assert.equal(result.state, "unavailable");
    assert.equal(result.keepToken, false);
    assert.equal(result.message, activationPage.resolveFirstAccessError(new ApiError("expired", 401, "OTHER_TOKEN_STATE")).message);
  }
  const email = activationPage.resolveFirstAccessError(new ApiError("unavailable", 409, "EMAIL_UNAVAILABLE"));
  assert.equal(email.state, "email-error");
  assert.equal(email.keepToken, true);
  const conflict = activationPage.resolveFirstAccessError(new ApiError("conflict", 409, "MAGIC_LINK_SESSION_CONFLICT"));
  assert.equal(conflict.state, "conflict");
  assert.equal(conflict.keepToken, true);
  const rate = activationPage.resolveFirstAccessError(new ApiError("rate", 429, "RATE_LIMITED", undefined, "45"));
  assert.equal(rate.state, "rate-limited");
  assert.equal(rate.keepToken, true);
  assert.ok(rate.retryAt && rate.retryAt >= Date.now() + 44_000);
  const uncertain = activationPage.resolveFirstAccessError(new TypeError("network error"));
  assert.equal(uncertain.state, "temporary-error");
  assert.equal(uncertain.keepToken, false);
});

test("the activation screen requires explicit submit and does not expose token in its HTML", async () => {
  assert.ok(activationPage?.FirstAccessActivation, "activation page should exist");
  const React = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const html = renderToStaticMarkup(React.createElement(activationPage.FirstAccessActivation, {
    initialToken: "never-render-this-alpha-token",
    onAuthenticated: async () => undefined,
  }));
  assert.match(html, /Bem-vindo ao Ceruti!/u);
  assert.match(html, /type="email"/u);
  assert.match(html, /Acessar Dashboard/u);
  assert.doesNotMatch(html, /never-render-this-alpha-token/u);
  assert.doesNotMatch(html, /Ativando|Concluindo cadastro/u);
});

test("Vercel activation route has no-store and no-referrer with host-scoped API rewrites", async () => {
  const vercel = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8")) as {
    headers?: Array<{ source?: string; headers?: Array<{ key?: string; value?: string }> }>;
    rewrites?: Array<{ source?: string; destination?: string; has?: Array<{ type?: string; value?: string }> }>;
  };
  const routeHeaders = vercel.headers?.find((item) => item.source === "/ativar-conta")?.headers ?? [];
  assert.ok(routeHeaders.some((header) => header.key?.toLowerCase() === "cache-control" && header.value?.includes("no-store")));
  assert.ok(routeHeaders.some((header) => header.key?.toLowerCase() === "referrer-policy" && header.value === "no-referrer"));
  assert.ok(vercel.rewrites?.some((rewrite) => rewrite.source === "/ativar-conta" && rewrite.destination === "/index.html"));
  assert.ok(vercel.rewrites?.some((rewrite) => rewrite.source === "/identity/:path*" && rewrite.destination === "https://api.ceruti.ia.br/identity/:path*"));
  assert.ok(vercel.rewrites?.some((rewrite) => rewrite.source === "/identity/:path*"
    && rewrite.destination === "https://staging-api.ceruti.ia.br/identity/:path*"
    && rewrite.has?.some((condition) => condition.type === "host" && condition.value === "dashboard-lab.ceruti.ia.br")));
});
