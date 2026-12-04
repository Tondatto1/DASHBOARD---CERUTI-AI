import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { createCrmImportClient } from "../src/dashboard/crm/imports";
import { createCrmImportAttempt } from "../src/dashboard/crm/import-flow";

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

test("CRM import API preserves the selected organization and authenticated session", async () => {
  let received: Request | undefined;
  globalThis.fetch = async (input, init) => {
    received = new Request(new URL(String(input), "http://localhost"), init);
    return Response.json({ ok: true, data: { version: "crm-import-v1", fields: [], ambiguityRules: [], limits: {}, executionLimits: {}, behavior: { executionAuthorization: "REQUIRES_REAUTHORIZATION" } } });
  };

  await createCrmImportClient({ accessToken: "session-token", organizationId: "org-selected" }).getSchema();

  assert.equal(received?.headers.get("authorization"), "Bearer session-token");
  assert.equal(received?.headers.get("x-organization-id"), "org-selected");
  assert.equal(received?.url, "http://localhost/dashboard/crm/imports/schema");
});

test("execute resends the file and exact choices with confirmation and idempotency key", async () => {
  let received: Request | undefined;
  globalThis.fetch = async (input, init) => {
    received = new Request(new URL(String(input), "http://localhost"), init);
    return Response.json({ ok: true, data: { counts: { created: 1, reused: 0, skipped: 0 }, outcomes: [{ rowNumber: 2, entity: "customer", status: "CREATED", recordId: "customer-1" }], replayed: false } });
  };
  const file = new File(["Nome\nCliente teste"], "clientes.csv", { type: "text/csv" });
  const client = createCrmImportClient({ accessToken: "session-token", organizationId: "org-selected" });

  await client.execute({
    file, worksheet: "CSV", mapping: [{ columnIndex: 0, targetKey: "customer.displayName" }],
    choices: [{ rowNumber: 2, entity: "customer", action: "CREATE" }],
    sourceNamespace: "dashboard-upload", idempotencyKey: "crm-import-attempt-0001",
  });

  const request = received!;
  const form = await request.formData();
  assert.equal(request.headers.get("idempotency-key"), "crm-import-attempt-0001");
  assert.equal(form.get("file") instanceof File, true);
  assert.equal((form.get("file") as File).name, "clientes.csv");
  assert.equal(form.get("worksheet"), "CSV");
  assert.equal(form.get("mapping"), JSON.stringify([{ columnIndex: 0, targetKey: "customer.displayName" }]));
  assert.equal(form.get("choices"), JSON.stringify([{ rowNumber: 2, entity: "customer", action: "CREATE" }]));
  assert.equal(form.get("sourceNamespace"), "dashboard-upload");
  assert.equal(form.get("confirmed"), "true");
});

test("analysis and preview resend the selected worksheet and mapping as multipart form data", async () => {
  const requests: Request[] = [];
  globalThis.fetch = async (input, init) => {
    requests.push(new Request(new URL(String(input), "http://localhost"), init));
    return Response.json({ ok: true, data: {} });
  };
  const file = new File(["Nome\nCliente"], "clientes.csv", { type: "text/csv" });
  const client = createCrmImportClient({ accessToken: "session-token", organizationId: "org-selected" });
  await client.analyze(file);
  await client.preview(file, [{ columnIndex: 0, targetKey: "customer.displayName" }], "CSV");

  assert.equal(requests[0]?.url, "http://localhost/dashboard/crm/imports/analyze");
  assert.equal((await requests[0]!.formData()).get("file") instanceof File, true);
  const preview = await requests[1]!.formData();
  assert.equal(preview.get("worksheet"), "CSV");
  assert.equal(preview.get("mapping"), JSON.stringify([{ columnIndex: 0, targetKey: "customer.displayName" }]));
});

test("XLSX worksheet selection and changes are sent to analyze", async () => {
  const requests: Request[] = [];
  globalThis.fetch = async (input, init) => {
    requests.push(new Request(new URL(String(input), "http://localhost"), init));
    return Response.json({ ok: true, data: {} });
  };
  const file = new File(["workbook"], "crm.xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const client = createCrmImportClient({ accessToken: "session-token", organizationId: "org-selected" });

  await client.analyze(file);
  await client.analyze(file, "Empresas");
  await client.analyze(file, "Contatos");

  assert.deepEqual(await Promise.all(requests.map(async (request) => (await request.formData()).get("worksheet"))), [null, "Empresas", "Contatos"]);
});

test("analysis errors retain a safe request ID for diagnostics", async () => {
  globalThis.fetch = async () => Response.json({
    ok: false,
    error: { code: "INTERNAL_ERROR", message: "Internal server error", requestId: "req-analyze-500" },
  }, { status: 500 });
  const client = createCrmImportClient({ accessToken: "session-token", organizationId: "org-selected" });

  await assert.rejects(client.analyze(new File(["Nome\nCliente"], "clientes.csv")), (error: unknown) => {
    assert.equal((error as { requestId?: string }).requestId, "req-analyze-500");
    return true;
  });
});

test("retrying one immutable attempt sends identical multipart content and the same key", async () => {
  const requests: Array<{ key: string | null; fields: Record<string, string> }> = [];
  globalThis.fetch = async (input, init) => {
    const request = new Request(new URL(String(input), "http://localhost"), init);
    const form = await request.formData();
    const file = form.get("file") as File;
    requests.push({ key: request.headers.get("idempotency-key"), fields: {
      file: `${file.name}:${await file.text()}`,
      worksheet: String(form.get("worksheet")), mapping: String(form.get("mapping")),
      choices: String(form.get("choices")), sourceNamespace: String(form.get("sourceNamespace")), confirmed: String(form.get("confirmed")),
    } });
    if (requests.length === 1) throw new TypeError("network unavailable");
    return Response.json({ ok: true, data: { counts: { created: 1, reused: 0, skipped: 0 }, outcomes: [], replayed: true } });
  };
  const attempt = createCrmImportAttempt({
    file: new File(["Cliente teste"], "cliente.csv"), worksheet: "CSV",
    mapping: [{ columnIndex: 0, targetKey: "customer.displayName" }],
    choices: [{ rowNumber: 2, entity: "customer", action: "CREATE" }], sourceNamespace: "dashboard-file",
  }, "crm-import-retry-0001");
  const client = createCrmImportClient({ accessToken: "session-token", organizationId: "org-selected" });
  await assert.rejects(client.execute(attempt), TypeError);
  const replay = await client.execute(attempt);

  assert.equal(replay.replayed, true);
  assert.equal(requests.length, 2);
  assert.equal(requests[0]?.key, "crm-import-retry-0001");
  assert.deepEqual(requests[1], requests[0]);
});

