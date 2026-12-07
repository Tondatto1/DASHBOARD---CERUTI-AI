import assert from "node:assert/strict";
import test from "node:test";
import { applyBulkImportChoice, canExecuteCrmImport, choicesForPreview, createCrmImportAttempt, crmImportFieldsForContext, eligibleImportReviewRows, filterImportAnalysisColumns, filterImportPreviewRecords, importEntities, importFailureMessage, importIssuesForRow, importStepAfter, importStepBefore, importReviewSummary, isImportAnalysisComplete, isImportWorksheetSelectionPending, isUncertainCrmImportExecution, localizedImportIssue, localizedImportRecordStatus, pageImportPreviewRecords, primaryImportEntities, relationshipImportFieldsForContext, selectExternalIdentifierColumn, suggestedImportMapping, contextualImportMapping, updateImportChoice, validateCrmImportFile, validateImportExecution, sampleValueForColumn, reviewReadinessMessage, supportsExternalIdentifier } from "../src/dashboard/crm/import-flow";
import type { CrmImportAnalyze, CrmImportChoice, CrmImportPreview, CrmImportSchema } from "../src/dashboard/crm/imports";

const analysis: CrmImportAnalyze = {
  format: "CSV", worksheets: ["CSV"], selectedWorksheet: "CSV", headers: ["Cliente", "E-mail"],
  columns: [
    { index: 0, header: "Cliente", inferredType: "text", state: "SUGGESTED", candidates: [{ key: "customer.displayName", score: 96, headerSignal: 1, valueSignal: 0.9, contextSignal: 1, evidence: [] }] },
    { index: 1, header: "E-mail", inferredType: "email", state: "REVIEW_REQUIRED", candidates: [{ key: "contact.email", score: 60, headerSignal: 1, valueSignal: 0.2, contextSignal: 0, evidence: [] }] },
  ], samples: [], sampleLimits: { rows: 5, columns: 20, textCharacters: 80 }, delimiter: ";", schemaVersion: "v1", limits: {} as never,
};

const preview: CrmImportPreview = {
  format: "CSV", worksheet: "CSV", schemaVersion: "v1", counts: { valid: 1, invalid: 0, reviewRequired: 0 },
  records: [{ rowNumber: 2, status: "VALID", unresolvedReferences: [], relationships: [] }],
  issues: [], mappingIssues: [], authorization: { executionStatus: "REQUIRES_REAUTHORIZATION" }, limits: {} as never,
};

test("analysis applies its server file limit while execution keeps its separate backend limit", () => {
  assert.equal(validateCrmImportFile(new File(["a,b\n1,2"], "data.csv"), 2 * 1024 * 1024), null);
  assert.match(validateCrmImportFile(new File(["x"], "data.json")) || "", /CSV ou XLSX/);
  assert.match(validateCrmImportFile(new File([], "empty.csv")) || "", /vazio/);
  assert.match(validateCrmImportFile(new File([new Uint8Array(2 * 1024 * 1024 + 1)], "big.xlsx"), 2 * 1024 * 1024) || "", /2 MiB.*análise/);
  assert.equal(validateCrmImportFile(new File([new Uint8Array(2 * 1024 * 1024 + 1)], "big.xlsx")), null);
});

test("mapping keeps only confident suggestions and derives explicit decisions per mapped entity", () => {
  const mapping = suggestedImportMapping(analysis);
  assert.deepEqual(mapping, [{ columnIndex: 0, targetKey: "customer.displayName" }, { columnIndex: 1, targetKey: null }]);
  assert.deepEqual(importEntities([{ columnIndex: 0, targetKey: "customer.displayName" }, { columnIndex: 1, targetKey: "contact.email" }]), ["customer", "contact"]);
  const choices = choicesForPreview(preview, mapping);
  assert.deepEqual(choices, [{ rowNumber: 2, entity: "customer", action: "" }]);
  assert.ok(validateImportExecution(preview, [{ columnIndex: 0, targetKey: "customer.displayName" }], choices, "CSV", "source-file", 25).some((issue) => issue.includes("Escolha uma ação")));
  assert.deepEqual(updateImportChoice(choices, 2, "customer", "LINK_EXISTING", " cust-1 "), [{ rowNumber: 2, entity: "customer", action: "LINK_EXISTING", targetRecordId: "cust-1" }]);
});

