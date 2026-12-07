import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Archive, LoaderCircle, Pencil, X } from "lucide-react";
import type { TeamMember } from "../../dashboard/team";
import { formatFullName } from "../../dashboard/user-name";
import type { CrmContact, CrmCustomer, CrmDealRecord, CrmFarm, CrmStage, CrmTag, createCrmClient } from "../../dashboard/crm/api";
import { formatCrmBrl, formatCrmBrlCompact, parseCrmBrl } from "../../dashboard/crm/money";
import { formatCrmDate, parseCrmDate } from "../../dashboard/crm/date";
import { selectDealCustomer } from "../../dashboard/crm/customer-selection";
import { loadAllCrmPages } from "../../dashboard/crm/customer-filter";
import { findExactCrmCustomerNames, normalizeCrmCustomerName } from "../../dashboard/crm/customer-name";
import { CRMMoneyInput } from "./CRMMoneyInput";
import { CRMPortal } from "./CRMPortal";
import { CRMTagPicker } from "./CRMTagPicker";
import { CRMTagChip } from "./CRMTagChip";
import { CRMCustomerCombobox } from "./CRMCustomerCombobox";
import { CRMDealInteractionsPanel } from "./CRMDealInteractionsPanel";
import { BRAZILIAN_STATES } from "../../dashboard/crm/brazilian-states";
import type { CrmDealModalMode } from "../../dashboard/crm/deal-modal-mode";
import { canArchiveDeal, canCloseDeal, canReopenLostDeal } from "../../dashboard/crm/deal-permissions";

type Row = Record<string, unknown>;
type Props = {
  record: CrmDealRecord; stages: CrmStage[]; customers: CrmCustomer[]; farms: CrmFarm[]; contacts: CrmContact[];
  tags: CrmTag[]; team: TeamMember[]; isOwner: boolean; membershipId: string; canManageTags: boolean; canManageCustomerRecords: boolean; canEdit: boolean;
  busy: boolean; saving: boolean; close: () => void;
  onCustomerChange: (id: string) => void; onSave: (body: Row, tagIds: string[]) => Promise<{ ok: boolean; error?: string; fieldsSaved?: boolean }>; onMove: (id: string) => Promise<boolean>;
  onCloseDeal: (body: Row) => Promise<boolean> | void; onReopen: (body: Row) => void; onCorrect: (body: Row) => void;
  onArchive: () => void; onTransfer: (id: string) => Promise<boolean>;
  onShare: () => void; onOpenCustomer?: (id: string) => void;
  client?: ReturnType<typeof createCrmClient>; onCustomerCreated?: (customer: CrmCustomer) => void; onFarmCreated?: (farm: CrmFarm) => void;
  onCreateTag?: (name: string) => Promise<CrmTag>;
  mode: CrmDealModalMode; onModeChange: (mode: CrmDealModalMode) => void;
};

const field = "min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00a83e] disabled:opacity-50";
const primary = "min-h-10 rounded-xl bg-[#00a83e] px-4 py-2 text-sm font-semibold text-white hover:bg-[#008a33] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00a83e] disabled:opacity-50";
const secondary = "min-h-10 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00a83e] disabled:opacity-50";
const caption = "mb-1 block text-xs font-semibold text-slate-600";
const priorityLabel: Record<string, string> = { LOW: "Baixa", NORMAL: "Normal", HIGH: "Alta", URGENT: "Urgente" };
const outcomeLabel: Record<string, string> = { OPEN: "Em aberto", WON: "Ganho", LOST: "Perdido" };
function dateLabel(date: string | null) {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return "Não informada";
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}

function closeAmountPreview(value: string) {
  try { return formatCrmBrlCompact(value ? parseCrmBrl(value) : null) || (value ? "Confira o valor" : "Informe abaixo"); }
  catch { return "Confira o valor"; }
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="rounded-xl border border-slate-100 bg-slate-50 p-3"><dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</dt><dd className="mt-1 text-sm font-semibold text-slate-800">{children}</dd></div>;
}

