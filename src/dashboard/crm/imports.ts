import { request } from "../../auth/api";

export type CrmImportEntity = "customer" | "contact" | "farm" | "deal";
export type CrmImportAction = "CREATE" | "LINK_EXISTING" | "SKIP";
export type CrmImportField = {
  key: string; entity: string; label: string; type: string; normalization: string;
  aliases: string[]; classification: string; requiredFor: string[]; validatorId: string;
  dependencies: string[]; permission: string; enumValues?: string[];
  authorizationConstraint?: string;
  relationship?: { sourceEntity: string; targetEntity: string; cardinality: string; constraint?: string };
};
export type CrmImportLimits = {
  maxFileBytes: number; maxRows: number; maxColumns: number; maxCellCharacters: number;
  maxTotalCells: number; maxExpandedBytes: number; maxWorksheets: number;
  maxSharedStringBytes: number; maxSharedStrings: number; maxReferenceRecordsPerEntity: number; timeoutMs: number;
};
export type CrmImportSchema = {
  version: string; fields: CrmImportField[];
  ambiguityRules: Array<{ code: string; trigger: string; headers: string[]; candidates: string[]; description: string; state: string }>;
  limits: CrmImportLimits;
  executionLimits: { maxRows: number; maxFileBytes: number; timeoutMs: number };
  behavior: { executionAuthorization: "REQUIRES_REAUTHORIZATION" };
};
export type CrmImportMapping = { columnIndex: number; targetKey: string | null; externalIdentifier?: boolean; externalIdentifierEntity?: CrmImportEntity };
export type CrmImportAnalyze = {
  format: "CSV" | "XLSX"; worksheets: string[]; selectedWorksheet: string | null; headers: string[];
  columns: Array<{ index: number; header: string; inferredType: string; state: "SUGGESTED" | "REVIEW_REQUIRED" | "UNMAPPED"; candidates: Array<{ key: string; score: number; headerSignal: number; valueSignal: number; contextSignal: number; evidence: string[] }> }>;
  samples: Array<{ rowNumber: number; values: Array<string | number | boolean | null> }>;
  sampleLimits: { rows: number; columns: number; textCharacters: number }; delimiter: string | null;
  schemaVersion: string; limits: CrmImportLimits;
};
export type CrmImportPreview = {
  format: "CSV" | "XLSX"; worksheet: string; schemaVersion: string;
  counts: { valid: number; invalid: number; reviewRequired: number };
  records: Array<{ rowNumber: number; status: "VALID" | "INVALID" | "REVIEW_REQUIRED"; unresolvedReferences: Array<{ target: string; targetEntity: string; resolution: string }>; relationships: Array<{ relation: string; sourceEntity: string; targetEntity: string; cardinality: string; resolution: string }> }>;
  issues: Array<{ row: number | null; columnIndex: number | null; header: string | null; target: string | null; code: string; message: string; severity: "ERROR" | "WARNING" }>;
  mappingIssues: Array<{ columnIndex: number | null; targetKey: string | null; code: string; message: string; severity: "ERROR" | "WARNING" }>;
  authorization: { executionStatus: "REQUIRES_REAUTHORIZATION" }; limits: CrmImportLimits;
};
export type CrmImportChoice = { rowNumber: number; entity: CrmImportEntity; action: CrmImportAction; targetRecordId?: string };
export type CrmImportExecution = {
  counts: { created: number; reused: number; skipped: number };
  outcomes: Array<{ rowNumber: number; entity: CrmImportEntity; status: "CREATED" | "REUSED" | "SKIPPED"; recordId?: string }>;
  replayed: boolean;
};
type ImportClientOptions = { accessToken: string; organizationId: string };

export function createCrmImportClient({ accessToken, organizationId }: ImportClientOptions) {
  const selectedOrganization = organizationId.trim();
  if (!selectedOrganization) throw new Error("Organização não selecionada.");
  const headers = () => new Headers({ "x-organization-id": selectedOrganization });
  const upload = async <T>(path: string, file: File, worksheet?: string, extra?: Record<string, string>, idempotencyKey?: string) => {
    const form = new FormData();
    form.append("file", file, file.name);
    if (worksheet) form.append("worksheet", worksheet);
    for (const [key, value] of Object.entries(extra ?? {})) form.append(key, value);
    const requestHeaders = headers();
    if (idempotencyKey) requestHeaders.set("idempotency-key", idempotencyKey);
    return request<T>(path, { method: "POST", headers: requestHeaders, body: form }, accessToken);
  };
  return {
    getSchema: () => request<CrmImportSchema>("/dashboard/crm/imports/schema", { headers: headers() }, accessToken),
    analyze: (file: File, worksheet?: string) => upload<CrmImportAnalyze>("/dashboard/crm/imports/analyze", file, worksheet),
    preview: (file: File, mapping: CrmImportMapping[], worksheet?: string) => upload<CrmImportPreview>(
      "/dashboard/crm/imports/preview", file, worksheet, { mapping: JSON.stringify(mapping) },
    ),
    execute: (input: { file: File; worksheet: string; mapping: CrmImportMapping[]; choices: CrmImportChoice[]; sourceNamespace: string; idempotencyKey: string }) =>
      upload<CrmImportExecution>("/dashboard/crm/imports/execute", input.file, input.worksheet, {
        mapping: JSON.stringify(input.mapping), choices: JSON.stringify(input.choices),
        sourceNamespace: input.sourceNamespace, confirmed: "true",
      }, input.idempotencyKey),
  };
}
