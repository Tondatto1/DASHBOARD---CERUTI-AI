import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, ArrowLeft, ArrowRight, Check, CheckCircle2, FileSpreadsheet, LoaderCircle, RotateCcw, Upload, X } from "lucide-react";
import type { createCrmImportClient } from "../../dashboard/crm/imports";
import type { CrmImportAction, CrmImportAnalyze, CrmImportChoice, CrmImportEntity, CrmImportExecution, CrmImportField, CrmImportMapping, CrmImportPreview } from "../../dashboard/crm/imports";
import { applyBulkImportChoice, canExecuteCrmImport, choicesForPreview, createCrmImportAttempt, crmImportFieldsForContext, eligibleImportReviewRows, importEntities, importFailureMessage, importResultSummary, importReviewSummary, importStepAfter, importStepBefore, isImportAnalysisComplete, isImportWorksheetSelectionPending, isUncertainCrmImportExecution, localizedImportIssue, localizedImportRecordStatus, primaryImportEntities, relationshipImportFieldsForContext, contextualImportMapping, reviewReadinessMessage, sampleValueForColumn, selectExternalIdentifierColumn, supportsExternalIdentifier, updateImportChoice, validateCrmImportFile, validateImportExecution, type CrmImportAttempt, type CrmImportDecision, type CrmImportStep } from "../../dashboard/crm/import-flow";

type ImportClient = ReturnType<typeof createCrmImportClient>;
type Props = { client: ImportClient; onClose: () => void; onSuccess: (result: CrmImportExecution) => void };

const fieldClass = "min-h-10 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-[#00a83e] focus:ring-2 focus:ring-[#00a83e]/20 disabled:bg-slate-50";
const entities: CrmImportEntity[] = ["customer", "contact", "farm", "deal"];
const entityName: Record<CrmImportEntity, string> = { customer: "Cliente", contact: "Contato", farm: "Fazenda", deal: "Negócio" };
const stepName: Record<CrmImportStep, string> = { file: "Arquivo", columns: "Colunas", review: "Revisão", confirmation: "Confirmação" };
const stepOrder: CrmImportStep[] = ["file", "columns", "review", "confirmation"];
const entityOf = (key: string) => entities.find((entity) => key.startsWith(`${entity}.`));

function importIssueList(preview: CrmImportPreview) {
  return [
    ...preview.mappingIssues.map((issue) => ({ ...localizedImportIssue(issue), severity: issue.severity })),
    ...preview.issues.map((issue) => ({ ...localizedImportIssue(issue), severity: issue.severity })),
  ];
}

function mergeAnalysisMapping(suggestions: CrmImportMapping[], current: CrmImportMapping[], allowedFields: CrmImportField[], primaryEntity: CrmImportEntity) {
  const allowed = new Set(crmImportFieldsForContext(allowedFields, primaryEntity).map((field) => field.key));
  return suggestions.map((suggestion) => {
    const previous = current.find((item) => item.columnIndex === suggestion.columnIndex);
    if (previous?.externalIdentifier) return { ...previous, targetKey: null, externalIdentifierEntity: primaryEntity };
    if (previous?.targetKey && allowed.has(previous.targetKey)) return previous;
    return suggestion;
  });
}

