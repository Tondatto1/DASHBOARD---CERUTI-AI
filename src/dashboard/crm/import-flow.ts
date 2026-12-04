import type { CrmImportAction, CrmImportAnalyze, CrmImportChoice, CrmImportEntity, CrmImportExecution, CrmImportField, CrmImportMapping, CrmImportPreview } from "./imports";

export const CRM_IMPORT_EXECUTION_LIMITS = { maxRows: 25, maxFileBytes: 1024 * 1024 } as const;
export type CrmImportStep = "file" | "columns" | "review" | "confirmation";
export type CrmImportAttempt = {
  file: File; worksheet: string; mapping: CrmImportMapping[]; choices: CrmImportChoice[];
  sourceNamespace: string; idempotencyKey: string;
};
export type CrmImportDecision = Omit<CrmImportChoice, "action"> & { action: CrmImportAction | "" };

const importSteps: CrmImportStep[] = ["file", "columns", "review", "confirmation"];
const supportedEntities: CrmImportEntity[] = ["customer", "contact", "farm", "deal"];

export function importStepAfter(step: CrmImportStep): CrmImportStep {
  return importSteps[Math.min(importSteps.indexOf(step) + 1, importSteps.length - 1)]!;
}

export function importStepBefore(step: CrmImportStep): CrmImportStep {
  return importSteps[Math.max(importSteps.indexOf(step) - 1, 0)]!;
}

export function primaryImportEntities(fields: CrmImportField[]): CrmImportEntity[] {
  const found = new Set(fields.filter((field) => !isExternalIdentifierField(field)).map((field) => field.entity).filter((entity): entity is CrmImportEntity => supportedEntities.includes(entity as CrmImportEntity)));
  return supportedEntities.filter((entity) => found.has(entity));
}

export function crmImportFieldsForContext(fields: CrmImportField[], primaryEntity: CrmImportEntity): CrmImportField[] {
  return fields.filter((field) => !isExternalIdentifierField(field) && field.entity === primaryEntity);
}

export function relationshipImportFieldsForContext(fields: CrmImportField[], primaryEntity: CrmImportEntity): CrmImportField[] {
  return fields.filter((field) => !isExternalIdentifierField(field) && field.entity !== primaryEntity
    && Boolean(field.relationship && (field.relationship.sourceEntity === primaryEntity || field.relationship.targetEntity === primaryEntity)));
}

export function supportsExternalIdentifier(fields: CrmImportField[], entity: CrmImportEntity): boolean {
  return fields.some((field) => field.entity === entity && isExternalIdentifierField(field));
}

export function selectExternalIdentifierColumn(mapping: CrmImportMapping[], columnIndex: number | null, entity: CrmImportEntity): CrmImportMapping[] {
  return mapping.map((item) => {
    if (item.columnIndex === columnIndex && columnIndex !== null) {
      return { columnIndex: item.columnIndex, targetKey: null, externalIdentifier: true, externalIdentifierEntity: entity };
    }
    if (item.externalIdentifier) return { columnIndex: item.columnIndex, targetKey: null };
    return item;
  });
}

export function sampleValueForColumn(analysis: CrmImportAnalyze, columnIndex: number): string | null {
  for (const sample of analysis.samples) {
    const value = sample.values[columnIndex];
    if (value === null || value === undefined || String(value).trim() === "") continue;
    const text = String(value).trim();
    return text.length > 80 ? `${text.slice(0, 77)}...` : text;
  }
  return null;
}

export function reviewReadinessMessage(validCount: number, pendingCount: number): string | null {
  return validCount > 0 && pendingCount > 0
    ? "Os dados estão válidos, mas ainda falta escolher o que fazer com cada registro pronto."
    : null;
}

export function contextualImportMapping(analysis: CrmImportAnalyze, fields: CrmImportField[], primaryEntity: CrmImportEntity): CrmImportMapping[] {
  const commercialKeys = new Set(fields.filter((field) => field.entity === primaryEntity && !isExternalIdentifierField(field)).map((field) => field.key));
  return analysis.columns.map((column) => {
    const suggested = column.state === "SUGGESTED" ? column.candidates[0]?.key : undefined;
    return { columnIndex: column.index, targetKey: suggested && commercialKeys.has(suggested) ? suggested : null };
  });
}