test("five-step flow provides explicit source, mapping, review, confirmation and result stages", () => {
  assert.equal(importStepAfter("source"), "mapping");
  assert.equal(importStepAfter("mapping"), "review");
  assert.equal(importStepAfter("review"), "confirmation");
  assert.equal(importStepAfter("confirmation"), "result");
  assert.equal(importStepAfter("result"), "result");
  assert.equal(importStepBefore("result"), "confirmation");
  assert.equal(importStepBefore("mapping"), "source");
  assert.equal(importStepBefore("source"), "source");
});

test("column suggestions follow the selected entity and keep external IDs outside commercial mapping", () => {
  const fields: CrmImportSchema["fields"] = [
    { key: "customer.displayName", entity: "customer", label: "Nome do cliente", type: "text", normalization: "trim", aliases: [], classification: "ATTRIBUTE", requiredFor: [], validatorId: "text", dependencies: [], permission: "crm:import" },
    { key: "farm.municipality", entity: "farm", label: "Município", type: "text", normalization: "trim", aliases: [], classification: "ATTRIBUTE", requiredFor: [], validatorId: "text", dependencies: [], permission: "crm:import", relationship: { sourceEntity: "farm", targetEntity: "customer", cardinality: "MANY_TO_ONE" } },
    { key: "customer.externalId", entity: "customer", label: "External ID", type: "text", normalization: "trim", aliases: [], classification: "EXTERNAL_IDENTIFIER", requiredFor: [], validatorId: "text", dependencies: [], permission: "crm:import" },
  ];
  const contextualAnalysis: CrmImportAnalyze = {
    ...analysis,
    headers: ["Customer", "City", "External ID"],
    columns: [
      { index: 0, header: "Customer", inferredType: "text", state: "SUGGESTED", candidates: [{ key: "customer.displayName", score: 95, headerSignal: 1, valueSignal: 1, contextSignal: 1, evidence: [] }] },
      { index: 1, header: "City", inferredType: "text", state: "SUGGESTED", candidates: [{ key: "farm.municipality", score: 90, headerSignal: 1, valueSignal: 1, contextSignal: 1, evidence: [] }] },
      { index: 2, header: "External ID", inferredType: "text", state: "SUGGESTED", candidates: [{ key: "customer.externalId", score: 90, headerSignal: 1, valueSignal: 1, contextSignal: 1, evidence: [] }] },
    ],
  };

  assert.deepEqual(primaryImportEntities(fields), ["customer", "farm"]);
  assert.deepEqual(crmImportFieldsForContext(fields, "customer").map((field) => field.key), ["customer.displayName"]);
  assert.deepEqual(relationshipImportFieldsForContext(fields, "customer").map((field) => field.key), ["farm.municipality"]);
  assert.equal(supportsExternalIdentifier(fields, "customer"), true);
  assert.equal(supportsExternalIdentifier(fields, "farm"), false);
  assert.deepEqual(selectExternalIdentifierColumn([
    { columnIndex: 0, targetKey: "customer.displayName" },
    { columnIndex: 1, targetKey: null, externalIdentifier: true, externalIdentifierEntity: "customer" },
  ], 0, "customer"), [
    { columnIndex: 0, targetKey: null, externalIdentifier: true, externalIdentifierEntity: "customer" },
    { columnIndex: 1, targetKey: null },
  ]);
  assert.deepEqual(contextualImportMapping(contextualAnalysis, fields, "customer"), [
    { columnIndex: 0, targetKey: "customer.displayName" },
    { columnIndex: 1, targetKey: null },
    { columnIndex: 2, targetKey: null },
  ]);
  assert.equal(contextualImportMapping(contextualAnalysis, fields, "farm")[1]?.targetKey, "farm.municipality");
});

