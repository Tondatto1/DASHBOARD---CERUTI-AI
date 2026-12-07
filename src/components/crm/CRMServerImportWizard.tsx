import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, ArrowLeft, ArrowRight, Check, CheckCircle2, FileSpreadsheet, LoaderCircle, RotateCcw, Search, Upload, X } from "lucide-react";
import type { createCrmImportClient } from "../../dashboard/crm/imports";
import type { CrmImportAction, CrmImportAnalyze, CrmImportChoice, CrmImportEntity, CrmImportExecution, CrmImportField, CrmImportMapping, CrmImportPreview } from "../../dashboard/crm/imports";
import { applyBulkImportChoice, canExecuteCrmImport, choicesForPreview, createCrmImportAttempt, crmImportFieldsForContext, eligibleImportReviewRows, filterImportAnalysisColumns, filterImportPreviewRecords, importEntities, importFailureMessage, importIssuesForRow, importResultSummary, importReviewSummary, importStepAfter, importStepBefore, isImportAnalysisComplete, isImportWorksheetSelectionPending, isUncertainCrmImportExecution, localizedImportRecordStatus, pageImportPreviewRecords, primaryImportEntities, relationshipImportFieldsForContext, contextualImportMapping, reviewReadinessMessage, sampleValueForColumn, selectExternalIdentifierColumn, supportsExternalIdentifier, updateImportChoice, validateCrmImportFile, validateImportExecution, CRM_IMPORT_SOURCE_PRESETS, type CrmImportReviewFilter, type CrmImportAttempt, type CrmImportDecision, type CrmImportStep } from "../../dashboard/crm/import-flow";

type ImportClient = ReturnType<typeof createCrmImportClient>;
type Props = { client: ImportClient; organizationName?: string; onClose: () => void; onSuccess: (result: CrmImportExecution) => void };

const fieldClass = "min-h-10 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-[#00a83e] focus:ring-2 focus:ring-[#00a83e]/20 disabled:bg-slate-50";
const entities: CrmImportEntity[] = ["customer", "contact", "farm", "deal"];
const entityName: Record<CrmImportEntity, string> = { customer: "Cliente", contact: "Contato", farm: "Fazenda", deal: "Negócio" };
const stepName: Record<CrmImportStep, string> = { source: "Origem", mapping: "Mapeamento", review: "Revisão", confirmation: "Confirmação", result: "Resultado" };
const stepOrder: CrmImportStep[] = ["source", "mapping", "review", "confirmation", "result"];
const reviewFilters: Array<{ id: CrmImportReviewFilter; label: string }> = [
  { id: "all", label: "Todos" }, { id: "ready", label: "Prontos" }, { id: "error", label: "Com erro" },
  { id: "duplicates", label: "Duplicidades" }, { id: "warnings", label: "Avisos" }, { id: "ignored", label: "Ignorados" },
];
const entityOf = (key: string) => entities.find((entity) => key.startsWith(`${entity}.`));