function isExternalIdentifierField(field: CrmImportField): boolean {
  return /external.?id(?:entifier)?/i.test(field.classification) || /(?:^|\.)(?:externalId|externalIdentifier|sourceId)$/i.test(field.key);
}

export function localizedImportRecordStatus(status: CrmImportPreview["records"][number]["status"]): string {
  return status === "VALID" ? "Pronto" : status === "INVALID" ? "Com erro" : "Pendente";
}

export function localizedImportIssue(issue: CrmImportPreview["issues"][number] | CrmImportPreview["mappingIssues"][number]): { location: string; message: string; guidance: string } {
  const code = issue.code.toUpperCase();
  const header = "header" in issue ? issue.header : null;
  const column = header || (issue.columnIndex !== null ? `Coluna ${issue.columnIndex + 1}` : null);
  const location = "row" in issue && issue.row !== null
    ? `Linha ${issue.row}${column ? ` · ${column}` : ""}`
    : column || "Importação";
  if (code.includes("DUPLICATE")) return { location, message: "Mais de uma coluna aponta para este campo.", guidance: "Mantenha apenas uma coluna com esse destino e ignore as outras." };
  if (code.includes("REQUIRED")) return { location, message: "Este campo é obrigatório.", guidance: "Mapeie uma coluna correspondente ou corrija o arquivo." };
  if (code.includes("EXTERNAL")) return { location, message: "Este valor é um identificador externo.", guidance: "Configure-o como identificador externo ou ignore a coluna." };
  const message = issue.message.replace(/\b[A-Z][A-Z0-9_]{2,}\b/g, "").replace(/\s+/g, " ").trim();
  return { location, message: message || "Não foi possível validar este dado.", guidance: column ? "Revise o destino ou ignore a coluna." : "Corrija o valor nesta linha e gere uma nova prévia." };
}

export function applyBulkImportChoice(preview: CrmImportPreview, choices: CrmImportDecision[], entity: CrmImportEntity, action: Exclude<CrmImportAction, "LINK_EXISTING">): CrmImportDecision[] {
  const eligibleRows = new Set(eligibleImportReviewRows(preview));
  return choices.map((choice) => choice.entity === entity && eligibleRows.has(choice.rowNumber)
    ? { rowNumber: choice.rowNumber, entity, action }
    : choice);
}

export function eligibleImportReviewRows(preview: CrmImportPreview): number[] {
  if (preview.mappingIssues.some((issue) => issue.severity === "ERROR")) return [];
  return preview.records.filter((record) => record.status === "VALID"
    && !preview.issues.some((issue) => issue.row === record.rowNumber && issue.severity === "ERROR")).map((record) => record.rowNumber);
}

export function importReviewSummary(preview: CrmImportPreview, choices: CrmImportDecision[]) {
  return {
    create: choices.filter((choice) => choice.action === "CREATE").length,
    link: choices.filter((choice) => choice.action === "LINK_EXISTING").length,
    skip: choices.filter((choice) => choice.action === "SKIP").length,
    pending: choices.filter((choice) => !choice.action).length,
    invalid: preview.records.filter((record) => record.status === "INVALID").length,
    review: preview.records.filter((record) => record.status === "REVIEW_REQUIRED").length,
  };
}

export function validateCrmImportFile(file: File, maxFileBytes = CRM_IMPORT_EXECUTION_LIMITS.maxFileBytes): string | null {
  const extension = file.name.toLowerCase().split(".").pop();
  if (extension !== "csv" && extension !== "xlsx") return "Selecione um arquivo CSV ou XLSX.";
  if (file.size === 0) return "O arquivo está vazio.";
  const limit = Math.min(maxFileBytes, CRM_IMPORT_EXECUTION_LIMITS.maxFileBytes);
  const limitLabel = limit === CRM_IMPORT_EXECUTION_LIMITS.maxFileBytes ? "1 MiB" : limit < 1024 ? `${limit} bytes` : `${Math.floor(limit / 1024)} KiB`;
  if (file.size > limit) return `O arquivo excede o limite de ${limitLabel} para execução.`;
  return null;
}