test("mapping search covers source columns, selected targets and trusted API suggestions while pending filter stays exact", () => {
  const fields = [{ key: "customer.displayName", label: "Nome do cliente" }, { key: "contact.email", label: "E-mail do contato" }];
  const mapped = [{ columnIndex: 0, targetKey: "customer.displayName" }, { columnIndex: 1, targetKey: null }];
  assert.deepEqual(filterImportAnalysisColumns(analysis, mapped, fields, { query: "cliente" }).map((column) => column.index), [0]);
  assert.deepEqual(filterImportAnalysisColumns(analysis, mapped, fields, { query: "e-mail" }).map((column) => column.index), [1]);
  assert.deepEqual(filterImportAnalysisColumns(analysis, mapped, fields, { pendingOnly: true }).map((column) => column.index), [1]);
  assert.deepEqual(filterImportAnalysisColumns(analysis, mapped, fields, { pendingOnly: true, ignoredColumns: new Set([1]) }), []);
});

test("review localizes API statuses and bulk choices expand only over eligible rows", () => {
  const review: CrmImportPreview = {
    ...preview,
    records: [
      { ...preview.records[0]!, rowNumber: 2, status: "VALID" },
      { ...preview.records[0]!, rowNumber: 3, status: "VALID" },
      { ...preview.records[0]!, rowNumber: 4, status: "REVIEW_REQUIRED" },
      { ...preview.records[0]!, rowNumber: 5, status: "INVALID" },
    ],
    issues: [{ row: 4, columnIndex: 0, header: "Cliente", target: null, code: "AMBIGUOUS", message: "Escolha a correspondência correta.", severity: "ERROR" }],
  };
  const mapping = [{ columnIndex: 0, targetKey: "customer.displayName" }];
  const choices = choicesForPreview(review, mapping);
  const bulk = applyBulkImportChoice(review, choices, "customer", "CREATE");

  assert.equal(localizedImportRecordStatus("VALID"), "Pronto");
  assert.equal(localizedImportRecordStatus("REVIEW_REQUIRED"), "Pendente");
  assert.equal(localizedImportRecordStatus("INVALID"), "Com erro");
  assert.deepEqual(bulk.map((choice) => choice.action), ["CREATE", "CREATE", "", ""]);
  assert.deepEqual(eligibleImportReviewRows(review), [2, 3]);
  assert.deepEqual(eligibleImportReviewRows({ ...review, mappingIssues: [{ columnIndex: 0, targetKey: "customer.displayName", code: "INVALID_MAPPING", message: "Invalid", severity: "ERROR" }] }), []);
  assert.deepEqual(importReviewSummary(review, bulk), { create: 2, link: 0, skip: 0, pending: 2, invalid: 1, review: 1 });
  assert.deepEqual(localizedImportIssue(review.issues[0]!), {
    location: "Linha 4 · Cliente",
    message: "Escolha a correspondência correta.",
    guidance: "Revise o destino ou ignore a coluna.",
  });
  assert.deepEqual(localizedImportIssue({ row: null, columnIndex: 1, header: "Cliente", targetKey: "customer.displayName", code: "DUPLICATE_TARGET", message: "Duplicate target", severity: "ERROR" }), {
    location: "Cliente",
    message: "Mais de uma coluna aponta para este campo.",
    guidance: "Mantenha apenas uma coluna com esse destino e ignore as outras.",
  });
});

test("review issues attach by structured row number so row 1 never captures row 19", () => {
  const review: CrmImportPreview = { ...preview, records: [
    { ...preview.records[0]!, rowNumber: 1, status: "INVALID" },
    { ...preview.records[0]!, rowNumber: 19, status: "INVALID" },
  ], issues: [
    { row: 1, columnIndex: 0, header: "Nome", target: "customer.displayName", code: "REQUIRED", message: "Nome obrigatório", severity: "ERROR" },
    { row: 19, columnIndex: 1, header: "E-mail", target: "contact.email", code: "INVALID_EMAIL", message: "E-mail inválido", severity: "ERROR" },
  ] };
  assert.deepEqual(importIssuesForRow(review, 1).map((issue) => issue.message), ["Este campo é obrigatório."]);
  assert.deepEqual(importIssuesForRow(review, 19).map((issue) => issue.message), ["E-mail inválido"]);
});