export function CRMServerDealDetailModal({ record, stages, customers, farms, contacts, tags, team, isOwner, membershipId, canManageTags, canManageCustomerRecords, canEdit, busy, saving, close, onCustomerChange, onSave, onMove, onCloseDeal, onReopen, onCorrect, onArchive, onTransfer, onShare, onOpenCustomer, client, onCustomerCreated, onFarmCreated, onCreateTag, mode, onModeChange }: Props) {
  const reduceMotion = useReducedMotion();
  const deal = record.deal;
  const editing = mode === "edit";
  const preserveAmountPrecision = (deal.estimatedAmount?.split(".")[1]?.length ?? 0) > 2;
  const editableAmount = preserveAmountPrecision ? formatCrmBrl(deal.estimatedAmount) : formatCrmBrlCompact(deal.estimatedAmount);
  const [detailPanel, setDetailPanel] = useState<"history" | "action-form" | null>(null);
  const [historyPanelOpened, setHistoryPanelOpened] = useState(false);
  const [interactionFormOpen, setInteractionFormOpen] = useState(false);
  const [commercialAction, setCommercialAction] = useState<"stage" | "close" | "reopen" | "correct" | "transfer" | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState(deal.customerId ?? "");
  const [selectedFarmId, setSelectedFarmId] = useState(deal.farmId ?? "");
  const [selectedStageId, setSelectedStageId] = useState(deal.stageId);
  const [selectedOwnerId, setSelectedOwnerId] = useState(deal.ownerMembershipId);
  const [tagIds, setTagIds] = useState<string[]>((record.tags ?? []).map((tag) => tag.id));
  const [amountError, setAmountError] = useState("");
  const [probabilityOverride, setProbabilityOverride] = useState(deal.probabilityOverride == null ? "" : String(deal.probabilityOverride));
  const [probabilityError, setProbabilityError] = useState("");
  const [amount, setAmount] = useState(editableAmount);
  const [amountChanged, setAmountChanged] = useState(false);
  const [dateText, setDateText] = useState(formatCrmDate(deal.expectedCloseOn));
  const [title, setTitle] = useState(deal.title);
  const [notes, setNotes] = useState(deal.notes ?? "");
  const [notesError, setNotesError] = useState("");
  const [priority, setPriority] = useState<CrmDealRecord["deal"]["priority"]>(deal.priority);
  const [dateError, setDateError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [closeOutcome, setCloseOutcome] = useState<"WON" | "LOST">("WON");
  const [closeAmount, setCloseAmount] = useState("");
  const [closeAmountError, setCloseAmountError] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerResults, setCustomerResults] = useState<CrmCustomer[]>([]);
  const [customerCursor, setCustomerCursor] = useState<string | null>(null);
  const [loadingCustomers, setLoadingCustomers] = useState(false);
  const [quickForm, setQuickForm] = useState<"customer" | "farm" | "editFarm" | null>(null);
  const [quickName, setQuickName] = useState("");
  const [quickMunicipality, setQuickMunicipality] = useState("");
  const [quickState, setQuickState] = useState("");
  const [quickError, setQuickError] = useState("");
  const [quickBusy, setQuickBusy] = useState(false);
  const [farmNotice, setFarmNotice] = useState("");
  const customerRequest = useRef(0);
  const draftDealId = useRef(deal.id);
  const quickCustomerCreateKeys = useRef(new Map<string, string>());
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const saveLock = useRef(false);
  const explicitSaveRequested = useRef(false);
  const interactionDraft = useRef({ open: false, dirty: false, retryPending: false });
  const updateInteractionDraft = useCallback((state: { open: boolean; dirty: boolean; retryPending: boolean }) => {
    interactionDraft.current = state;
    setInteractionFormOpen(state.open);
  }, []);
  const canDismissInteractionDraft = () => {
    if (interactionDraft.current.retryPending) {
      window.alert("Há uma tentativa de registro sem confirmação. Tente novamente com a mesma chave antes de fechar.");
      return false;
    }
    if (interactionDraft.current.dirty && !window.confirm("Descartar a interação não salva?")) return false;
    interactionDraft.current = { open: false, dirty: false, retryPending: false };
    return true;
  };
  const closeModal = () => {
    if (!canDismissInteractionDraft()) return;
    close();
  };
  const currentActions = useRef({ busy, close: closeModal, editing, onModeChange });
  currentActions.current = { busy: busy || saving, close: closeModal, editing, onModeChange };

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !currentActions.current.busy) { currentActions.current.editing ? currentActions.current.onModeChange("view") : currentActions.current.close(); }
      if (event.key !== "Tab") return;
      const items = dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled])');
      if (!items?.length) return;
      if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items[items.length - 1]?.focus(); }
      if (!event.shiftKey && document.activeElement === items[items.length - 1]) { event.preventDefault(); items[0]?.focus(); }
    };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); previous?.focus(); };
  }, []);

  useEffect(() => {
    if (editing) titleRef.current?.focus();
  }, [editing, deal.id]);

  useEffect(() => {
    const dealChanged = draftDealId.current !== deal.id;
    if (editing && !dealChanged) return;
    draftDealId.current = deal.id;
    setTagIds((record.tags ?? []).map((tag) => tag.id));
    setAmount(editableAmount);
    setAmountChanged(false);
    setDateText(formatCrmDate(deal.expectedCloseOn));
    setTitle(deal.title);
    setNotes(deal.notes ?? "");
    setNotesError("");
    setPriority(deal.priority);
    setSelectedCustomerId(deal.customerId ?? "");
    setSelectedFarmId(deal.farmId ?? "");
    setSelectedStageId(deal.stageId);
    setSelectedOwnerId(deal.ownerMembershipId);
    setProbabilityOverride(deal.probabilityOverride == null ? "" : String(deal.probabilityOverride));
    setCustomerSearch("");
    setCustomerResults([]);
    setCustomerCursor(null);
    setQuickForm(null);
    setQuickName("");
    setQuickError("");
    setFarmNotice("");
  }, [deal.id, deal.version, editing]);

  useEffect(() => {
    if (!editing || !client) return;
    const request = ++customerRequest.current;
    setLoadingCustomers(true);
    const timer = window.setTimeout(() => void client.listCustomers({ limit: 100, ...(customerSearch.trim() ? { q: customerSearch.trim() } : {}) }).then((page) => {
      if (request === customerRequest.current) { setCustomerResults(page.items); setCustomerCursor(page.nextCursor); }
    }).catch((cause) => { if (request === customerRequest.current) setQuickError(cause instanceof Error ? cause.message : "Não foi possível buscar clientes."); }).finally(() => { if (request === customerRequest.current) setLoadingCustomers(false); }), 180);
    return () => { window.clearTimeout(timer); if (request === customerRequest.current) { customerRequest.current++; setLoadingCustomers(false); } };
  }, [editing, client, customerSearch]);

  const createLinkedRecord = async () => {
    if (!client || quickBusy) return;
    setQuickBusy(true); setQuickError("");
    try {
      if (quickForm === "customer") {
        const displayName = quickName.trim().replace(/\s+/g, " ");
        const key = normalizeCrmCustomerName(displayName);
        let idempotencyKey = quickCustomerCreateKeys.current.get(key);
        if (!idempotencyKey) {
          const candidates = await loadAllCrmPages((cursor) => client.listCustomers({ limit: 100, q: displayName, ...(cursor ? { cursor } : {}) }));
          if (findExactCrmCustomerNames(displayName, candidates).length && !window.confirm(`Já existe cliente chamado “${displayName}”. Deseja cadastrar outro cliente homônimo?`)) throw new Error("Cadastro cancelado. Pesquise e selecione o cliente existente.");
          idempotencyKey = globalThis.crypto.randomUUID();
          quickCustomerCreateKeys.current.set(key, idempotencyKey);
        }
        const created = await client.createCustomer({ displayName, personKind: null }, idempotencyKey);
        quickCustomerCreateKeys.current.delete(key);
        onCustomerCreated?.(created);
        setCustomerResults((old) => [created, ...old]);
        const selection = selectDealCustomer(selectedCustomerId, selectedFarmId, created.id);
        setSelectedCustomerId(selection.customerId); setSelectedFarmId(selection.farmId);
        setCustomerSearch("");
        setFarmNotice(selection.needsFarmSelection ? "A propriedade anterior não pertence ao novo cliente. Selecione outra propriedade." : "");
        onCustomerChange(created.id);
      } else if (quickForm === "farm" && selectedCustomerId) {
        const created = await client.createFarm(selectedCustomerId, { name: quickName.trim(), municipality: quickMunicipality.trim() || null, state: quickState || null });
        if (created.customerId !== selectedCustomerId) throw new Error("A fazenda retornada não pertence ao cliente selecionado.");
        onFarmCreated?.(created); setSelectedFarmId(created.id);
      } else if (quickForm === "editFarm" && selectedFarmId) {
        const currentFarm = farms.find((farm) => farm.id === selectedFarmId && farm.customerId === selectedCustomerId);
        if (!currentFarm) throw new Error("A fazenda selecionada não está vinculada ao cliente atual.");
        const updated = await client.patchFarm(currentFarm.id, { expectedVersion: currentFarm.version, name: quickName.trim(), municipality: quickMunicipality.trim() || null, state: quickState || null });
        if (updated.customerId !== selectedCustomerId) throw new Error("A fazenda retornada não pertence ao cliente selecionado.");
        onFarmCreated?.(updated);
      }
      setQuickForm(null); setQuickName(""); setQuickMunicipality(""); setQuickState("");
    } catch (cause) { setQuickError(cause instanceof Error ? cause.message : "Não foi possível cadastrar."); }
    finally { setQuickBusy(false); }
  };

  const submitEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const explicit = explicitSaveRequested.current;
    explicitSaveRequested.current = false;
    if (!explicit || saveLock.current || saving || busy) {
      crmEditDebug("submit-ignored", { dealId: deal.id, submitterId: submitter instanceof HTMLElement ? submitter.id || null : null, explicit });
      return;
    }
    crmEditDebug("submit-start", { dealId: deal.id, submitterId: submitter instanceof HTMLElement ? submitter.id || null : null });
    let estimatedAmount: string | null;
    let expectedCloseOn: string | null;
    try { estimatedAmount = amountChanged ? parseCrmBrl(amount) : deal.estimatedAmount; setAmountError(""); }
    catch (cause) { setAmountError(cause instanceof Error ? cause.message : "Valor inválido."); return; }
    try { expectedCloseOn = parseCrmDate(dateText); setDateError(""); }
    catch (cause) { setDateError(cause instanceof Error ? cause.message : "Data inválida."); return; }
    if (probabilityOverride && (!/^\d{1,3}$/.test(probabilityOverride) || Number(probabilityOverride) < 0 || Number(probabilityOverride) > 100)) { setProbabilityError("Informe uma probabilidade inteira entre 0 e 100."); return; }
    if (notes.length > 10_000) { setNotesError("Use até 10.000 caracteres."); return; }
    setNotesError("");
    setProbabilityError("");
    if (selectedFarmId && !farms.some((farm) => farm.id === selectedFarmId && farm.customerId === selectedCustomerId)) { setFarmNotice("Selecione uma propriedade vinculada ao cliente escolhido."); return; }
    saveLock.current = true;
    setSaveError("");
    try {
      const changes: Row = { title: title.trim(), estimatedAmount, customerId: selectedCustomerId || null, farmId: selectedFarmId || null, priority, probabilityOverride: probabilityOverride ? Number(probabilityOverride) : null, expectedCloseOn };
      if (notes !== (deal.notes ?? "")) changes.notes = notes.trim() ? notes : null;
      const result = await onSave(changes, tagIds);
      if (result.ok) onModeChange("view");
      else setSaveError(result.error ?? "Não foi possível salvar as alterações. Tente novamente.");
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : "Não foi possível salvar as alterações. Tente novamente.");
    } finally { saveLock.current = false; crmEditDebug("submit-finished", { dealId: deal.id }); }
  };

  const changeStage = async (stageId: string) => {
    setSelectedStageId(stageId);
    const saved = await onMove(stageId);
    if (!saved) setSelectedStageId(deal.stageId);
    else setDetailPanel(null);
  };

  const changeOwner = async () => {
    if (!isOwner || !selectedOwnerId || selectedOwnerId === deal.ownerMembershipId) return;
    await onTransfer(selectedOwnerId);
  };

  const owner = team.find((member) => member.membershipId === deal.ownerMembershipId)?.name ?? "Consultor não disponível";
  const selectedCustomer = customers.find((customer) => customer.id === selectedCustomerId) ?? (record.customer?.id === selectedCustomerId ? record.customer : null);
  const selectedFarm = farms.find((farm) => farm.id === selectedFarmId && farm.customerId === selectedCustomerId) ?? null;
  const probability = deal.probabilityOverride ?? record.stage.defaultProbability;
  const phone = contacts.find((contact) => contact.phoneE164)?.phoneE164;
  const mayClose = canCloseDeal(deal, isOwner, membershipId);
  const mayArchive = canArchiveDeal(deal, isOwner, membershipId);
  const showHistory = () => { setHistoryPanelOpened(true); setDetailPanel("history"); };
  const showAction = (action: NonNullable<typeof commercialAction>) => { setCommercialAction(action); setDetailPanel("action-form"); };

  return <CRMPortal><div className="crm-modal-backdrop fixed inset-0 z-[var(--layer-modal)] flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-[2px] sm:p-5">
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="crm-deal-modal-title" className={`crm-modal-panel flex max-h-[calc(100dvh-1.5rem)] w-full flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-2xl transition-[max-width] duration-200 motion-reduce:transition-none sm:max-h-[calc(100dvh-2.5rem)] ${editing ? quickForm ? "max-w-[min(1200px,calc(100vw-2rem))]" : "max-w-[min(1000px,calc(100vw-2rem))]" : detailPanel ? "max-w-7xl" : "max-w-4xl"}`}>
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 p-4 sm:px-6 sm:py-5"><div><p className="text-xs font-bold uppercase tracking-wide text-emerald-700">{outcomeLabel[deal.outcome]} · {record.stage.name}</p><h2 id="crm-deal-modal-title" className="mt-1 text-xl font-bold text-slate-900">{editing ? "Editar oportunidade" : deal.title}</h2></div><button ref={closeRef} type="button" className={secondary} aria-label="Fechar detalhes" onClick={closeModal} disabled={busy || saving}><X size={17} /></button></header>
      <div className="flex min-h-0 flex-1 flex-col gap-0 overflow-hidden xl:flex-row">
      <section className={`min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6 ${detailPanel && !editing ? "hidden lg:block" : ""}`} aria-label="Informações do negócio">
        {!editing ? <>
          <div className="space-y-6">
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Fact label="Valor estimado">{deal.estimatedAmount ? formatCrmBrlCompact(deal.estimatedAmount) || "Valor indisponível" : "Não informado"}</Fact>
            <Fact label="Estado e fase">{outcomeLabel[deal.outcome]} · {record.stage.name}</Fact>
            <Fact label="Probabilidade">{probability == null ? "Não informada" : `${probability}%`}</Fact>
            <Fact label="Prioridade">{priorityLabel[deal.priority] ?? deal.priority}</Fact>
            <Fact label="Cliente">{record.customer?.displayName ?? "Não vinculado"}{record.customer?.archivedAt && <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">Arquivado</span>}{phone && <span className="block text-xs font-normal text-slate-500">{phone}</span>}{record.customer && <button type="button" className="mt-2 block text-xs font-semibold text-emerald-700 underline" onClick={() => onOpenCustomer?.(record.customer!.id)}>Ver cadastro do cliente</button>}</Fact>
            <Fact label="Fazenda / propriedade">{record.farm ? `${record.farm.name}${record.farm.municipality ? ` · ${record.farm.municipality}` : ""}${record.farm.state ? ` / ${record.farm.state}` : ""}` : "Não vinculada"}</Fact>
            <Fact label="Consultor responsável">{owner}</Fact>
            <Fact label="Previsão de fechamento">{dateLabel(deal.expectedCloseOn)}</Fact>
            {deal.outcome === "WON" && <Fact label="Valor comercial final">{deal.actualAmount ? formatCrmBrlCompact(deal.actualAmount) || "Valor indisponível" : "Não informado"}</Fact>}
            {deal.outcome === "LOST" && deal.lostReason && <Fact label="Motivo da perda">{deal.lostReason}</Fact>}
          </dl>
          <section aria-labelledby="crm-deal-notes-heading" className="min-w-0"><h3 id="crm-deal-notes-heading" className="mb-2 text-sm font-bold text-slate-800">Observações da oportunidade</h3><div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-sm leading-6 text-slate-700">{deal.notes?.trim() ? <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{deal.notes}</p> : <p className="text-slate-500">Nenhuma observação cadastrada.</p>}</div></section>
          <section><h3 className="mb-2 text-sm font-bold text-slate-800">Tags</h3><div className="flex flex-wrap gap-2">{(record.tags ?? []).map((tag) => <CRMTagChip key={tag.id} tag={tag} className="px-2.5 py-1 text-xs" />)}{!record.tags?.length && <span className="text-xs text-slate-500">Nenhuma tag vinculada.</span>}</div></section>
          </div>
          <nav aria-label="Ações da oportunidade" className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
            <button type="button" className={secondary + " flex-1 sm:flex-none"} onClick={showHistory}>Histórico de interações</button>
            {mayClose && <>
              <button type="button" className={secondary + " flex-1 sm:flex-none"} onClick={() => showAction("stage")}>Alterar fase</button>
              <button type="button" className={secondary + " flex-1 sm:flex-none"} onClick={() => showAction("close")}>Registrar fechamento</button>
            </>}
            {isOwner && !deal.archivedAt && <button type="button" className={secondary + " flex-1 sm:flex-none"} onClick={() => showAction("transfer")}>Transferir responsável</button>}
            {canReopenLostDeal(deal, isOwner) && <button type="button" className={secondary + " flex-1 sm:flex-none"} onClick={() => showAction("reopen")}>Reabrir oportunidade</button>}
            {deal.outcome === "WON" && isOwner && !deal.archivedAt && <button type="button" className={secondary + " flex-1 sm:flex-none"} onClick={() => showAction("correct")}>Corrigir valor ganho</button>}
          </nav>
        </> : <form id="crm-edit-deal" onSubmit={submitEdit} onKeyDown={(event) => { if (event.key === "Enter" && !event.defaultPrevented && event.target instanceof HTMLInputElement) event.preventDefault(); }} className="grid min-w-0 gap-5 lg:grid-cols-2">
          <section className="lg:col-span-2"><h3 className="mb-3 border-b border-slate-200 pb-2 text-sm font-bold text-slate-800">Informações principais</h3><label className={caption} htmlFor="crm-edit-title">Título da oportunidade *</label><input ref={titleRef} id="crm-edit-title" name="title" required maxLength={240} value={title} onChange={(event) => setTitle(event.target.value)} className={field} /></section>
          <section className="min-w-0">
            <h3 className="mb-3 text-sm font-semibold text-slate-800">Cliente e propriedade</h3>
            <p className="mb-3 text-xs text-slate-500">Trocar o cliente vinculado a este negócio não altera o cadastro do cliente.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <CRMCustomerCombobox id="crm-edit-customer" label="Cliente" query={customerSearch} selectedCustomer={selectedCustomer} customers={customerResults} loading={loadingCustomers} error={quickError} canCreate={canManageCustomerRecords && Boolean(client)} disabled={busy || saving || quickBusy} onQueryChange={(value) => { customerRequest.current++; setCustomerSearch(value); setCustomerResults([]); setCustomerCursor(null); setQuickError(""); }} onSelect={(customer) => { const nextCustomerId = customer?.id ?? ""; const selection = selectDealCustomer(selectedCustomerId, selectedFarmId, nextCustomerId); setSelectedCustomerId(selection.customerId); setSelectedFarmId(selection.farmId); setCustomerSearch(""); setFarmNotice(selection.needsFarmSelection ? "A propriedade anterior não pertence ao novo cliente. Selecione outra propriedade." : ""); onCustomerChange(nextCustomerId); }} onCreate={(name) => { setQuickForm("customer"); setQuickName(name); setQuickError(""); }} />
                 {customerCursor && <button type="button" className="mt-2 text-xs font-semibold text-emerald-700 underline" onClick={() => { if (!client) return; const request = customerRequest.current; void client.listCustomers({ limit: 100, cursor: customerCursor, ...(customerSearch.trim() ? { q: customerSearch.trim() } : {}) }).then((page) => { if (request === customerRequest.current) { setCustomerResults((old) => [...old, ...page.items]); setCustomerCursor(page.nextCursor); } }).catch((cause) => { if (request === customerRequest.current) setQuickError(cause instanceof Error ? cause.message : "Não foi possível buscar clientes."); }); }}>Carregar mais clientes</button>}
              </div>
              <div>
                <label className={caption} htmlFor="crm-edit-farm">Fazenda</label>
                <select id="crm-edit-farm" className={field} value={selectedFarmId} disabled={!selectedCustomerId} onChange={(event) => { setSelectedFarmId(event.target.value); setFarmNotice(""); }}><option value="">Sem fazenda</option>{farms.filter((farm) => farm.customerId === selectedCustomerId).map((farm) => <option key={farm.id} value={farm.id}>{farm.name}</option>)}</select>
                {farmNotice && <p role="status" className="mt-2 text-xs text-amber-700">{farmNotice}</p>}
                {selectedFarm && canManageCustomerRecords && <button type="button" className="mt-2 mr-3 text-xs font-semibold text-emerald-700 underline" onClick={() => { setQuickForm("editFarm"); setQuickName(selectedFarm.name); setQuickMunicipality(selectedFarm.municipality ?? ""); setQuickState(selectedFarm.state ?? ""); setQuickError(""); }}>Editar fazenda</button>}
                {canManageCustomerRecords && client && selectedCustomerId && <button type="button" className="mt-2 text-xs font-semibold text-emerald-700 underline" onClick={() => { setQuickForm("farm"); setQuickName(""); setQuickMunicipality(""); setQuickState(""); setQuickError(""); }}>+ Criar nova fazenda</button>}
              </div>
            </div>
            {quickError && <p role="alert" className="mt-2 text-xs text-rose-700">{quickError}</p>}
          </section>
          <section className="min-w-0">
            <h3 className="mb-3 text-sm font-semibold text-slate-800">Dados comerciais</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label className={caption} htmlFor="crm-edit-amount">Valor estimado</label><CRMMoneyInput id="crm-edit-amount" className={field} value={amount} preservePrecision={preserveAmountPrecision} onValueChange={(value) => { setAmount(value); setAmountChanged(true); setAmountError(""); }} aria-invalid={Boolean(amountError)} />{amountError && <p role="alert" className="mt-1 text-xs text-rose-700">{amountError}</p>}</div>
              <div><label className={caption} htmlFor="crm-edit-priority">Prioridade</label><select id="crm-edit-priority" name="priority" value={priority} onChange={(event) => setPriority(event.target.value as CrmDealRecord["deal"]["priority"])} className={field}>{Object.entries(priorityLabel).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></div>
              <div className="sm:col-span-2"><label className={caption} htmlFor="crm-edit-date">Previsão de fechamento</label><input id="crm-edit-date" type="date" value={dateText ? dateText.split("/").reverse().join("-") : ""} onChange={(event) => { setDateText(formatCrmDate(event.target.value)); setDateError(""); }} className={field} aria-invalid={Boolean(dateError)} />{dateError && <p role="alert" className="mt-1 text-xs text-rose-700">{dateError}</p>}</div>
              <div className="min-w-0"><label className={caption} htmlFor="crm-edit-stage">Etapa do pipeline</label><select id="crm-edit-stage" className={field} value={selectedStageId} disabled={busy} onChange={(event) => void changeStage(event.target.value)}>{stages.map((stage) => <option key={stage.id} value={stage.id}>{stage.name}</option>)}</select><p className="mt-1 text-[11px] leading-4 text-slate-500">A etapa é atualizada separadamente.</p></div>
              <div className="min-w-0"><div className="flex min-h-8 flex-wrap items-center justify-between gap-x-2 gap-y-1"><label className={caption} htmlFor="crm-edit-probability">Probabilidade ({probabilityOverride !== "" ? `${probabilityOverride}%` : record.stage.defaultProbability == null ? "Não informada" : `${record.stage.defaultProbability}% · padrão da etapa`})</label>{probabilityOverride !== "" && <button type="button" className="text-[11px] font-semibold text-emerald-700 hover:underline" onClick={() => { setProbabilityOverride(""); setProbabilityError(""); }}>{record.stage.defaultProbability == null ? "Limpar" : "Usar padrão"}</button>}</div><input id="crm-edit-probability" name="probabilityOverride" type="range" min={0} max={100} step={1} value={probabilityOverride === "" ? record.stage.defaultProbability ?? 0 : Number(probabilityOverride)} onChange={(event) => { setProbabilityOverride(event.target.value); setProbabilityError(""); }} className="crm-probability-slider h-5 w-full cursor-pointer" style={{ "--range-progress": `${probabilityOverride === "" ? record.stage.defaultProbability ?? 0 : Number(probabilityOverride)}%` } as CSSProperties} aria-valuetext={probabilityOverride !== "" ? `${probabilityOverride}%` : record.stage.defaultProbability == null ? "Não informada; ajuste para definir" : `${record.stage.defaultProbability}% padrão da etapa`} aria-invalid={Boolean(probabilityError)} /><div className="flex justify-between text-[10px] text-slate-400"><span>0%</span><span>100%</span></div>{probabilityError && <p role="alert" className="mt-1 text-xs text-rose-700">{probabilityError}</p>}</div>
            </div>
            {isOwner && <div className="mt-4 border-t border-slate-100 pt-3"><label className={caption} htmlFor="crm-edit-owner">Consultor responsável</label><div className="flex gap-2"><select id="crm-edit-owner" className={field} value={selectedOwnerId} disabled={busy} onChange={(event) => setSelectedOwnerId(event.target.value)}>{team.map((member) => <option key={member.membershipId} value={member.membershipId}>{formatFullName(member.name)}</option>)}</select><button type="button" className={secondary} disabled={busy || selectedOwnerId === deal.ownerMembershipId} onClick={() => void changeOwner()}>Salvar</button></div><p className="mt-1 text-[11px] text-slate-500">A responsabilidade usa uma operação autorizada separada.</p></div>}
          </section>
          <section className="lg:col-span-2"><h3 className="mb-3 border-b border-slate-200 pb-2 text-sm font-bold text-slate-800">Tags</h3><CRMTagPicker id="crm-edit-tags" tags={tags} selectedIds={tagIds} onChange={(ids) => { setTagIds(ids); setSaveError(""); }} canCreate={canManageTags} onCreate={onCreateTag} disabled={busy || saving} /></section>
          <section className="min-w-0 lg:col-span-2"><label className={caption} htmlFor="crm-edit-notes">Observações da oportunidade<textarea id="crm-edit-notes" rows={4} maxLength={10_000} className={field + " resize-y whitespace-pre-wrap"} value={notes} onChange={(event) => { setNotes(event.target.value); setNotesError(""); setSaveError(""); }} disabled={busy || saving} aria-invalid={Boolean(notesError)} aria-describedby="crm-edit-notes-help" /></label><div id="crm-edit-notes-help" className="mt-1 flex justify-between gap-2 text-[11px] text-slate-500"><span>Informações gerais sobre esta oportunidade.</span><span>{notes.length.toLocaleString("pt-BR")}/10.000</span></div>{notesError && <p role="alert" className="mt-1 text-xs text-rose-700">{notesError}</p>}</section>
          {saveError && <p role="alert" className="lg:col-span-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{saveError}</p>}
         </form>}
       </section>
       <AnimatePresence initial={false}>{editing && quickForm && <motion.aside key={quickForm} aria-label={quickForm === "customer" ? "Cadastrar cliente" : quickForm === "editFarm" ? "Editar fazenda" : "Cadastrar fazenda"} initial={reduceMotion ? false : { opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={reduceMotion ? undefined : { opacity: 0, x: 16 }} transition={{ duration: reduceMotion ? 0 : 0.18, ease: "easeOut" }} className="flex min-h-0 w-full shrink-0 flex-col border-t border-slate-200 bg-slate-50/70 xl:w-[22rem] xl:border-l xl:border-t-0">
         <header className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3"><div><h3 className="text-sm font-bold text-slate-900">{quickForm === "customer" ? "Novo cliente" : quickForm === "editFarm" ? "Editar fazenda" : "Nova fazenda"}</h3><p className="mt-0.5 text-xs text-slate-500">{quickForm === "customer" ? "Cadastro para vincular ao negócio" : selectedCustomer?.displayName ?? "Cliente"}</p></div><button type="button" aria-label="Fechar painel relacionado" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" onClick={() => setQuickForm(null)}><X size={15} /></button></header>
         <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4"><label className={caption} htmlFor="crm-related-name">{quickForm === "customer" ? "Nome do cliente" : "Nome da fazenda"}<input id="crm-related-name" className={field} value={quickName} onChange={(event) => setQuickName(event.target.value)} disabled={quickBusy} /></label>{quickForm !== "customer" && <><label className={caption} htmlFor="crm-farm-municipality">Município (opcional)<input id="crm-farm-municipality" className={field} value={quickMunicipality} onChange={(event) => setQuickMunicipality(event.target.value)} disabled={quickBusy} /></label><label className={caption} htmlFor="crm-farm-state">UF (opcional)<select id="crm-farm-state" className={field} value={quickState} onChange={(event) => setQuickState(event.target.value)} disabled={quickBusy}><option value="">Selecione a UF</option>{BRAZILIAN_STATES.map(([code, name]) => <option key={code} value={code}>{code} — {name}</option>)}</select></label></>}{quickError && <p role="alert" className="text-xs text-rose-700">{quickError}</p>}</div>
         <footer className="flex shrink-0 justify-end gap-2 border-t border-slate-200 bg-white p-3"><button type="button" className={secondary} disabled={quickBusy} onClick={() => setQuickForm(null)}>Cancelar</button><button type="button" className={primary} disabled={quickBusy || !quickName.trim()} onClick={() => void createLinkedRecord()}>{quickBusy ? <LoaderCircle size={15} className="mr-1 inline animate-spin" /> : null}{quickForm === "editFarm" ? "Salvar fazenda" : quickForm === "customer" ? "Cadastrar cliente" : "Cadastrar e selecionar"}</button></footer>
       </motion.aside>}</AnimatePresence>
       {!editing && (detailPanel || historyPanelOpened) && <aside aria-label={detailPanel === "action-form" ? "Formulário da ação comercial" : "Histórico de interações"} className={`${detailPanel ? "flex" : "hidden"} min-h-0 w-full shrink-0 flex-col border-t border-slate-100 bg-slate-50/50 lg:border-l lg:border-t-0 lg:w-[28rem] xl:w-[32rem]`}>
        <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-100 bg-white px-3 py-2.5 sm:px-4"><h3 className="min-w-0 flex-1 truncate text-sm font-bold text-slate-900">{detailPanel === "history" ? "Histórico de interações" : commercialAction === "stage" ? "Alterar fase" : commercialAction === "close" ? "Registrar fechamento" : commercialAction === "transfer" ? "Transferir responsável" : commercialAction === "reopen" ? "Reabrir oportunidade" : "Corrigir valor ganho"}</h3><button type="button" className={secondary + " min-h-9 px-2.5 py-1.5 text-xs lg:hidden"} onClick={() => setDetailPanel(null)}>Voltar</button><button type="button" aria-label="Fechar painel" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00a83e]" onClick={() => setDetailPanel(null)}><X size={15} /></button></header>
        <div className="min-h-0 flex-1 overflow-y-auto p-4"><AnimatePresence mode="wait" initial={false}>
          {historyPanelOpened && <motion.div key="history" hidden={detailPanel !== "history"} initial={reduceMotion ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={reduceMotion ? undefined : { opacity: 0, y: -3 }} transition={{ duration: reduceMotion ? 0 : 0.18, ease: "easeOut" }} className="space-y-3">
            {client ? <CRMDealInteractionsPanel key={`${deal.organizationId}:${deal.id}`} client={client} dealId={deal.id} archived={Boolean(deal.archivedAt)} canCreate={canEdit} onDraftStateChange={updateInteractionDraft} /> : <p role="status" className="text-sm text-slate-600">Histórico de interações indisponível.</p>}
          </motion.div>}
          {detailPanel === "action-form" && <motion.div key={`action-${commercialAction}`} initial={reduceMotion ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={reduceMotion ? undefined : { opacity: 0, y: -3 }} transition={{ duration: reduceMotion ? 0 : 0.18, ease: "easeOut" }} className="space-y-3"><>
            {commercialAction === "stage" && <div className="space-y-2"><label className={caption} htmlFor="crm-move-stage">Nova etapa</label><select id="crm-move-stage" aria-label={`Mover ${deal.title} de etapa`} className={field} value={selectedStageId} disabled={busy} onChange={(event) => void changeStage(event.target.value)}>{stages.map((stage) => <option key={stage.id} value={stage.id}>{stage.name}</option>)}</select></div>}
            {commercialAction === "close" && <form onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); const submit = async () => { if (closeOutcome === "LOST") { const saved = await onCloseDeal({ outcome: "LOST", lostReason: String(data.get("lostReason") || "").trim() }); if (saved) { setDetailPanel(null); setCommercialAction(null); } return; } try { const actualAmount = parseCrmBrl(closeAmount); if (!actualAmount) throw new Error("Informe o valor final da venda."); setCloseAmountError(""); const saved = await onCloseDeal({ outcome: "WON", actualAmount }); if (saved) { setDetailPanel(null); setCommercialAction(null); } } catch (cause) { setCloseAmountError(cause instanceof Error ? cause.message : "Valor inválido."); } }; void submit(); }} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3"><h4 className="text-xs font-bold">Fechamento comercial</h4><div className="grid gap-2 sm:grid-cols-2"><div className="rounded-lg bg-slate-50 px-3 py-2"><span className="block text-[11px] font-semibold text-slate-500">Valor estimado</span><span className="text-sm font-bold text-slate-800">{formatCrmBrlCompact(deal.estimatedAmount) || "Não informado"}</span></div>{closeOutcome === "WON" && <div className="rounded-lg bg-emerald-50 px-3 py-2"><span className="block text-[11px] font-semibold text-emerald-700">Valor efetivo da venda</span><span className="text-sm font-bold text-emerald-900">{closeAmountPreview(closeAmount)}</span></div>}</div><label className={caption} htmlFor="crm-close-outcome">Resultado<select id="crm-close-outcome" aria-label="Resultado do fechamento" className={field + " mt-1"} value={closeOutcome} onChange={(event) => setCloseOutcome(event.target.value as "WON" | "LOST")}><option value="WON">Ganho</option><option value="LOST">Perdido</option></select></label>{closeOutcome === "WON" ? <div><label className={caption} htmlFor="crm-close-actual-amount">Valor efetivo da venda</label><input id="crm-close-actual-amount" name="actualAmount" required inputMode="decimal" className={field} placeholder="Ex.: 125.000,00" value={closeAmount} onChange={(event) => { setCloseAmount(event.target.value); setCloseAmountError(""); }} aria-invalid={Boolean(closeAmountError)} />{closeAmountError && <p role="alert" className="mt-1 text-xs text-rose-700">{closeAmountError}</p>}</div> : <div><label className={caption} htmlFor="crm-close-lost-reason">Motivo da perda</label><input id="crm-close-lost-reason" name="lostReason" required className={field} placeholder="Informe o motivo da perda" /></div>}<button className={primary} disabled={busy}>Registrar fechamento</button></form>}
            {commercialAction === "reopen" && <form onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); onReopen({ toStageId: String(data.get("toStageId")), reason: String(data.get("reason") || "").trim() }); }} className="grid gap-2 rounded-xl border border-slate-200 bg-white p-3"><h4 className="text-xs font-bold">Reabrir oportunidade perdida</h4><select name="toStageId" className={field}>{stages.map((stage) => <option key={stage.id} value={stage.id}>{stage.name}</option>)}</select><input name="reason" required className={field} placeholder="Justificativa obrigatória" /><button className={primary} disabled={busy}>Reabrir</button></form>}
            {commercialAction === "correct" && <form onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); onCorrect({ correctedAmount: String(data.get("correctedAmount") || "").trim(), reason: String(data.get("reason") || "").trim() }); }} className="grid gap-2 rounded-xl border border-slate-200 bg-white p-3"><h4 className="text-xs font-bold">Corrigir valor ganho</h4><input name="correctedAmount" required className={field} placeholder="Novo valor" /><input name="reason" required className={field} placeholder="Justificativa" /><button className={primary} disabled={busy}>Corrigir</button></form>}
            {commercialAction === "transfer" && <form onSubmit={(event) => { event.preventDefault(); void onTransfer(String(new FormData(event.currentTarget).get("newOwnerMembershipId"))).then((saved) => { if (saved) { setDetailPanel(null); setCommercialAction(null); } }); }} className="grid gap-2 rounded-xl border border-slate-200 bg-white p-3"><label className={caption} htmlFor="crm-transfer">Novo responsável</label><select id="crm-transfer" name="newOwnerMembershipId" defaultValue={deal.ownerMembershipId} className={field}>{team.map((member) => <option key={member.membershipId} value={member.membershipId}>{formatFullName(member.name)}</option>)}</select><button className={primary} disabled={busy}>Transferir</button></form>}
          </></motion.div>}
        </AnimatePresence></div>
      </aside>}
      </div>
      {!(editing && quickForm) && !interactionFormOpen && <footer className="flex shrink-0 flex-col gap-3 border-t border-slate-100 bg-white p-3 sm:p-4">
        {!editing ? <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Ações secundárias da oportunidade" className="flex flex-wrap items-center gap-2"><span className="mr-1 text-[11px] text-slate-500">Versão {deal.version}</span>{mayArchive && <button type="button" className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00a83e] disabled:opacity-50" onClick={onArchive} disabled={busy}><Archive size={15} aria-hidden="true" />Arquivar</button>}<button type="button" className={secondary + " inline-flex items-center gap-1.5 px-3"} onClick={onShare}><span>Compartilhar</span></button></div>
          <div role="group" aria-label="Ações principais da oportunidade" className="flex flex-wrap items-center justify-end gap-2">{deal.outcome === "OPEN" && canEdit && <button type="button" className={primary + " inline-flex items-center gap-1.5"} onClick={() => { if (canDismissInteractionDraft()) onModeChange("edit"); }}><Pencil size={15} aria-hidden="true" />Editar oportunidade</button>}<button type="button" aria-label="Fechar detalhes" className="min-h-10 rounded-xl border border-slate-200 bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00a83e]" onClick={closeModal}>Fechar</button></div>
        </div> : <div className="flex flex-wrap items-center justify-end gap-2"><button type="button" className={secondary} onClick={() => onModeChange("view")} disabled={busy || saving}>Cancelar</button><button id="crm-save-deal" type="button" className={primary + " inline-flex items-center gap-1.5"} disabled={busy || saving} onClick={() => { if (saveLock.current || saving || busy) return; explicitSaveRequested.current = true; crmEditDebug("save-click", { dealId: deal.id }); const form = document.getElementById("crm-edit-deal"); if (form instanceof HTMLFormElement) { if (form.reportValidity()) form.requestSubmit(); else explicitSaveRequested.current = false; } }}>{saving && <LoaderCircle size={15} className="animate-spin" aria-hidden="true" />}{saving ? "Salvando…" : "Salvar alterações"}</button></div>}
      </footer>}
    </div>
  </div></CRMPortal>;
}

function crmEditDebug(event: string, details: Record<string, unknown>) {
  if (!(import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV) return;
  try {
    if (window.localStorage.getItem("ceruti.crm.debug") === "1") console.debug("[CRM edit]", { event, ...details });
  } catch { /* diagnostics are optional in restricted browser contexts */ }
}
