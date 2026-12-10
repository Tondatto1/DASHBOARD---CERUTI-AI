import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

type Rewrite = {
  source?: string;
  destination?: string;
  has?: Array<{ type?: string; value?: string }>;
};

const config = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8")) as {
  rewrites?: Rewrite[];
  headers?: Array<{ source?: string; headers?: Array<{ key?: string; value?: string }> }>;
};

test("API rewrites are restricted to the production and Lab hosts", () => {
  const apiRewrites = config.rewrites?.filter((rewrite) =>
    rewrite.destination?.startsWith("https://api.ceruti.ia.br/")
    || rewrite.destination?.startsWith("https://staging-api.ceruti.ia.br/"),
  ) ?? [];

  assert.deepEqual(apiRewrites, [
    {
      source: "/identity/:path*",
      has: [{ type: "host", value: "dashboard-ia.ceruti.ia.br" }],
      destination: "https://api.ceruti.ia.br/identity/:path*",
    },
    {
      source: "/identity/:path*",
      has: [{ type: "host", value: "dashboard-lab.ceruti.ia.br" }],
      destination: "https://staging-api.ceruti.ia.br/identity/:path*",
    },
    {
      source: "/dashboard/:path*",
      has: [{ type: "host", value: "dashboard-ia.ceruti.ia.br" }],
      destination: "https://api.ceruti.ia.br/dashboard/:path*",
    },
    {
      source: "/dashboard/:path*",
      has: [{ type: "host", value: "dashboard-lab.ceruti.ia.br" }],
      destination: "https://staging-api.ceruti.ia.br/dashboard/:path*",
    },
  ]);

  for (const path of [
    "/identity/magic-link/consume",
    "/identity/first-access/complete",
    "/dashboard/session",
    "/dashboard/crm/deals",
    "/dashboard/calendar/events",
  ]) {
    assert.ok(apiRewrites.some((rewrite) => rewrite.source?.startsWith(path.split("/").slice(0, 2).join("/") + "/"))
      || apiRewrites.some((rewrite) => rewrite.source === path), `expected API coverage for ${path}`);
  }
});

test("access routes keep token-safe response headers and have no API fallback", () => {
  for (const path of ["/acesso", "/ativar-conta"]) {
    const headers = config.headers?.find((item) => item.source === path)?.headers ?? [];
    assert.ok(headers.some((header) => header.key?.toLowerCase() === "cache-control" && header.value?.includes("no-store")));
    assert.ok(headers.some((header) => header.key?.toLowerCase() === "referrer-policy" && header.value === "no-referrer"));
    assert.ok(config.rewrites?.some((rewrite) => rewrite.source === path && rewrite.destination === "/index.html"));
  }
  assert.equal(config.rewrites?.some((rewrite) =>
    rewrite.destination?.startsWith("https://") && !rewrite.has?.some((condition) => condition.type === "host"),
  ), false);
});