test("review filters use only server preview statuses, decisions, issues and sampled values", () => {
  const review: CrmImportPreview = { ...preview, records: [
    { ...preview.records[0]!, rowNumber: 2, status: "VALID" },
    { ...preview.records[0]!, rowNumber: 3, status: "REVIEW_REQUIRED", unresolvedReferences: [{ target: "customer", targetEntity: "customer", resolution: "AMBIGUOUS" }] },
    { ...preview.records[0]!, rowNumber: 4, status: "INVALID" },
    { ...preview.records[0]!, rowNumber: 5, status: "VALID" },
  ], issues: [
    { row: 3, columnIndex: 0, header: "Cliente", target: "customer.displayName", code: "DUPLICATE_CANDIDATE", message: "Há mais de uma correspondência.", severity: "WARNING" },
    { row: 4, columnIndex: 0, header: "Cliente", target: "customer.displayName", code: "REQUIRED", message: "Cliente obrigatório.", severity: "ERROR" },
  ] };
  const decisions = [
    { rowNumber: 2, entity: "customer" as const, action: "CREATE" as const },
    { rowNumber: 3, entity: "customer" as const, action: "" as const },
    { rowNumber: 4, entity: "customer" as const, action: "" as const },
    { rowNumber: 5, entity: "customer" as const, action: "SKIP" as const },
  ];
  const options = (filter: "all" | "ready" | "error" | "duplicates" | "warnings" | "ignored", query = "") => ({ filter, query, decisions, samples: [{ rowNumber: 2, values: ["Fazenda Boa Vista"] }] });
  assert.deepEqual(filterImportPreviewRecords(review, options("all")).map((record) => record.rowNumber), [2, 3, 4, 5]);
  assert.deepEqual(filterImportPreviewRecords(review, options("ready")).map((record) => record.rowNumber), [2]);
  assert.deepEqual(filterImportPreviewRecords(review, options("error")).map((record) => record.rowNumber), [4]);
  assert.deepEqual(filterImportPreviewRecords(review, options("duplicates")).map((record) => record.rowNumber), [3]);
  assert.deepEqual(filterImportPreviewRecords(review, options("warnings")).map((record) => record.rowNumber), [3]);
  assert.deepEqual(filterImportPreviewRecords(review, options("ignored")).map((record) => record.rowNumber), [5]);
  assert.deepEqual(filterImportPreviewRecords(review, options("all", "Boa Vista")).map((record) => record.rowNumber), [2]);
});

test("review pagination is stable for empty and oversized pages and bulk actions can target selected eligible rows", () => {
  const records = Array.from({ length: 120 }, (_, index) => ({ ...preview.records[0]!, rowNumber: index + 2 }));
  assert.equal(pageImportPreviewRecords(records, 0, 50).records.length, 50);
  assert.equal(pageImportPreviewRecords(records, 2, 50).records.length, 20);
  assert.equal(pageImportPreviewRecords(records, 99, 50).page, 2);
  assert.equal(pageImportPreviewRecords([], 0).pageCount, 1);
  const review: CrmImportPreview = { ...preview, records: records.slice(0, 3) };
  const decisions = choicesForPreview(review, [{ columnIndex: 0, targetKey: "customer.displayName" }]);
  assert.deepEqual(applyBulkImportChoice(review, decisions, "customer", "SKIP", [3]).map((item) => item.action), ["", "SKIP", ""]);
});