export function suggestedImportMapping(analysis: CrmImportAnalyze): CrmImportMapping[] {
  return analysis.columns.map((column) => ({
    columnIndex: column.index,
    targetKey: column.state === "SUGGESTED" ? column.candidates[0]?.key ?? null : null,
  }));
}

export function isImportAnalysisComplete(analysis: CrmImportAnalyze): boolean {
  return analysis.selectedWorksheet !== null && analysis.headers.length > 0 && analysis.columns.length > 0;
}

export function isImportWorksheetSelectionPending(analysis: CrmImportAnalyze): boolean {
  return analysis.selectedWorksheet === null && analysis.worksheets.length > 0;
}

export function importEntities(mapping: CrmImportMapping[]): CrmImportEntity[] {
  const entities = new Set<CrmImportEntity>();
  for (const item of mapping) {
    const entity = item.targetKey?.split(".")[0];
    if (entity === "customer" || entity === "contact" || entity === "farm" || entity === "deal") entities.add(entity);
  }
  return [...entities];
}

export function choicesForPreview(preview: CrmImportPreview, mapping: CrmImportMapping[]): CrmImportDecision[] {
  const entities = importEntities(mapping);
  return preview.records.flatMap((record) => entities.map((entity) => ({
    rowNumber: record.rowNumber, entity, action: "" as const,
  })));
}

export function updateImportChoice(choices: CrmImportDecision[], rowNumber: number, entity: CrmImportEntity, action: CrmImportAction | "", targetRecordId = "") {
  return choices.map((choice) => choice.rowNumber === rowNumber && choice.entity === entity
    ? { rowNumber, entity, action, ...(action === "LINK_EXISTING" && targetRecordId.trim() ? { targetRecordId: targetRecordId.trim() } : {}) }
    : choice);
}

export function validateImportExecution(preview: CrmImportPreview, mapping: CrmImportMapping[], choices: CrmImportDecision[], worksheet: string, sourceNamespace: string, maxRows: number = CRM_IMPORT_EXECUTION_LIMITS.maxRows) {
  const issues: string[] = [];
  if (!worksheet.trim()) issues.push("Selecione a aba da planilha.");
  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/.test(sourceNamespace)) issues.push("Informe uma origem usando letras, números, ponto, hífen, sublinhado ou dois-pontos.");
  if (preview.records.length === 0) issues.push("A prévia não contém linhas para executar.");
  const rowLimit = Math.min(maxRows, CRM_IMPORT_EXECUTION_LIMITS.maxRows);
  if (preview.records.length > rowLimit) issues.push(`A execução aceita no máximo ${rowLimit} ${rowLimit === 1 ? "linha" : "linhas"} de dados.`);
  if (preview.records.length && importEntities(mapping).length === 0) issues.push("Mapeie ao menos um campo de cliente, contato, fazenda ou negócio além do ID externo.");
  if (mapping.length > 512) issues.push("O mapeamento excede o limite de 512 associações.");
  if (preview.mappingIssues.length) issues.push("Corrija os problemas de mapeamento antes de executar.");
  if (preview.records.some((record) => record.status === "INVALID")) issues.push("A prévia contém linhas inválidas. Corrija-as ou remova essas linhas do arquivo.");
  if (preview.records.some((record) => {
    if (record.status !== "REVIEW_REQUIRED") return false;
    const rowIssues = preview.issues.filter((issue) => issue.row === record.rowNumber);
    return rowIssues.length === 0 || rowIssues.some((issue) => issue.code !== "RELATIONSHIP_PENDING_FUTURE" || issue.severity !== "WARNING");
  })) issues.push("Resolva as ambiguidades sinalizadas antes de executar.");
  if (choices.length !== preview.records.length * importEntities(mapping).length || choices.some((choice) => !choice.action)) issues.push("Escolha uma ação para cada entidade importada em cada linha.");
  if (choices.some((choice) => choice.action === "LINK_EXISTING" && !choice.targetRecordId?.trim()
    && !mapping.some((item) => item.externalIdentifier && item.externalIdentifierEntity === choice.entity))) issues.push("Informe o ID do registro da mesma organização para cada vínculo existente sem ID externo forte.");
  if (choices.some((choice) => choice.targetRecordId && (choice.action !== "LINK_EXISTING" || choice.targetRecordId.length > 64))) issues.push("O ID de destino pode ter até 64 caracteres e só é aceito para LINK_EXISTING.");
  for (const record of preview.records) {
    for (const relationship of record.relationships.filter((item) => item.resolution === "PENDING_FUTURE")) {
      if (choices.some((choice) => choice.rowNumber === record.rowNumber && choice.entity === relationship.targetEntity && choice.action === "SKIP")) issues.push(`A linha ${record.rowNumber} depende da entidade ${relationship.targetEntity}, que não pode ser ignorada.`);
    }
  }
  return issues;
}