export function CRMServerImportWizard({ client, organizationName, onClose, onSuccess }: Props) {
  const [schema, setSchema] = useState<Awaited<ReturnType<ImportClient["getSchema"]>> | null>(null);
  const [schemaError, setSchemaError] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [analysis, setAnalysis] = useState<CrmImportAnalyze | null>(null);
  const [availableWorksheets, setAvailableWorksheets] = useState<string[]>([]);
  const [worksheet, setWorksheet] = useState("");
  const [primaryEntity, setPrimaryEntity] = useState<CrmImportEntity>("customer");
  const [step, setStep] = useState<CrmImportStep>("source");
  const [mapping, setMapping] = useState<CrmImportMapping[]>([]);
  const [ignoredColumns, setIgnoredColumns] = useState<Set<number>>(() => new Set());
  const [preview, setPreview] = useState<CrmImportPreview | null>(null);
  const [decisions, setDecisions] = useState<CrmImportDecision[]>([]);
  const [sourceNamespace, setSourceNamespace] = useState("dashboard-file");
  const [sourcePreset, setSourcePreset] = useState<(typeof CRM_IMPORT_SOURCE_PRESETS)[number]["id"]>("generic");
  const [reviewFilter, setReviewFilter] = useState<CrmImportReviewFilter>("all");
  const [reviewQuery, setReviewQuery] = useState("");
  const [selectedRow, setSelectedRow] = useState<number | null>(null);
  const [reviewPage, setReviewPage] = useState(0);
  const [selectedRows, setSelectedRows] = useState<Set<number>>(() => new Set());
  const [mappingQuery, setMappingQuery] = useState("");
  const [pendingMappingsOnly, setPendingMappingsOnly] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [pendingAttempt, setPendingAttempt] = useState<CrmImportAttempt | null>(null);
  const [result, setResult] = useState<CrmImportExecution | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fileError, setFileError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  const analysisRequest = useRef(0);
  const previewRequest = useRef(0);
  const executeLock = useRef(false);
  const selectedRowRef = useRef(selectedRow);
  const pendingRowFocusRef = useRef<number | null>(null);
  const rowCloseRef = useRef<HTMLButtonElement>(null);
  selectedRowRef.current = selectedRow;
  const handleClose = () => {
    if (pendingAttempt && !window.confirm("A solicitação pode já ter sido gravada. Fechar agora descarta a tentativa e sua chave; uma nova importação pode criar duplicatas. Deseja fechar?")) return;
    onClose();
  };
  closeRef.current = handleClose;

  const availableEntities = useMemo(() => schema ? primaryImportEntities(schema.fields) : [], [schema]);
  const contextualFields = useMemo(() => schema ? crmImportFieldsForContext(schema.fields, primaryEntity) : [], [schema, primaryEntity]);
  const relationshipFields = useMemo(() => schema ? relationshipImportFieldsForContext(schema.fields, primaryEntity) : [], [schema, primaryEntity]);
  const mappingFields = useMemo(() => [...contextualFields, ...relationshipFields], [contextualFields, relationshipFields]);
  const mappedEntities = useMemo(() => importEntities(mapping), [mapping]);
  const analysisRows = schema?.limits.maxRows ?? null;
  const analysisBytes = schema?.limits.maxFileBytes ?? null;
  const executionRows = schema?.executionLimits.maxRows ?? null;
  const executionBytes = schema?.executionLimits.maxFileBytes ?? null;
  const formatBytes = (bytes: number | null) => bytes === null ? "Consultando limite" : bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toLocaleString("pt-BR")} MiB` : bytes >= 1024 ? `${(bytes / 1024).toLocaleString("pt-BR")} KiB` : `${bytes} bytes`;
  const reviewSummary = preview ? importReviewSummary(preview, decisions) : null;
  const executionBlockers = preview ? validateImportExecution(preview, mapping, decisions, worksheet, sourceNamespace, executionRows ?? 0, file?.size, executionBytes ?? undefined) : [];
  const filteredRecords = preview ? filterImportPreviewRecords(preview, { filter: reviewFilter, query: reviewQuery, decisions, samples: analysis?.samples }) : [];
  const pageData = pageImportPreviewRecords(filteredRecords, reviewPage, 50);
  const visibleRecords = pageData.records;
  const currentRow = preview?.records.find((record) => record.rowNumber === selectedRow) ?? null;
  const currentSample = analysis?.samples.find((sample) => sample.rowNumber === selectedRow) ?? null;

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusable = () => Array.from(dialogRef.current?.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])") ?? []);
    focusable()[0]?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        const rowNumber = selectedRowRef.current;
        if (rowNumber !== null) {
          pendingRowFocusRef.current = rowNumber;
          setSelectedRow(null);
        } else closeRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) { event.preventDefault(); return; }
      if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items.at(-1)?.focus(); }
      else if (!event.shiftKey && document.activeElement === items.at(-1)) { event.preventDefault(); items[0]?.focus(); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("keydown", onKeyDown); if (opener?.isConnected) opener.focus(); };
  }, []);

  useEffect(() => {
    if (selectedRow !== null) {
      rowCloseRef.current?.focus();
      return;
    }
    const rowNumber = pendingRowFocusRef.current;
    if (rowNumber !== null) {
      pendingRowFocusRef.current = null;
      document.getElementById(`row-details-${rowNumber}`)?.focus();
    }
  }, [selectedRow]);

  const closeRowDetails = () => {
    const rowNumber = selectedRow;
    pendingRowFocusRef.current = rowNumber;
    setSelectedRow(null);
  };

  const invalidatePreview = () => {
    previewRequest.current += 1;
    setBusy(false);
    setPreview(null);
    setDecisions([]);
    setPendingAttempt(null);
    setConfirmed(false);
    setSelectedRows(new Set());
  };

  useEffect(() => {
    let active = true;
    void client.getSchema().then((next) => {
      if (!active) return;
      setSchema(next);
      const foundEntities = primaryImportEntities(next.fields);
      setPrimaryEntity((current) => foundEntities.includes(current) ? current : foundEntities[0] ?? "customer");
    }).catch((cause: unknown) => {
      const status = (cause as { status?: number }).status;
      if (active) setSchemaError(status === 401 ? "Sua sessão expirou. Entre novamente." : status === 403 ? "Seu perfil ou plano não permite importar dados neste CRM." : "Não foi possível carregar as opções de importação. Tente novamente.");
    });
    return () => { active = false; };
  }, [client]);

  const analyzeFile = async (selected: File, selectedWorksheet?: string) => {
    const validation = validateCrmImportFile(selected, analysisBytes ?? undefined);
    setFileError(validation || "");
    if (validation) return false;
    const requestId = ++analysisRequest.current;
    previewRequest.current += 1;
    setFile(selected); setWorksheet(selectedWorksheet || ""); setAnalysis(null); setIgnoredColumns(new Set());
    if (!selectedWorksheet) setAvailableWorksheets([]);
    setBusy(true); setError(""); setPreview(null); setDecisions([]); setMapping([]); setSelectedRow(null); setSelectedRows(new Set()); setReviewPage(0); setReviewFilter("all"); setReviewQuery(""); setPendingAttempt(null); setResult(null); setConfirmed(false); setStep("source");
    try {
      const response = await client.analyze(selected, selectedWorksheet);
      if (requestId !== analysisRequest.current) return false;
      const next = response.selectedWorksheet === null && selectedWorksheet
        ? { ...response, selectedWorksheet }
        : response;
      setAvailableWorksheets(next.worksheets);
      if (!isImportAnalysisComplete(next)) {
        setAnalysis(null);
        if (isImportWorksheetSelectionPending(next)) {
          setWorksheet("");
          setError("");
          return false;
        }
        setError("Não foi possível reconhecer colunas neste arquivo. Confira os dados e tente analisar novamente.");
        return false;
      }
      setAnalysis(next); setWorksheet(next.selectedWorksheet);
      // Column indexes are file-local. Never carry user decisions by index into a new file or worksheet.
      setMapping(contextualImportMapping(next, schema?.fields ?? [], primaryEntity));
      return true;
    } catch (cause) {
      if (requestId !== analysisRequest.current) return false;
      setError(importFailureMessage("analyze", cause));
      return false;
    } finally { if (requestId === analysisRequest.current) setBusy(false); }
  };

  const chooseWorksheet = (name: string) => {
    if (!file || !name) { analysisRequest.current += 1; setBusy(false); setWorksheet(""); setAnalysis(null); setMapping([]); setIgnoredColumns(new Set()); setPreview(null); setDecisions([]); setPendingAttempt(null); setConfirmed(false); setStep("source"); return; }
    setWorksheet(name); void analyzeFile(file, name);
  };

  const updateMapping = (columnIndex: number, targetKey: string | null, ignoreExplicitly = false) => {
    invalidatePreview();
    setMapping((current) => current.map((item) => item.columnIndex === columnIndex ? { columnIndex, targetKey } : item));
    setIgnoredColumns((current) => { const next = new Set(current); if (ignoreExplicitly) next.add(columnIndex); else next.delete(columnIndex); return next; });
  };

  const applyTrustedSuggestions = () => {
    const suggestions = contextualImportMapping(analysis!, schema?.fields ?? [], primaryEntity);
    invalidatePreview();
    setMapping(suggestions);
    setIgnoredColumns((current) => { const next = new Set(current); for (const item of suggestions) if (item.targetKey) next.delete(item.columnIndex); return next; });
  };

  const selectPrimaryEntity = (entity: CrmImportEntity) => {
    invalidatePreview();
    setPrimaryEntity(entity);
    if (analysis) {
      const suggestions = contextualImportMapping(analysis, schema?.fields ?? [], entity);
      setMapping(suggestions);
    }
  };

  const requestPreview = async () => {
    if (!file || !worksheet || !mapping.some((item) => item.targetKey || item.externalIdentifier)) return false;
    const requestId = ++previewRequest.current;
    setBusy(true); setError(""); setPreview(null); setDecisions([]); setConfirmed(false); setPendingAttempt(null);
    try {
      const next = await client.preview(file, mapping, worksheet);
      if (requestId !== previewRequest.current) return false;
      setPreview(next); setDecisions(choicesForPreview(next, mapping)); setReviewPage(0); setSelectedRows(new Set()); setStep("review");
      return true;
    } catch (cause) { if (requestId === previewRequest.current) setError(importFailureMessage("preview", cause)); return false; }
    finally { if (requestId === previewRequest.current) setBusy(false); }
  };

  const execute = async (attempt?: CrmImportAttempt) => {
    if (executeLock.current || busy) return;
    if (!attempt && !canExecuteCrmImport(confirmed, executionBlockers)) { setError("Revise as pendências e confirme a importação antes de gravar os dados."); return; }
    let current = attempt;
    if (!current) {
      if (!file || !worksheet || !preview) return;
      const readyChoices: CrmImportChoice[] = decisions.map((choice) => ({ rowNumber: choice.rowNumber, entity: choice.entity, action: choice.action as CrmImportAction }));
      const blockers = validateImportExecution(preview, mapping, decisions, worksheet, sourceNamespace, executionRows ?? 0, file.size, executionBytes ?? undefined);
      if (blockers.length) { setError(blockers.join(" ")); setStep("review"); return; }
      current = createCrmImportAttempt({ file, worksheet, mapping, choices: readyChoices, sourceNamespace }, `crm-import-${crypto.randomUUID()}`);
      setPendingAttempt(current);
    }
    executeLock.current = true;
    setBusy(true); setError("");
    try {
      const completed = await client.execute(current);
      setResult(completed); setPendingAttempt(null); setStep("result"); onSuccess(completed);
    } catch (cause) {
      if (!isUncertainCrmImportExecution(cause)) setPendingAttempt(null);
      setError(importFailureMessage("execute", cause));
    } finally { executeLock.current = false; setBusy(false); }
  };

  const resetImport = () => {
    if (pendingAttempt && !window.confirm("A solicitação pode já ter sido gravada. Descartar a tentativa e criar outra pode duplicar registros. Deseja continuar?")) return;
    analysisRequest.current += 1; previewRequest.current += 1;
    setPendingAttempt(null); setResult(null); setFile(null); setAnalysis(null); setAvailableWorksheets([]); setWorksheet(""); setMapping([]); setIgnoredColumns(new Set()); setPreview(null); setDecisions([]); setConfirmed(false); setError(""); setFileError(""); setSelectedRow(null); setSelectedRows(new Set()); setReviewPage(0); setReviewFilter("all"); setReviewQuery(""); setMappingQuery(""); setSourcePreset("generic"); setSourceNamespace("dashboard-file"); setStep("source");
    if (fileInput.current) fileInput.current.value = "";
  };

  const applyBulkChoice = (entity: CrmImportEntity, action: Exclude<CrmImportAction, "LINK_EXISTING">) => {
    if (!preview) return;
    setDecisions((current) => applyBulkImportChoice(preview, current, entity, action, selectedRows.size ? [...selectedRows] : undefined));
    setSelectedRows(new Set());
    setConfirmed(false);
  };

  const continueStep = async () => {
    if (step === "source") {
      if (analysis && worksheet) setStep(importStepAfter(step));
      return;
    }
    if (step === "mapping") { await requestPreview(); return; }
    if (step === "review" && executionBlockers.length === 0) { setError(""); setStep(importStepAfter(step)); }
  };

  const canContinue = step === "source"
    ? Boolean(analysis && isImportAnalysisComplete(analysis) && worksheet && !busy)
    : step === "mapping"
      ? Boolean(file && analysis && worksheet && mapping.some((item) => item.targetKey || item.externalIdentifier) && !busy)
      : step === "review"
        ? Boolean(preview && executionBlockers.length === 0 && !busy && !pendingAttempt)
        : false;
  const currentStepIndex = stepOrder.indexOf(step);

  return <div className="fixed inset-0 z-[var(--layer-modal)] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-2 backdrop-blur-sm sm:p-4" role="presentation">
    <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="crm-import-title" tabIndex={-1} className="relative flex max-h-[96dvh] w-full max-w-[1440px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl max-sm:h-[100dvh] max-sm:max-h-[100dvh] max-sm:rounded-none">
      <header className="shrink-0 border-b border-slate-100 px-4 py-3 sm:px-6 sm:py-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#00a83e]"><FileSpreadsheet size={20} /></span><div className="min-w-0"><h2 id="crm-import-title" className="truncate text-lg font-black text-slate-900">Importar dados para o CRM</h2><p className="text-xs text-slate-500">Etapa {currentStepIndex + 1} de 5 · {stepName[step]}</p></div></div>
          <button type="button" onClick={handleClose} aria-label="Fechar importação" className="shrink-0 rounded-lg p-2 text-slate-500 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600"><X size={18} /></button>
        </div>
        <ol aria-label="Etapas da importação" className="mt-4 grid grid-cols-5 gap-2">
          {stepOrder.map((name, index) => <li key={name} className="min-w-0"><div aria-current={step === name ? "step" : undefined} className={`flex items-center gap-2 border-t-2 pt-2 text-xs font-semibold ${step === name ? "border-[#00a83e] text-emerald-800" : index < currentStepIndex ? "border-emerald-200 text-slate-700" : "border-slate-200 text-slate-400"}`}><span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] ${index < currentStepIndex ? "bg-emerald-100 text-emerald-800" : step === name ? "bg-[#00a83e] text-white" : "bg-slate-100"}`}>{index < currentStepIndex ? <Check size={12} /> : index + 1}</span><span className="sr-only sm:not-sr-only sm:truncate">{stepName[name]}</span></div></li>)}
        </ol>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
        {schemaError && <div role="alert" className="mb-4 flex gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><AlertCircle size={17} className="mt-0.5 shrink-0" />{schemaError}</div>}
        {error && <div role="alert" className="mb-4 flex gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><AlertCircle size={17} className="mt-0.5 shrink-0" /><span>{error}</span></div>}
        {fileError && <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{fileError}</div>}
        {busy && <div role="status" className="mb-4 flex items-center gap-2 text-sm font-medium text-emerald-800"><LoaderCircle className="animate-spin" size={16} />{step === "source" ? "Analisando o arquivo…" : step === "mapping" ? "Preparando a prévia…" : "Enviando a importação…"}</div>}

        {step === "source" && <section aria-labelledby="crm-import-file-step" className="space-y-5">
          <div><h3 id="crm-import-file-step" className="text-lg font-bold text-slate-900">De onde vêm seus dados?</h3><p className="mt-1 text-sm text-slate-600">Escolha a origem do arquivo para identificar o modelo. A importação usa arquivos exportados, sem conexão direta com outros CRMs.</p></div>
          <fieldset><legend className="mb-2 text-sm font-semibold text-slate-800">Sistema de origem</legend><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{CRM_IMPORT_SOURCE_PRESETS.map((preset) => <label key={preset.id} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${sourcePreset === preset.id ? "border-emerald-600 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-600" : "border-slate-200 bg-white text-slate-700 hover:border-emerald-300"}`}><input type="radio" name="crm-import-source" className="accent-emerald-600" checked={sourcePreset === preset.id} onChange={() => { invalidatePreview(); setSourcePreset(preset.id); setSourceNamespace(preset.namespace); }} /><span>{preset.label}</span></label>)}</div></fieldset>
          <div className="flex flex-wrap items-end justify-between gap-2"><div><h4 className="text-sm font-semibold text-slate-800">Arquivo de origem</h4><p className="mt-1 text-sm text-slate-600">Selecione uma planilha CSV ou XLSX para analisar as colunas antes de importar.</p></div></div>
          {!file && <label onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const dropped = event.dataTransfer.files[0]; if (dropped) void analyzeFile(dropped); }} className="flex min-h-48 cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-emerald-200 bg-emerald-50/40 p-6 text-center hover:border-emerald-400 focus-within:ring-2 focus-within:ring-emerald-500">
            <Upload size={26} className="text-emerald-700" /><span className="font-bold text-slate-800">Escolher arquivo CSV ou XLSX</span><span className="text-xs text-slate-500">O arquivo será enviado para análise e prévia no servidor.</span>
            <input ref={fileInput} type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" disabled={!schema || busy} onChange={(event) => { const selected = event.target.files?.[0]; if (selected) void analyzeFile(selected); }} />
          </label>}
          {file && <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-bold text-slate-900">{file.name}</p><p className="mt-1 text-sm text-slate-600">{(file.size / 1024).toFixed(1)} KB{analysis ? ` · ${analysis.format}` : " · análise pendente"}</p>{analysis && <p className="mt-1 text-sm font-medium text-emerald-800">{analysis.headers.length} colunas reconhecidas</p>}</div><div className="flex flex-wrap gap-2">{!analysis && <button type="button" onClick={() => void analyzeFile(file, worksheet || undefined)} disabled={busy} className="inline-flex min-h-9 items-center gap-1 rounded-lg px-3 text-xs font-bold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"><RotateCcw size={14} />Tentar novamente</button>}<button type="button" onClick={resetImport} className="min-h-9 rounded-lg px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100">Trocar arquivo</button></div></div>
            {(availableWorksheets.length > 1 || (availableWorksheets.length === 1 && !worksheet)) && <label className="mt-4 block space-y-1.5 text-sm font-semibold text-slate-700">Aba da planilha<select className={fieldClass} value={worksheet} disabled={busy || Boolean(pendingAttempt)} onChange={(event) => chooseWorksheet(event.target.value)}><option value="">Selecione uma aba</option>{availableWorksheets.map((name) => <option key={name} value={name}>{name}</option>)}</select><span className="block text-xs font-normal text-slate-500">Escolha a aba com os dados que deseja importar. Abas de instruções, como LEIA-ME, não são selecionadas automaticamente.</span></label>}
            {analysis && availableWorksheets.length === 1 && <p className="mt-3 text-sm text-slate-600">Aba selecionada: <span className="font-semibold">{worksheet || availableWorksheets[0]}</span></p>}
          </div>}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><div className="rounded-xl bg-slate-50 p-3"><p className="text-xs font-semibold text-slate-500">Limite para análise</p><p className="mt-1 text-sm font-bold text-slate-800">{analysisRows === null ? "Consultando limite" : `Até ${analysisRows} linhas`}</p><p className="mt-1 text-xs text-slate-500">Arquivo até {formatBytes(analysisBytes)}</p></div><div className="rounded-xl bg-slate-50 p-3"><p className="text-xs font-semibold text-slate-500">Limite para execução</p><p className="mt-1 text-sm font-bold text-slate-800">{executionRows === null ? "Consultando limite" : `Até ${executionRows} linhas`}</p><p className="mt-1 text-xs text-slate-500">Arquivo até {formatBytes(executionBytes)}</p></div><div className="rounded-xl bg-slate-50 p-3"><p className="text-xs font-semibold text-slate-500">Linhas no arquivo</p><p className="mt-1 text-sm font-bold text-slate-800">{preview ? `${preview.records.length} na prévia` : "Contadas na prévia"}</p></div><div className="rounded-xl bg-slate-50 p-3"><p className="text-xs font-semibold text-slate-500">Comportamento</p><p className="mt-1 text-sm font-bold text-slate-800">Analisar não importa</p><p className="mt-1 text-xs text-slate-500">A execução tem limites próprios.</p></div></div>
        </section>}

        {step === "mapping" && analysis && file && <section aria-labelledby="crm-import-columns-step" className="space-y-5">
          <div><h3 id="crm-import-columns-step" className="text-lg font-bold text-slate-900">Escolha o tipo e confira as colunas</h3><p className="mt-1 text-sm text-slate-600">As sugestões são filtradas pelo tipo escolhido. Você pode ajustar ou ignorar qualquer coluna.</p></div>
          <div className="flex flex-wrap items-end justify-between gap-3"><label className="block min-w-64 flex-1 space-y-1.5 text-sm font-semibold text-slate-700">Buscar coluna ou campo de destino<input className={fieldClass} value={mappingQuery} onChange={(event) => setMappingQuery(event.target.value)} placeholder="Nome, telefone, etapa ou campo" /></label><div className="flex flex-wrap items-center gap-2"><button type="button" aria-pressed={pendingMappingsOnly} onClick={() => setPendingMappingsOnly((value) => !value)} className={`min-h-10 rounded-lg border px-3 text-sm font-semibold ${pendingMappingsOnly ? "border-emerald-600 bg-emerald-50 text-emerald-900" : "border-slate-200 text-slate-700"}`}>{pendingMappingsOnly ? "Mostrando pendentes" : "Ver pendentes"}</button><button type="button" onClick={applyTrustedSuggestions} disabled={Boolean(pendingAttempt)} className="min-h-10 rounded-lg border border-emerald-200 px-3 text-sm font-semibold text-emerald-800 hover:bg-emerald-50">Aplicar sugestões confiáveis</button><p className="text-sm text-slate-600">{mapping.filter((item) => item.targetKey || item.externalIdentifier).length + ignoredColumns.size} de {analysis.columns.length} revisadas · {mapping.filter((item) => item.targetKey || item.externalIdentifier).length} mapeadas · {ignoredColumns.size} ignoradas</p></div></div>
          <label className="block max-w-xl space-y-1.5 text-sm font-semibold text-slate-700">O que você está importando?<select className={fieldClass} value={primaryEntity} disabled={Boolean(pendingAttempt)} onChange={(event) => selectPrimaryEntity(event.target.value as CrmImportEntity)}>{availableEntities.map((entity) => <option key={entity} value={entity}>{entityName[entity]}</option>)}</select></label>
          <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3 text-sm text-emerald-950">Se incluir dados relacionados, como fazendas ou negócios de um cliente, mapeie também o vínculo correspondente na mesma linha ou use uma referência existente. A importação não cria relações entre linhas.</div>
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <div className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-3 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-500 sm:grid"><span>Coluna da planilha</span><span>Campo no Ceruti</span></div>
            <div className="divide-y divide-slate-100">{filterImportAnalysisColumns(analysis, mapping, schema?.fields ?? [], { query: mappingQuery, pendingOnly: pendingMappingsOnly, ignoredColumns }).map((column) => {
              const current = mapping.find((item) => item.columnIndex === column.index);
              const suggested = column.state === "SUGGESTED" && current?.targetKey === column.candidates[0]?.key;
              const example = sampleValueForColumn(analysis, column.index);
              const selectedCommercialField = mappingFields.some((field) => field.key === current?.targetKey);
              const ignored = ignoredColumns.has(column.index);
              return <div key={column.index} className="grid gap-3 px-3 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] sm:items-center sm:px-4">
                <div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{column.header || `Coluna ${column.index + 1}`}</p>{example !== null && <p className="mt-1 truncate text-xs text-slate-500" title={example}>Exemplo: {example}</p>}<p className={`mt-1 text-xs font-medium ${ignored ? "text-slate-500" : suggested || current?.externalIdentifier ? "text-emerald-700" : column.state === "REVIEW_REQUIRED" ? "text-amber-700" : "text-slate-500"}`}>{ignored ? "Ignorada por escolha" : current?.externalIdentifier ? "Identificador externo configurado" : selectedCommercialField ? suggested ? "Sugestão confiável do servidor" : "Mapeamento revisado" : column.state === "REVIEW_REQUIRED" ? "Revisão necessária" : "Pendente de destino"}</p></div>
                <div className="space-y-1"><select aria-label={`Destino da coluna ${column.header || column.index + 1}`} className={fieldClass} value={ignored ? "__ignore__" : current?.externalIdentifier ? "__external__" : selectedCommercialField ? current?.targetKey ?? "" : ""} disabled={Boolean(pendingAttempt)} onChange={(event) => { const next = event.target.value; updateMapping(column.index, next && next !== "__ignore__" && next !== "__external__" ? next : null, next === "__ignore__"); }}>
                  <option value="">Pendente — escolha um destino</option>
                  <option value="__ignore__">Ignorar explicitamente esta coluna</option>
                  {current?.externalIdentifier && <option value="__external__" disabled>Identificador externo configurado</option>}
                  {contextualFields.length > 0 && <optgroup label={`Campos de ${entityName[primaryEntity]}`}>{contextualFields.map((field) => <option key={field.key} value={field.key}>{field.label}</option>)}</optgroup>}
                  {entities.filter((entity) => relationshipFields.some((field) => field.entity === entity)).map((entity) => <optgroup key={entity} label={`Relacionamentos · ${entityName[entity]}`}>{relationshipFields.filter((field) => field.entity === entity).map((field) => <option key={field.key} value={field.key}>{field.label}</option>)}</optgroup>)}
                </select>{contextualFields.some((field) => field.requiredFor.length > 0) && <p className="text-[11px] text-slate-500">Alguns campos são necessários para determinadas ações.</p>}</div>
              </div>;
            })}</div>
          </div>
          {supportsExternalIdentifier(schema?.fields ?? [], primaryEntity) && <details className="rounded-xl border border-slate-200 p-3"><summary className="cursor-pointer text-sm font-semibold text-slate-800">Configurações avançadas de identificação</summary><p className="mt-2 text-sm text-slate-600">Se sua planilha veio de outro CRM, você pode selecionar uma coluna com um identificador único. Isso ajuda a reconhecer registros em futuras importações.</p><label className="mt-3 block max-w-xl space-y-1.5 text-sm font-medium text-slate-700">Coluna com identificador único<select className={fieldClass} value={mapping.find((item) => item.externalIdentifier)?.columnIndex ?? ""} disabled={Boolean(pendingAttempt)} onChange={(event) => { const selected = event.target.value; invalidatePreview(); setMapping((current) => selectExternalIdentifierColumn(current, selected === "" ? null : Number(selected), primaryEntity)); setIgnoredColumns((current) => { const next = new Set(current); const selectedIndex = selected === "" ? null : Number(selected); if (selectedIndex !== null) next.delete(selectedIndex); return next; }); }}><option value="">Não usar identificador externo</option>{analysis.columns.map((column) => <option key={column.index} value={column.index}>{column.header || `Coluna ${column.index + 1}`}</option>)}</select></label>{mapping.some((item) => item.externalIdentifier) && <label className="mt-3 block max-w-xl space-y-1.5 text-sm font-medium text-slate-700">De qual sistema vieram esses identificadores?<input className={fieldClass} value={sourceNamespace} maxLength={120} disabled={Boolean(pendingAttempt)} onChange={(event) => { invalidatePreview(); setSourceNamespace(event.target.value); }} /></label>}</details>}
        </section>}

        {step === "review" && preview && <section aria-labelledby="crm-import-review-step" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3"><div><h3 id="crm-import-review-step" className="text-xl font-bold text-slate-900">Revise seus dados</h3><p className="mt-1 text-sm text-slate-600">{file?.name} · {worksheet} · {organizationName || "organização selecionada"}</p></div><button type="button" onClick={() => { setStep("mapping"); setPreview(null); setConfirmed(false); }} disabled={Boolean(pendingAttempt)} className="min-h-9 rounded-lg px-3 text-sm font-semibold text-emerald-800 hover:bg-emerald-50">Ajustar mapeamento</button></div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7"><SummaryCard label="Linhas analisadas" value={preview.records.length} /><SummaryCard label="Válidas" value={preview.counts.valid} /><SummaryCard label="Inválidas" value={preview.counts.invalid} tone="rose" /><SummaryCard label="Exigem revisão" value={preview.counts.reviewRequired} tone={preview.counts.reviewRequired ? "amber" : undefined} /><SummaryCard label="Decisões pendentes" value={reviewSummary?.pending ?? 0} /><SummaryCard label="Criar" value={reviewSummary?.create ?? 0} /><SummaryCard label="Reutilizar / ignorar" value={`${reviewSummary?.link ?? 0} / ${reviewSummary?.skip ?? 0}`} /></div>
          {reviewReadinessMessage(preview.counts.valid, reviewSummary?.pending ?? 0) && <p role="status" className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">{reviewReadinessMessage(preview.counts.valid, reviewSummary?.pending ?? 0)}</p>}
          <div className="flex flex-wrap items-center justify-between gap-3"><div role="tablist" aria-label="Filtrar registros" className="flex max-w-full gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">{reviewFilters.map((filter, index) => <button key={filter.id} id={`crm-import-filter-${filter.id}`} type="button" role="tab" aria-controls="crm-import-review-panel" aria-selected={reviewFilter === filter.id} tabIndex={reviewFilter === filter.id ? 0 : -1} onKeyDown={(event) => { if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return; event.preventDefault(); const buttons = Array.from(event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("[role='tab']") ?? []); const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : (index + (event.key === "ArrowRight" ? 1 : buttons.length - 1)) % buttons.length; buttons[nextIndex]?.focus(); buttons[nextIndex]?.click(); }} onClick={() => { setReviewFilter(filter.id); setReviewPage(0); setSelectedRows(new Set()); }} className={`min-h-9 shrink-0 rounded-lg px-3 text-sm font-semibold ${reviewFilter === filter.id ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>{filter.label}</button>)}</div><label className="relative min-w-56 flex-1 sm:max-w-sm"><span className="sr-only">Buscar dados da prévia</span><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className={`${fieldClass} pl-9`} type="search" value={reviewQuery} onChange={(event) => { setReviewQuery(event.target.value); setReviewPage(0); setSelectedRows(new Set()); }} placeholder="Buscar linhas e dados disponíveis" /></label></div>
          <p className="text-sm text-slate-500">A API fornece amostras limitadas. Valores não incluídos na prévia serão revalidados pelo servidor ao confirmar.</p>
          <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-slate-600">{filteredRecords.length} registros · {selectedRows.size} selecionados</p><div className="flex flex-wrap gap-2"><button type="button" onClick={() => setSelectedRows(new Set(visibleRecords.map((record) => record.rowNumber)))} disabled={!visibleRecords.length || Boolean(pendingAttempt)} className="min-h-9 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-700 disabled:opacity-40">Selecionar página</button><button type="button" onClick={() => setSelectedRows(new Set(filteredRecords.map((record) => record.rowNumber)))} disabled={!filteredRecords.length || Boolean(pendingAttempt)} className="min-h-9 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-700 disabled:opacity-40">Selecionar todos filtrados</button><button type="button" onClick={() => setSelectedRows(new Set())} disabled={!selectedRows.size} className="min-h-9 rounded-lg px-3 text-sm font-medium text-slate-600 disabled:opacity-40">Limpar seleção</button></div></div>
          <div className="flex flex-wrap gap-2">{mappedEntities.map((entity) => { const eligible = eligibleImportReviewRows(preview).length; return <div key={entity} className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 px-3 py-2"><p className="text-sm font-semibold text-slate-800">{entityName[entity]} · {selectedRows.size ? `${selectedRows.size} selecionados` : `${eligible} elegíveis`}</p><button type="button" disabled={!eligible || Boolean(pendingAttempt)} onClick={() => applyBulkChoice(entity, "CREATE")} className="min-h-8 rounded-md px-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-40">{selectedRows.size ? "Criar selecionados" : "Criar todos elegíveis"}</button><button type="button" disabled={!eligible || Boolean(pendingAttempt)} onClick={() => applyBulkChoice(entity, "SKIP")} className="min-h-8 rounded-md px-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-40">{selectedRows.size ? "Ignorar selecionados" : "Ignorar todos elegíveis"}</button></div>; })}</div>
          <div id="crm-import-review-panel" role="tabpanel" aria-labelledby={`crm-import-filter-${reviewFilter}`} className="overflow-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[900px] border-collapse text-left text-sm"><thead className="sticky top-0 z-10 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500"><tr><th scope="col" className="px-3 py-3"><span className="sr-only">Selecionar</span></th><th scope="col" className="px-3 py-3">Linha</th>{mapping.filter((item) => item.targetKey).slice(0, 4).map((item) => <th scope="col" key={item.columnIndex} className="min-w-40 px-3 py-3">{analysis?.headers[item.columnIndex] || `Coluna ${item.columnIndex + 1}`}</th>)}<th scope="col" className="px-3 py-3">Situação</th><th scope="col" className="min-w-48 px-3 py-3">Decisão</th><th scope="col" className="px-3 py-3">Detalhes</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{visibleRecords.map((record) => {
                const rowIssues = importIssuesForRow(preview, record.rowNumber);
                const sample = analysis?.samples.find((item) => item.rowNumber === record.rowNumber);
                return <tr key={record.rowNumber} className={record.status === "INVALID" ? "bg-rose-50/50" : "bg-white hover:bg-slate-50/70"}><td className="px-3 py-3"><input type="checkbox" aria-label={`Selecionar linha ${record.rowNumber}`} checked={selectedRows.has(record.rowNumber)} disabled={Boolean(pendingAttempt)} onChange={(event) => setSelectedRows((current) => { const next = new Set(current); if (event.target.checked) next.add(record.rowNumber); else next.delete(record.rowNumber); return next; })} /></td><th scope="row" className="whitespace-nowrap px-3 py-3 font-semibold text-slate-700">{record.rowNumber}</th>{mapping.filter((item) => item.targetKey).slice(0, 4).map((item) => <td key={item.columnIndex} className="max-w-56 truncate px-3 py-3 text-slate-700">{sample?.values[item.columnIndex] == null ? <span className="text-slate-400">Amostra indisponível</span> : String(sample.values[item.columnIndex])}</td>)}<td className="px-3 py-3"><span className={`rounded-full px-2 py-1 text-xs font-semibold ${record.status === "VALID" ? "bg-emerald-50 text-emerald-800" : record.status === "INVALID" ? "bg-rose-100 text-rose-800" : "bg-amber-50 text-amber-800"}`}>{localizedImportRecordStatus(record.status)}{rowIssues.length ? ` · ${rowIssues.length} apontamento(s)` : ""}</span></td><td className="px-3 py-2">{mappedEntities.map((entity) => { const decision = decisions.find((item) => item.rowNumber === record.rowNumber && item.entity === entity); const externalIdMapped = mapping.some((item) => item.externalIdentifier && item.externalIdentifierEntity === entity); return <div key={entity} className="mb-1 last:mb-0"><label className="sr-only" htmlFor={`decision-${record.rowNumber}-${entity}`}>Decisão para {entityName[entity]} na linha {record.rowNumber}</label><select id={`decision-${record.rowNumber}-${entity}`} className={`${fieldClass} min-w-44`} value={decision?.action || ""} disabled={Boolean(pendingAttempt) || record.status === "INVALID"} onChange={(event) => { setDecisions((current) => updateImportChoice(current, record.rowNumber, entity, event.target.value as CrmImportAction | "")); setConfirmed(false); }}><option value="">Escolha uma ação</option><option value="CREATE">Criar novo</option>{externalIdMapped && <option value="LINK_EXISTING">Vincular por identificador externo</option>}<option value="SKIP">Ignorar</option></select></div>; })}</td><td className="px-3 py-3"><button id={`row-details-${record.rowNumber}`} type="button" onClick={() => setSelectedRow(record.rowNumber)} className="min-h-9 rounded-lg px-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-50">Ver detalhes</button></td></tr>;
              })}</tbody>
            </table>
            {visibleRecords.length === 0 && <div className="px-4 py-10 text-center"><p className="font-semibold text-slate-800">Nenhum registro neste filtro</p><p className="mt-1 text-sm text-slate-500">Altere o filtro ou a busca para continuar revisando.</p></div>}
          </div>
          <div className="flex items-center justify-between gap-3 text-sm"><span className="text-slate-500">Página {pageData.page + 1} de {pageData.pageCount}</span><div className="flex gap-2"><button type="button" onClick={() => setReviewPage((page) => Math.max(0, page - 1))} disabled={pageData.page === 0} className="min-h-9 rounded-lg border border-slate-200 px-3 font-medium disabled:opacity-40">Anterior</button><button type="button" onClick={() => setReviewPage((page) => Math.min(pageData.pageCount - 1, page + 1))} disabled={pageData.page + 1 >= pageData.pageCount} className="min-h-9 rounded-lg border border-slate-200 px-3 font-medium disabled:opacity-40">Próxima</button></div></div>
          {executionBlockers.length > 0 && <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950"><p className="mb-1 font-bold">Ainda não é possível continuar</p>{executionBlockers.map((blocker) => <p key={blocker}>{blocker}</p>)}</div>}
        </section>}

        {step === "confirmation" && <section aria-labelledby="crm-import-confirmation-step" className="mx-auto max-w-2xl space-y-5">
          <div><h3 id="crm-import-confirmation-step" className="text-lg font-bold text-slate-900">Confirme a importação</h3><p className="mt-1 text-sm text-slate-600">Confira o resumo. Nada será gravado até você confirmar.</p></div>
          {preview && <div className="space-y-3 rounded-2xl border border-slate-200 p-4"><SummaryCard label="Arquivo" value={file?.name ?? "—"} /><SummaryCard label="Tipo principal" value={entityName[primaryEntity]} /><SummaryCard label="Aba" value={worksheet} /><div className="grid grid-cols-2 gap-2 sm:grid-cols-4"><SummaryCard label="Criar" value={reviewSummary?.create ?? 0} /><SummaryCard label="Vincular" value={reviewSummary?.link ?? 0} /><SummaryCard label="Ignorar" value={reviewSummary?.skip ?? 0} /><SummaryCard label="Linhas" value={preview.records.length} /></div></div>}
          {pendingAttempt && !result && <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">A resposta da execução não foi confirmada. A próxima tentativa reenviará exatamente os mesmos dados com a mesma chave de idempotência.</div>}
          {!pendingAttempt && !result && <label className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-sm text-slate-700"><input type="checkbox" className="mt-1 accent-emerald-600" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /><span>Confirmo que desejo gravar estes dados na organização selecionada. O servidor validará novamente arquivo, organização e permissões.</span></label>}
        </section>}
        {step === "result" && result && <section aria-labelledby="crm-import-result-step" className="mx-auto max-w-3xl space-y-5">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6"><div className="flex items-start gap-3"><CheckCircle2 className="mt-0.5 shrink-0 text-emerald-700" size={24} /><div><h3 id="crm-import-result-step" className="text-xl font-bold text-emerald-950">Importação concluída</h3><p className="mt-1 text-sm text-emerald-900">O servidor confirmou o resultado para {organizationName || "a organização selecionada"}.</p><p className="mt-3 text-base font-semibold text-emerald-950">{importResultSummary(result)}</p><p className="mt-1 text-sm text-emerald-900">Registros reutilizados são associados sem atualização dos campos já existentes.</p></div></div></div>
          <div className="overflow-hidden rounded-xl border border-slate-200"><div className="grid grid-cols-3 bg-slate-50 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500"><span>Resultado</span><span className="text-right">Registros</span><span className="text-right">Situação</span></div><div className="divide-y divide-slate-100">{result.outcomes.map((outcome, index) => <div key={`${outcome.rowNumber}:${outcome.entity}:${index}`} className="grid grid-cols-3 items-center px-4 py-3 text-sm"><span>Linha {outcome.rowNumber} · {entityName[outcome.entity]}</span><span className="text-right font-semibold tabular-nums">1</span><span className="text-right font-medium">{outcome.status === "CREATED" ? "Criado" : outcome.status === "REUSED" ? "Reutilizado" : "Ignorado"}</span></div>)}</div></div>
          {result.replayed && <p role="status" className="text-sm text-slate-600">Este é o resultado recuperado da mesma tentativa.</p>}
        </section>}
      </div>

      {currentRow && preview && <div className="absolute inset-0 z-20 flex justify-end bg-slate-950/30" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeRowDetails(); }}><aside role="dialog" aria-modal="true" aria-labelledby="crm-import-row-details" className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl"><header className="flex items-start justify-between gap-3 border-b border-slate-200 p-5"><div><p className="text-sm font-medium text-slate-500">Linha {currentRow.rowNumber}</p><h3 id="crm-import-row-details" className="mt-1 text-lg font-bold text-slate-900">Detalhes do registro</h3><p className="mt-1 text-sm text-slate-600">{localizedImportRecordStatus(currentRow.status)}</p></div><button ref={rowCloseRef} type="button" onClick={closeRowDetails} aria-label="Fechar detalhes do registro" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18} /></button></header><div className="flex-1 space-y-5 overflow-y-auto p-5"><section><h4 className="text-sm font-semibold text-slate-900">Dados originais disponíveis</h4>{currentSample ? <dl className="mt-3 divide-y divide-slate-100">{analysis?.headers.map((header, index) => <div key={`${header}:${index}`} className="grid gap-1 py-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]"><dt className="text-sm text-slate-500">{header || `Coluna ${index + 1}`}</dt><dd className="break-words text-sm font-medium text-slate-800">{currentSample.values[index] == null || currentSample.values[index] === "" ? "—" : String(currentSample.values[index])}</dd></div>)}</dl> : <p className="mt-2 text-sm text-slate-600">A API não forneceu uma amostra desta linha.</p>}</section><section><h4 className="text-sm font-semibold text-slate-900">Validação e referências</h4>{importIssuesForRow(preview, currentRow.rowNumber).length ? <ul className="mt-2 space-y-2">{importIssuesForRow(preview, currentRow.rowNumber).map((issue, index) => <li key={index} className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900"><p className="font-semibold">{issue.location}</p><p className="mt-1">{issue.message} {issue.guidance}</p></li>)}</ul> : <p className="mt-2 text-sm text-slate-600">Nenhum problema de validação foi retornado para esta linha.</p>}{currentRow.unresolvedReferences.length > 0 && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">Há referências que exigem revisão. A prévia não fornece candidatos detalhados para busca; confirme a correspondência no arquivo antes de prosseguir.</p>}</section><section><h4 className="text-sm font-semibold text-slate-900">Campos mapeados</h4><ul className="mt-2 space-y-1 text-sm text-slate-700">{mapping.filter((item) => item.targetKey).map((item) => <li key={item.columnIndex}>{analysis?.headers[item.columnIndex] || `Coluna ${item.columnIndex + 1}`} <span className="text-slate-400">→</span> {schema?.fields.find((field) => field.key === item.targetKey)?.label || item.targetKey}</li>)}</ul><p className="mt-2 text-xs text-slate-500">Os valores normalizados e candidatos de correspondência não fazem parte da prévia atual.</p></section></div><footer className="border-t border-slate-200 p-4"><button type="button" onClick={closeRowDetails} className="min-h-10 w-full rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white">Voltar à revisão</button></footer></aside></div>}

      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-4 py-3 sm:px-6">
        <button type="button" onClick={() => setStep(importStepBefore(step))} disabled={step === "source" || busy || Boolean(pendingAttempt) || Boolean(result)} className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-slate-700 hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"><ArrowLeft size={16} />Voltar</button>
        <div className="flex flex-wrap justify-end gap-2">{step !== "confirmation" && step !== "result" && <button type="button" onClick={() => void continueStep()} disabled={!canContinue || Boolean(pendingAttempt)} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#00a83e] px-4 text-sm font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45">{step === "mapping" ? "Gerar prévia" : step === "review" ? "Continuar" : "Continuar para mapeamento"}<ArrowRight size={16} /></button>}{step === "confirmation" && !result && <button type="button" onClick={() => void execute(pendingAttempt || undefined)} disabled={busy || (!pendingAttempt && !canExecuteCrmImport(confirmed, executionBlockers))} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#00a83e] px-4 text-sm font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45"><CheckCircle2 size={16} />{pendingAttempt ? "Repetir a mesma tentativa" : "Confirmar e importar"}</button>}{result && <button type="button" onClick={handleClose} className="inline-flex min-h-10 items-center rounded-lg bg-[#00a83e] px-4 text-sm font-bold text-white hover:bg-emerald-700">Concluir</button>}</div>
      </footer>
    </section>
  </div>;
}

function SummaryCard({ label, value, tone = "slate" }: { label: string; value: string | number; tone?: "slate" | "rose" | "amber" }) {
  const tones = { slate: "bg-slate-50 text-slate-500 text-slate-800", rose: "bg-rose-50 text-rose-700 text-rose-800", amber: "bg-amber-50 text-amber-700 text-amber-900" };
  const [background, labelColor, valueColor] = tones[tone].split(" ");
  return <div className={`min-w-0 rounded-lg px-3 py-2 ${background}`}><p className={`text-[11px] font-semibold ${labelColor}`}>{label}</p><p className={`mt-0.5 truncate text-sm font-bold ${valueColor}`}>{value}</p></div>;
}