export function CRMServerImportWizard({ client, onClose, onSuccess }: Props) {
  const [schema, setSchema] = useState<Awaited<ReturnType<ImportClient["getSchema"]>> | null>(null);
  const [schemaError, setSchemaError] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [analysis, setAnalysis] = useState<CrmImportAnalyze | null>(null);
  const [availableWorksheets, setAvailableWorksheets] = useState<string[]>([]);
  const [worksheet, setWorksheet] = useState("");
  const [primaryEntity, setPrimaryEntity] = useState<CrmImportEntity>("customer");
  const [step, setStep] = useState<CrmImportStep>("file");
  const [mapping, setMapping] = useState<CrmImportMapping[]>([]);
  const [preview, setPreview] = useState<CrmImportPreview | null>(null);
  const [decisions, setDecisions] = useState<CrmImportDecision[]>([]);
  const [linkIds, setLinkIds] = useState<Record<string, string>>({});
  const [sourceNamespace, setSourceNamespace] = useState("dashboard-file");
  const [confirmed, setConfirmed] = useState(false);
  const [pendingAttempt, setPendingAttempt] = useState<CrmImportAttempt | null>(null);
  const [result, setResult] = useState<CrmImportExecution | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fileError, setFileError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  const handleClose = () => {
    if (pendingAttempt && !window.confirm("A solicitação pode já ter sido gravada. Fechar agora descarta a tentativa e sua chave; uma nova importação pode criar duplicatas. Deseja fechar?")) return;
    onClose();
  };
  closeRef.current = handleClose;

  const availableEntities = useMemo(() => schema ? primaryImportEntities(schema.fields) : [], [schema]);
  const contextualFields = useMemo(() => schema ? crmImportFieldsForContext(schema.fields, primaryEntity) : [], [schema, primaryEntity]);
  const relationshipFields = useMemo(() => schema ? relationshipImportFieldsForContext(schema.fields, primaryEntity) : [], [schema, primaryEntity]);
  const mappedEntities = useMemo(() => importEntities(mapping), [mapping]);
  const executionRows = Math.min(schema?.executionLimits.maxRows ?? 25, 25);
  const executionBytes = Math.min(schema?.executionLimits.maxFileBytes ?? 1024 * 1024, 1024 * 1024);
  const fileLimitLabel = executionBytes === 1024 * 1024 ? "1 MB" : executionBytes < 1024 ? `${executionBytes} bytes` : `${Math.floor(executionBytes / 1024)} KB`;
  const reviewSummary = preview ? importReviewSummary(preview, decisions) : null;
  const executionBlockers = preview ? validateImportExecution(preview, mapping,
    decisions.map((choice) => ({ ...choice, ...(choice.action === "LINK_EXISTING" && linkIds[`${choice.rowNumber}:${choice.entity}`]?.trim() ? { targetRecordId: linkIds[`${choice.rowNumber}:${choice.entity}`]!.trim() } : {}) })), worksheet, sourceNamespace, executionRows) : [];
  const issues = preview ? importIssueList(preview) : [];

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusable = () => Array.from(dialogRef.current?.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])") ?? []);
    focusable()[0]?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); closeRef.current(); return; }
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
    const validation = validateCrmImportFile(selected, executionBytes);
    setFileError(validation || "");
    if (validation) return false;
    setFile(selected); setWorksheet(selectedWorksheet || ""); setAnalysis(null);
    if (!selectedWorksheet) setAvailableWorksheets([]);
    setBusy(true); setError(""); setPreview(null); setDecisions([]); setPendingAttempt(null); setResult(null); setConfirmed(false); setStep("file");
    try {
      const response = await client.analyze(selected, selectedWorksheet);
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
      setMapping((current) => mergeAnalysisMapping(contextualImportMapping(next, schema?.fields ?? [], primaryEntity), current, schema?.fields ?? [], primaryEntity));
      return true;
    } catch (cause) {
      setError(importFailureMessage("analyze", cause));
      return false;
    } finally { setBusy(false); }
  };

  const chooseWorksheet = (name: string) => {
    if (!file || !name) { setWorksheet(""); setAnalysis(null); setPreview(null); setStep("file"); return; }
    setWorksheet(name); void analyzeFile(file, name);
  };

  const updateMapping = (columnIndex: number, targetKey: string | null) => {
    setMapping((current) => current.map((item) => item.columnIndex === columnIndex ? { columnIndex, targetKey } : item));
    setPreview(null); setDecisions([]); setPendingAttempt(null); setConfirmed(false);
  };

  const selectPrimaryEntity = (entity: CrmImportEntity) => {
    setPrimaryEntity(entity);
    if (analysis) {
      const suggestions = contextualImportMapping(analysis, schema?.fields ?? [], entity);
      setMapping((current) => mergeAnalysisMapping(suggestions, current, schema?.fields ?? [], entity));
    }
    setPreview(null); setDecisions([]); setLinkIds({}); setPendingAttempt(null); setConfirmed(false);
  };

  const requestPreview = async () => {
    if (!file || !worksheet || !mapping.some((item) => item.targetKey || item.externalIdentifier)) return false;
    setBusy(true); setError(""); setPreview(null); setDecisions([]); setConfirmed(false); setPendingAttempt(null);
    try {
      const next = await client.preview(file, mapping, worksheet);
      setPreview(next); setDecisions(choicesForPreview(next, mapping)); setStep("review");
      return true;
    } catch (cause) { setError(importFailureMessage("preview", cause)); return false; }
    finally { setBusy(false); }
  };

  const execute = async (attempt?: CrmImportAttempt) => {
    if (!attempt && !canExecuteCrmImport(confirmed, executionBlockers)) { setError("Revise as pendências e confirme a importação antes de gravar os dados."); return; }
    let current = attempt;
    if (!current) {
      if (!file || !worksheet || !preview) return;
      const readyChoices: CrmImportChoice[] = decisions.map((choice) => ({
        rowNumber: choice.rowNumber, entity: choice.entity,
        action: choice.action as CrmImportAction,
        ...(choice.action === "LINK_EXISTING" && linkIds[`${choice.rowNumber}:${choice.entity}`]?.trim() ? { targetRecordId: linkIds[`${choice.rowNumber}:${choice.entity}`]!.trim() } : {}),
      }));
      const choicesWithLinks = decisions.map((choice) => ({ ...choice, ...(choice.action === "LINK_EXISTING" && linkIds[`${choice.rowNumber}:${choice.entity}`]?.trim() ? { targetRecordId: linkIds[`${choice.rowNumber}:${choice.entity}`]!.trim() } : {}) }));
      const blockers = validateImportExecution(preview, mapping, choicesWithLinks, worksheet, sourceNamespace, executionRows);
      if (blockers.length) { setError(blockers.join(" ")); setStep("review"); return; }
      current = createCrmImportAttempt({ file, worksheet, mapping, choices: readyChoices, sourceNamespace }, `crm-import-${crypto.randomUUID()}`);
      setPendingAttempt(current);
    }
    setBusy(true); setError("");
    try {
      const completed = await client.execute(current);
      setResult(completed); setPendingAttempt(null); onSuccess(completed);
    } catch (cause) {
      if (!isUncertainCrmImportExecution(cause)) setPendingAttempt(null);
      setError(importFailureMessage("execute", cause));
    } finally { setBusy(false); }
  };

  const resetImport = () => {
    if (pendingAttempt && !window.confirm("A solicitação pode já ter sido gravada. Descartar a tentativa e criar outra pode duplicar registros. Deseja continuar?")) return;
    setPendingAttempt(null); setResult(null); setFile(null); setAnalysis(null); setAvailableWorksheets([]); setWorksheet(""); setMapping([]); setPreview(null); setDecisions([]); setLinkIds({}); setConfirmed(false); setError(""); setFileError(""); setStep("file");
    if (fileInput.current) fileInput.current.value = "";
  };

  const applyBulkChoice = (entity: CrmImportEntity, action: Exclude<CrmImportAction, "LINK_EXISTING">) => {
    if (!preview) return;
    setDecisions((current) => applyBulkImportChoice(preview, current, entity, action));
    setConfirmed(false);
  };

  const continueStep = async () => {
    if (step === "file") {
      if (analysis && worksheet) setStep(importStepAfter(step));
      return;
    }
    if (step === "columns") { await requestPreview(); return; }
    if (step === "review" && executionBlockers.length === 0) { setError(""); setStep(importStepAfter(step)); }
  };

  const canContinue = step === "file"
    ? Boolean(analysis && isImportAnalysisComplete(analysis) && worksheet && !busy)
    : step === "columns"
      ? Boolean(file && analysis && worksheet && mapping.some((item) => item.targetKey || item.externalIdentifier) && !busy)
      : step === "review"
        ? Boolean(preview && executionBlockers.length === 0 && !busy && !pendingAttempt)
        : false;
  const currentStepIndex = stepOrder.indexOf(step);

  return <div className="fixed inset-0 z-[var(--layer-modal)] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-2 backdrop-blur-sm sm:p-4" role="presentation">
    <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="crm-import-title" tabIndex={-1} className="relative flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
      <header className="shrink-0 border-b border-slate-100 px-4 py-3 sm:px-6 sm:py-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#00a83e]"><FileSpreadsheet size={20} /></span><div className="min-w-0"><h2 id="crm-import-title" className="truncate text-lg font-black text-slate-900">Importar dados para o CRM</h2><p className="text-xs text-slate-500">Etapa {currentStepIndex + 1} de 4 · {stepName[step]}</p></div></div>
          <button type="button" onClick={handleClose} aria-label="Fechar importação" className="shrink-0 rounded-lg p-2 text-slate-500 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600"><X size={18} /></button>
        </div>
        <ol aria-label="Etapas da importação" className="mt-4 grid grid-cols-4 gap-2">
          {stepOrder.map((name, index) => <li key={name} className="min-w-0"><div aria-current={step === name ? "step" : undefined} className={`flex items-center gap-2 border-t-2 pt-2 text-xs font-semibold ${step === name ? "border-[#00a83e] text-emerald-800" : index < currentStepIndex ? "border-emerald-200 text-slate-700" : "border-slate-200 text-slate-400"}`}><span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] ${index < currentStepIndex ? "bg-emerald-100 text-emerald-800" : step === name ? "bg-[#00a83e] text-white" : "bg-slate-100"}`}>{index < currentStepIndex ? <Check size={12} /> : index + 1}</span><span className="truncate">{stepName[name]}</span></div></li>)}
        </ol>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
        {schemaError && <div role="alert" className="mb-4 flex gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><AlertCircle size={17} className="mt-0.5 shrink-0" />{schemaError}</div>}
        {error && <div role="alert" className="mb-4 flex gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><AlertCircle size={17} className="mt-0.5 shrink-0" /><span>{error}</span></div>}
        {fileError && <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{fileError}</div>}
        {busy && <div role="status" className="mb-4 flex items-center gap-2 text-sm font-medium text-emerald-800"><LoaderCircle className="animate-spin" size={16} />{step === "file" ? "Analisando o arquivo…" : step === "columns" ? "Preparando a prévia…" : "Enviando a importação…"}</div>}

        {step === "file" && <section aria-labelledby="crm-import-file-step" className="mx-auto max-w-2xl space-y-5">
          <div><h3 id="crm-import-file-step" className="text-lg font-bold text-slate-900">Escolha o arquivo</h3><p className="mt-1 text-sm text-slate-600">Selecione uma planilha CSV ou XLSX para analisar as colunas antes de importar.</p></div>
          {!file && <label className="flex min-h-48 cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-emerald-200 bg-emerald-50/40 p-6 text-center hover:border-emerald-400 focus-within:ring-2 focus-within:ring-emerald-500">
            <Upload size={26} className="text-emerald-700" /><span className="font-bold text-slate-800">Escolher arquivo CSV ou XLSX</span><span className="text-xs text-slate-500">O arquivo será enviado para análise e prévia no servidor.</span>
            <input ref={fileInput} type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" disabled={!schema || busy} onChange={(event) => { const selected = event.target.files?.[0]; if (selected) void analyzeFile(selected); }} />
          </label>}
          {file && <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-bold text-slate-900">{file.name}</p><p className="mt-1 text-sm text-slate-600">{(file.size / 1024).toFixed(1)} KB{analysis ? ` · ${analysis.format}` : " · análise pendente"}</p>{analysis && <p className="mt-1 text-sm font-medium text-emerald-800">{analysis.headers.length} colunas reconhecidas</p>}</div><div className="flex flex-wrap gap-2">{!analysis && <button type="button" onClick={() => void analyzeFile(file, worksheet || undefined)} disabled={busy} className="inline-flex min-h-9 items-center gap-1 rounded-lg px-3 text-xs font-bold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"><RotateCcw size={14} />Tentar novamente</button>}<button type="button" onClick={resetImport} className="min-h-9 rounded-lg px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100">Trocar arquivo</button></div></div>
            {(availableWorksheets.length > 1 || (availableWorksheets.length === 1 && !worksheet)) && <label className="mt-4 block space-y-1.5 text-sm font-semibold text-slate-700">Aba da planilha<select className={fieldClass} value={worksheet} disabled={busy || Boolean(pendingAttempt)} onChange={(event) => chooseWorksheet(event.target.value)}><option value="">Selecione uma aba</option>{availableWorksheets.map((name) => <option key={name} value={name}>{name}</option>)}</select><span className="block text-xs font-normal text-slate-500">Escolha a aba com os dados que deseja importar. Abas de instruções, como LEIA-ME, não são selecionadas automaticamente.</span></label>}
            {analysis && availableWorksheets.length === 1 && <p className="mt-3 text-sm text-slate-600">Aba selecionada: <span className="font-semibold">{worksheet || availableWorksheets[0]}</span></p>}
          </div>}
          <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-slate-50 p-3"><p className="text-xs font-semibold text-slate-500">Limite de linhas</p><p className="mt-1 text-sm font-bold text-slate-800">Até {executionRows} linhas</p></div><div className="rounded-xl bg-slate-50 p-3"><p className="text-xs font-semibold text-slate-500">Tamanho máximo</p><p className="mt-1 text-sm font-bold text-slate-800">{fileLimitLabel}</p></div><div className="rounded-xl bg-slate-50 p-3"><p className="text-xs font-semibold text-slate-500">Linhas no arquivo</p><p className="mt-1 text-sm font-bold text-slate-800">{preview ? `${preview.records.length} na prévia` : "Contadas na prévia"}</p></div></div>
        </section>}

        {step === "columns" && analysis && file && <section aria-labelledby="crm-import-columns-step" className="space-y-5">
          <div><h3 id="crm-import-columns-step" className="text-lg font-bold text-slate-900">Escolha o tipo e confira as colunas</h3><p className="mt-1 text-sm text-slate-600">As sugestões são filtradas pelo tipo escolhido. Você pode ajustar ou ignorar qualquer coluna.</p></div>
          <label className="block max-w-xl space-y-1.5 text-sm font-semibold text-slate-700">O que você está importando?<select className={fieldClass} value={primaryEntity} disabled={Boolean(pendingAttempt)} onChange={(event) => selectPrimaryEntity(event.target.value as CrmImportEntity)}>{availableEntities.map((entity) => <option key={entity} value={entity}>{entityName[entity]}</option>)}</select></label>
          <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3 text-sm text-emerald-950">Se incluir dados relacionados, como fazendas ou negócios de um cliente, mapeie também o vínculo correspondente na mesma linha ou use uma referência existente. A importação não cria relações entre linhas.</div>
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <div className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-3 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-500 sm:grid"><span>Coluna da planilha</span><span>Campo no Ceruti</span></div>
            <div className="divide-y divide-slate-100">{analysis.columns.map((column) => {
              const current = mapping.find((item) => item.columnIndex === column.index);
              const suggested = column.state === "SUGGESTED" && current?.targetKey === column.candidates[0]?.key;
              const example = sampleValueForColumn(analysis, column.index);
              const selectedCommercialField = contextualFields.some((field) => field.key === current?.targetKey);
              return <div key={column.index} className="grid gap-3 px-3 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] sm:items-center sm:px-4">
                <div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{column.header || `Coluna ${column.index + 1}`}</p>{example !== null && <p className="mt-1 truncate text-xs text-slate-500" title={example}>Exemplo: {example}</p>}<p className="mt-1 text-xs font-medium text-emerald-700">{suggested ? "Sugestão automática" : column.state === "REVIEW_REQUIRED" ? "Confira o campo sugerido" : "Escolha um destino ou ignore"}</p></div>
                <div className="space-y-1"><select aria-label={`Destino da coluna ${column.header || column.index + 1}`} className={fieldClass} value={selectedCommercialField ? current?.targetKey ?? "" : ""} disabled={Boolean(pendingAttempt)} onChange={(event) => updateMapping(column.index, event.target.value || null)}>
                  <option value="">Ignorar esta coluna</option>
                  {contextualFields.length > 0 && <optgroup label={`Campos de ${entityName[primaryEntity]}`}>{contextualFields.map((field) => <option key={field.key} value={field.key}>{field.label}</option>)}</optgroup>}
                </select>{contextualFields.some((field) => field.requiredFor.length > 0) && <p className="text-[11px] text-slate-500">Alguns campos são necessários para determinadas ações.</p>}</div>
              </div>;
            })}</div>
          </div>
          {relationshipFields.length > 0 && <details className="rounded-xl border border-slate-200 p-3"><summary className="cursor-pointer text-sm font-semibold text-slate-800">Dados relacionados (opcional)</summary><p className="mt-2 text-xs text-slate-600">Use esta seção para incluir informações ligadas ao {entityName[primaryEntity].toLowerCase()}. O vínculo precisa estar na mesma linha ou apontar para um registro existente; a importação não cria relações entre linhas.</p><div className="mt-3 space-y-3">{analysis.columns.map((column) => { const current = mapping.find((item) => item.columnIndex === column.index); const selectedRelationship = relationshipFields.some((field) => field.key === current?.targetKey); return <label key={column.index} className="grid gap-2 text-xs font-medium text-slate-700 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-center"><span>{column.header || `Coluna ${column.index + 1}`}</span><select aria-label={`Relacionamento para coluna ${column.header || column.index + 1}`} className={fieldClass} value={selectedRelationship ? current?.targetKey ?? "" : ""} disabled={Boolean(pendingAttempt)} onChange={(event) => updateMapping(column.index, event.target.value || null)}><option value="">Não usar como dado relacionado</option>{relationshipFields.map((field) => <option key={field.key} value={field.key}>{entityName[field.entity] || field.entity} · {field.label}</option>)}</select></label>; })}</div></details>}
          {supportsExternalIdentifier(schema?.fields ?? [], primaryEntity) && <details className="rounded-xl border border-slate-200 p-3"><summary className="cursor-pointer text-sm font-semibold text-slate-800">Configurações avançadas de identificação</summary><p className="mt-2 text-sm text-slate-600">Se sua planilha veio de outro CRM, você pode selecionar uma coluna com um identificador único. Isso ajuda a reconhecer registros em futuras importações.</p><label className="mt-3 block max-w-xl space-y-1.5 text-sm font-medium text-slate-700">Coluna com identificador único<select className={fieldClass} value={mapping.find((item) => item.externalIdentifier)?.columnIndex ?? ""} disabled={Boolean(pendingAttempt)} onChange={(event) => { const selected = event.target.value; setMapping((current) => selectExternalIdentifierColumn(current, selected === "" ? null : Number(selected), primaryEntity)); setPreview(null); setDecisions([]); setConfirmed(false); }}><option value="">Não usar identificador externo</option>{analysis.columns.map((column) => <option key={column.index} value={column.index}>{column.header || `Coluna ${column.index + 1}`}</option>)}</select></label>{mapping.some((item) => item.externalIdentifier) && <label className="mt-3 block max-w-xl space-y-1.5 text-sm font-medium text-slate-700">De qual sistema vieram esses identificadores?<input className={fieldClass} value={sourceNamespace} maxLength={120} disabled={Boolean(pendingAttempt)} onChange={(event) => { setSourceNamespace(event.target.value); setConfirmed(false); }} /></label>}</details>}
        </section>}

        {step === "review" && preview && <section aria-labelledby="crm-import-review-step" className="space-y-4">
          <div><h3 id="crm-import-review-step" className="text-lg font-bold text-slate-900">Revise os registros</h3><p className="mt-1 text-sm text-slate-600">A prévia veio do servidor. Registros com erro continuam bloqueados até você corrigir o arquivo.</p></div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5"><SummaryCard label="Criar" value={reviewSummary?.create ?? 0} /><SummaryCard label="Vincular" value={reviewSummary?.link ?? 0} /><SummaryCard label="Ignorar" value={reviewSummary?.skip ?? 0} /><SummaryCard label="Pendentes" value={reviewSummary?.pending ?? 0} /><SummaryCard label="Com erro" value={reviewSummary?.invalid ?? 0} tone="rose" /></div>
          <p className="text-xs text-slate-500">{preview.records.length} linhas · {preview.counts.valid} prontas · {preview.counts.reviewRequired} pendentes · {preview.counts.invalid} com erro</p>
          {reviewReadinessMessage(preview.counts.valid, reviewSummary?.pending ?? 0) && <p role="status" className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">{reviewReadinessMessage(preview.counts.valid, reviewSummary?.pending ?? 0)}</p>}
          <p className="text-xs text-slate-500">Criar novo adiciona ao CRM. Vincular existente usa um registro já cadastrado sem alterá-lo. Ignorar deixa o registro fora da importação.</p>

          {issues.length > 0 && <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3" aria-label="Problemas encontrados"><h4 className="text-sm font-bold text-amber-950">O que precisa de atenção</h4>{issues.map((issue, index) => <div key={index} className="text-xs text-amber-950"><p className="font-semibold">{issue.location}</p><p>{issue.message} {issue.guidance}</p></div>)}</div>}

          {mappedEntities.map((entity) => {
            const eligible = eligibleImportReviewRows(preview).length;
            return <div key={entity} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2.5"><p className="text-sm font-semibold text-slate-800">Ação em lote · {entityName[entity]} <span className="font-normal text-slate-500">({eligible} prontos)</span></p><div className="flex gap-2"><button type="button" disabled={!eligible || Boolean(pendingAttempt)} onClick={() => applyBulkChoice(entity, "CREATE")} className="min-h-9 rounded-lg border border-emerald-200 px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-40">Criar prontos</button><button type="button" disabled={!eligible || Boolean(pendingAttempt)} onClick={() => applyBulkChoice(entity, "SKIP")} className="min-h-9 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40">Ignorar prontos</button></div></div>;
          })}

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[760px] border-collapse text-left text-xs"><thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500"><tr><th scope="col" className="px-3 py-2.5">Linha</th><th scope="col" className="px-3 py-2.5">Situação</th><th scope="col" className="px-3 py-2.5">Detalhe</th>{mappedEntities.map((entity) => <th scope="col" key={entity} className="min-w-48 px-3 py-2.5">Ação · {entityName[entity]}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">{preview.records.map((record) => {
                const rowIssues = issues.filter((issue) => issue.location.startsWith(`Linha ${record.rowNumber}`));
                return <tr key={record.rowNumber} className={record.status === "INVALID" ? "bg-rose-50/50" : "bg-white"}><th scope="row" className="whitespace-nowrap px-3 py-3 font-semibold text-slate-700">{record.rowNumber}</th><td className="px-3 py-3"><span className={`rounded-full px-2 py-1 font-semibold ${record.status === "VALID" ? "bg-emerald-50 text-emerald-800" : record.status === "INVALID" ? "bg-rose-100 text-rose-800" : "bg-amber-50 text-amber-800"}`}>{localizedImportRecordStatus(record.status)}</span></td><td className="max-w-64 px-3 py-3 text-slate-600">{rowIssues.length ? rowIssues.map((issue) => <p key={`${issue.location}:${issue.message}`}>{issue.message} {issue.guidance}</p>) : record.status === "INVALID" ? "Corrija o arquivo e gere uma nova prévia." : record.status === "REVIEW_REQUIRED" ? "Confira as opções abaixo." : "Sem problemas encontrados."}</td>
                  {mappedEntities.map((entity) => {
                    const decision = decisions.find((item) => item.rowNumber === record.rowNumber && item.entity === entity);
                    const id = `${record.rowNumber}:${entity}`;
                    return <td key={entity} className="px-3 py-2.5">{record.status === "INVALID" ? <span className="text-slate-500">Corrija o arquivo</span> : <div className="space-y-1.5"><select aria-label={`Ação para ${entityName[entity]} na linha ${record.rowNumber}`} className={fieldClass} value={decision?.action || ""} disabled={Boolean(pendingAttempt)} onChange={(event) => { setDecisions((current) => updateImportChoice(current, record.rowNumber, entity, event.target.value as CrmImportAction | "", linkIds[id])); setConfirmed(false); }}><option value="">Escolha o que fazer</option><option value="CREATE">Criar novo · adicionar ao CRM</option><option value="LINK_EXISTING">Vincular existente · sem alterações</option><option value="SKIP">Ignorar · não importar</option></select>{decision?.action === "LINK_EXISTING" && <input aria-label={`ID existente para ${entityName[entity]} na linha ${record.rowNumber}`} className={fieldClass} placeholder="ID do registro existente" value={linkIds[id] || ""} disabled={Boolean(pendingAttempt)} onChange={(event) => { setLinkIds((current) => ({ ...current, [id]: event.target.value })); setConfirmed(false); }} />}</div>}</td>;
                  })}
                </tr>;
              })}</tbody>
            </table>
          </div>
          {executionBlockers.length > 0 && <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950"><p className="mb-1 font-bold">Ainda não é possível continuar</p>{executionBlockers.map((blocker) => <p key={blocker}>{blocker}</p>)}</div>}
        </section>}

        {step === "confirmation" && <section aria-labelledby="crm-import-confirmation-step" className="mx-auto max-w-2xl space-y-5">
          <div><h3 id="crm-import-confirmation-step" className="text-lg font-bold text-slate-900">Confirme a importação</h3><p className="mt-1 text-sm text-slate-600">Confira o resumo. Nada será gravado até você confirmar.</p></div>
          {preview && <div className="space-y-3 rounded-2xl border border-slate-200 p-4"><SummaryCard label="Arquivo" value={file?.name ?? "—"} /><SummaryCard label="Tipo principal" value={entityName[primaryEntity]} /><SummaryCard label="Aba" value={worksheet} /><div className="grid grid-cols-2 gap-2 sm:grid-cols-4"><SummaryCard label="Criar" value={reviewSummary?.create ?? 0} /><SummaryCard label="Vincular" value={reviewSummary?.link ?? 0} /><SummaryCard label="Ignorar" value={reviewSummary?.skip ?? 0} /><SummaryCard label="Linhas" value={preview.records.length} /></div></div>}
          {pendingAttempt && !result && <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">A resposta da execução não foi confirmada. A próxima tentativa reenviará exatamente os mesmos dados com a mesma chave de idempotência.</div>}
          {!pendingAttempt && !result && <label className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-sm text-slate-700"><input type="checkbox" className="mt-1 accent-emerald-600" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /><span>Confirmo que desejo gravar estes dados na organização selecionada. O servidor validará novamente arquivo, organização e permissões.</span></label>}
          {result && <div role="status" className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4"><div><h4 className="font-bold text-emerald-900">Importação confirmada pelo servidor</h4><p className="mt-1 text-sm text-emerald-800">{importResultSummary(result)}</p></div><ul aria-label="Resultados por linha" className="max-h-56 space-y-1 overflow-y-auto border-t border-emerald-200 pt-2 text-xs text-emerald-900">{result.outcomes.map((outcome, index) => <li key={`${outcome.rowNumber}:${outcome.entity}:${index}`} className="flex flex-wrap justify-between gap-x-3 gap-y-1"><span>Linha {outcome.rowNumber} · {entityName[outcome.entity]}</span><span className="font-semibold">{outcome.status === "CREATED" ? "Criado" : outcome.status === "REUSED" ? "Vinculado" : "Ignorado"}{outcome.recordId ? ` · ${outcome.recordId}` : ""}</span></li>)}</ul><p className="text-xs text-emerald-700">{result.replayed ? "Resultado recuperado com segurança." : "A API confirmou a execução."}</p></div>}
        </section>}
      </div>

      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-4 py-3 sm:px-6">
        <button type="button" onClick={() => setStep(importStepBefore(step))} disabled={step === "file" || busy || Boolean(pendingAttempt) || Boolean(result)} className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-slate-700 hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"><ArrowLeft size={16} />Voltar</button>
        <div className="flex flex-wrap justify-end gap-2">{step !== "confirmation" && <button type="button" onClick={() => void continueStep()} disabled={!canContinue || Boolean(pendingAttempt)} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#00a83e] px-4 text-sm font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45">{step === "columns" ? "Gerar prévia" : step === "review" ? "Continuar" : "Continuar para colunas"}<ArrowRight size={16} /></button>}{step === "confirmation" && !result && <button type="button" onClick={() => void execute(pendingAttempt || undefined)} disabled={busy || (!pendingAttempt && !canExecuteCrmImport(confirmed, executionBlockers))} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#00a83e] px-4 text-sm font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45"><CheckCircle2 size={16} />{pendingAttempt ? "Repetir a mesma tentativa" : "Confirmar e importar"}</button>}{result && <button type="button" onClick={handleClose} className="inline-flex min-h-10 items-center rounded-lg bg-[#00a83e] px-4 text-sm font-bold text-white hover:bg-emerald-700">Concluir</button>}</div>
      </footer>
    </section>
  </div>;
}

function SummaryCard({ label, value, tone = "slate" }: { label: string; value: string | number; tone?: "slate" | "rose" }) {
  return <div className={`min-w-0 rounded-lg px-3 py-2 ${tone === "rose" ? "bg-rose-50" : "bg-slate-50"}`}><p className={`text-[11px] font-semibold ${tone === "rose" ? "text-rose-700" : "text-slate-500"}`}>{label}</p><p className={`mt-0.5 truncate text-sm font-bold ${tone === "rose" ? "text-rose-800" : "text-slate-800"}`}>{value}</p></div>;
}