export function canExecuteCrmImport(confirmed: boolean, validationIssues: string[]) {
  return confirmed && validationIssues.length === 0;
}

export function createCrmImportAttempt(input: Omit<CrmImportAttempt, "idempotencyKey">, idempotencyKey: string): CrmImportAttempt {
  return Object.freeze({
    ...input,
    mapping: Object.freeze(input.mapping.map((item) => Object.freeze({ ...item }))) as unknown as CrmImportMapping[],
    choices: Object.freeze(input.choices.map((item) => Object.freeze({ ...item }))) as unknown as CrmImportChoice[],
    idempotencyKey,
  });
}

export type CrmImportRequestStage = "analyze" | "preview" | "execute";

export function isUncertainCrmImportExecution(error: unknown): boolean {
  const value = error as { status?: number; name?: string };
  return Boolean(value.status && value.status >= 500) || value.status === 408 || value.name === "TypeError";
}

export function importFailureMessage(stage: CrmImportRequestStage, error: unknown): string {
  const value = error as { status?: number; code?: string; retryAfter?: string | null; name?: string; requestId?: unknown };
  const uncertainExecution = stage === "execute" && isUncertainCrmImportExecution(value);
  let message: string;
  if (uncertainExecution) {
    message = "O servidor não confirmou o resultado. Repita a mesma tentativa com a mesma chave de idempotência.";
  } else if (value.status === 401) {
    message = "Sua sessão expirou. Entre novamente e tente de novo.";
  } else if (value.status === 403) {
    message = "Seu perfil ou plano não permite esta ação.";
  } else if (value.status === 409 && value.code === "CRM_IMPORT_IDEMPOTENCY_CONFLICT") {
    message = "Esta chave já foi usada com outro conteúdo. Preserve a tentativa original ou inicie outra após conferir os dados.";
  } else if (value.status === 409) {
    message = "A organização ou os dados mudaram. Confira a seleção e tente novamente.";
  } else if (value.status === 413) {
    message = "O arquivo excede o limite de execução de 1 MiB.";
  } else if (value.status === 422 && stage === "execute") {
    message = typeof (error as { message?: unknown })?.message === "string"
      ? (error as { message: string }).message
      : "O servidor não aceitou os dados ou as decisões desta importação.";
  } else if (value.status === 422 && stage === "preview") {
    message = "Não foi possível gerar a prévia. Confira o arquivo e o mapeamento e tente novamente.";
  } else if (value.status === 422) {
    message = "Não foi possível analisar o arquivo. Confira o formato e tente novamente.";
  } else if (value.status === 429) {
    message = `Muitas solicitações. Tente novamente${value.retryAfter ? ` após ${value.retryAfter}` : ""}.`;
  } else if (stage === "analyze") {
    message = "Não foi possível analisar o arquivo agora. Tente novamente.";
  } else if (stage === "preview") {
    message = "Não foi possível gerar a prévia agora. Tente novamente.";
  } else {
    message = "Não foi possível concluir a importação. Nenhum sucesso será exibido sem confirmação do servidor.";
  }
  const requestId = typeof value.requestId === "string" && /^[A-Za-z0-9._:-]{1,128}$/.test(value.requestId)
    ? value.requestId
    : null;
  return requestId ? `${message} requestId: ${requestId}` : message;
}

export function importResultSummary(result: CrmImportExecution) {
  return `Criados: ${result.counts.created} · Vinculados: ${result.counts.reused} · Ignorados: ${result.counts.skipped}${result.replayed ? " · resultado recuperado por repetição" : ""}`;
}