test("analysis and preview failures allow safe retries and show only a request ID", () => {
  const serverFailure = { status: 500, code: "INTERNAL_ERROR", message: "database password leaked", requestId: "req-abc-123" };
  const analysisMessage = importFailureMessage("analyze", serverFailure);
  const previewMessage = importFailureMessage("preview", serverFailure);

  assert.match(analysisMessage, /analisar o arquivo/);
  assert.match(analysisMessage, /tente novamente/i);
  assert.match(analysisMessage, /requestId: req-abc-123/);
  assert.doesNotMatch(analysisMessage, /idempotência|database password|INTERNAL_ERROR/);
  assert.match(previewMessage, /prévia/);
  assert.match(previewMessage, /tente novamente/i);
  assert.match(previewMessage, /requestId: req-abc-123/);
  assert.doesNotMatch(previewMessage, /idempotência|database password|INTERNAL_ERROR/);
});

test("empty server analysis is not treated as a completed zero-column analysis", () => {
  assert.equal(isImportAnalysisComplete(analysis), true);
  assert.equal(isImportAnalysisComplete({ ...analysis, columns: [] }), false);
  assert.equal(isImportAnalysisComplete({ ...analysis, headers: [], columns: [] }), false);
});

test("XLSX analysis with discovered sheets and no selected worksheet waits for user selection", () => {
  const waiting = { ...analysis, format: "XLSX" as const, worksheets: ["Empresas", "Contatos", "Negocios", "LEIA-ME"], selectedWorksheet: null, headers: [], columns: [] };
  assert.equal(isImportWorksheetSelectionPending(waiting), true);
  assert.equal(isImportAnalysisComplete(waiting), false);
  assert.equal(isImportWorksheetSelectionPending({ ...waiting, worksheets: [] }), false);
  assert.equal(isImportAnalysisComplete({ ...analysis, selectedWorksheet: null }), false);
});

test("column samples use only values returned by the analysis and review text explains pending actions", () => {
  const sampled = { ...analysis, samples: [{ rowNumber: 2, values: ["ACME Agro", "farmer@example.test"] }] };
  assert.equal(sampleValueForColumn(sampled, 0), "ACME Agro");
  assert.equal(sampleValueForColumn(sampled, 1), "farmer@example.test");
  assert.equal(sampleValueForColumn({ ...analysis, samples: [] }, 0), null);
  assert.match(reviewReadinessMessage(5, 5), /dados est[aã]o v[aá]lidos/i);
});

test("only an uncertain confirmed execution recommends retrying the same idempotency key", () => {
  assert.equal(isUncertainCrmImportExecution({ status: 503 }), true);
  assert.equal(isUncertainCrmImportExecution({ name: "TypeError" }), true);
  assert.equal(isUncertainCrmImportExecution({ status: 429 }), false);
  assert.equal(isUncertainCrmImportExecution({ status: 422 }), false);
  assert.match(importFailureMessage("execute", { status: 503 }), /mesma tentativa.*mesma chave de idempotência/);
  assert.match(importFailureMessage("execute", { name: "TypeError" }), /mesma tentativa.*mesma chave de idempotência/);
  assert.match(importFailureMessage("execute", { status: 401 }), /sessão expirou/);
  assert.match(importFailureMessage("execute", { status: 403 }), /não permite/);
  assert.match(importFailureMessage("execute", { status: 409, code: "CRM_IMPORT_IDEMPOTENCY_CONFLICT" }), /outro conteúdo/);
  assert.match(importFailureMessage("execute", { status: 413 }), /limite permitido/);
  assert.match(importFailureMessage("execute", { status: 422, message: "Dados rejeitados" }), /Dados rejeitados/);
  assert.match(importFailureMessage("execute", { status: 429, retryAfter: "4" }), /após 4/);
  assert.doesNotMatch(importFailureMessage("analyze", { status: 503 }), /idempotência/);
});

test("execution requires explicit confirmation and a clean preview", () => {
  assert.equal(canExecuteCrmImport(false, []), false);
  assert.equal(canExecuteCrmImport(true, ["invalid row"]), false);
  assert.equal(canExecuteCrmImport(true, []), true);
});

test("execution blocks rows above the backend cap and missing LINK_EXISTING target IDs", () => {
  const mapping = [{ columnIndex: 0, targetKey: "customer.displayName" }];
  const choices = [{ rowNumber: 2, entity: "customer" as const, action: "LINK_EXISTING" as const }];
  const badLink = validateImportExecution(preview, mapping, choices, "CSV", "source-file", 25);
  assert.ok(badLink.some((issue) => issue.includes("ID do registro")));
  const tooMany = { ...preview, records: Array.from({ length: 26 }, (_, index) => ({ ...preview.records[0]!, rowNumber: index + 2 })) };
  assert.ok(validateImportExecution(tooMany, mapping, tooMany.records.map((record) => ({ rowNumber: record.rowNumber, entity: "customer" as const, action: "CREATE" as const })), "CSV", "source-file", 25).some((issue) => issue.includes("25 linhas")));
});

test("a lower limit returned by schema is enforced by the client", () => {
  const large = new File([new Uint8Array(1200)], "data.csv");
  assert.match(validateCrmImportFile(large, 1024) || "", /1 KiB/);
  const oneRowLimit = { ...preview, records: [preview.records[0]!, { ...preview.records[0]!, rowNumber: 3 }] };
  const choices = oneRowLimit.records.map((record) => ({ rowNumber: record.rowNumber, entity: "customer" as const, action: "CREATE" as const }));
  assert.ok(validateImportExecution(oneRowLimit, [{ columnIndex: 0, targetKey: "customer.displayName" }], choices, "CSV", "source-file", 1).some((issue) => issue.includes("no máximo 1 linha")));
});

test("execution enforces the server execution byte limit independently of the analysis allowance", () => {
  const fileSize = 2 * 1024 * 1024;
  const choices = [{ rowNumber: 2, entity: "customer" as const, action: "CREATE" as const }];
  const blockers = validateImportExecution(preview, [{ columnIndex: 0, targetKey: "customer.displayName" }], choices, "CSV", "source-file", 25, fileSize, 1024 * 1024);
  assert.ok(blockers.some((issue) => issue.includes("tamanho máximo") && issue.includes("execução")));
});

test("future relationships are allowed only when their same-row target is not skipped", () => {
  const futureRelation: CrmImportPreview = {
    ...preview,
    records: [{ ...preview.records[0]!, status: "REVIEW_REQUIRED", relationships: [{ relation: "farm.customerId", sourceEntity: "farm", targetEntity: "customer", cardinality: "MANY_TO_ONE", resolution: "PENDING_FUTURE" }] }],
    issues: [{ row: 2, columnIndex: null, header: null, target: "farm.customerId", code: "RELATIONSHIP_PENDING_FUTURE", message: "Same-row relation", severity: "WARNING" }],
  };
  const mapping = [{ columnIndex: 0, targetKey: "customer.displayName" }, { columnIndex: 1, targetKey: "farm.name" }];
  const choices = [
    { rowNumber: 2, entity: "customer" as const, action: "CREATE" as const },
    { rowNumber: 2, entity: "farm" as const, action: "CREATE" as const },
  ];
  assert.deepEqual(validateImportExecution(futureRelation, mapping, choices, "CSV", "source-file", 25), []);
  assert.ok(validateImportExecution(futureRelation, mapping, [{ rowNumber: 2, entity: "customer", action: "SKIP" }, choices[1]!], "CSV", "source-file", 25).some((issue) => issue.includes("não pode ser ignorada")));
});

test("retry attempt retains an immutable file, choices, mapping, and stable key", () => {
  const mapping = [{ columnIndex: 0, targetKey: "customer.displayName" }];
  const choices: CrmImportChoice[] = [{ rowNumber: 2, entity: "customer", action: "CREATE" }];
  const attempt = createCrmImportAttempt({ file: new File(["Cliente"], "clientes.csv"), worksheet: "CSV", mapping, choices, sourceNamespace: "source-file" }, "crm-import-attempt-0001");
  mapping[0]!.targetKey = null;
  choices[0]!.action = "SKIP";
  assert.equal(attempt.mapping[0]?.targetKey, "customer.displayName");
  assert.equal(attempt.choices[0]?.action, "CREATE");
  assert.equal(attempt.idempotencyKey, "crm-import-attempt-0001");
});
