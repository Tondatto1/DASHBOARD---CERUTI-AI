import { useEffect, useRef, useState, type FormEvent } from "react";
import { LoaderCircle, Plus, UserRound, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { TeamMember } from "../../dashboard/team";
import { formatFullName } from "../../dashboard/user-name";
import type { CrmCustomer, CrmDealRecord, CrmFarm, CrmStage, CrmTag, createCrmClient } from "../../dashboard/crm/api";
import { parseCrmBrl } from "../../dashboard/crm/money";
import { parseCrmDate } from "../../dashboard/crm/date";
import { loadAllCrmPages } from "../../dashboard/crm/customer-filter";
import { findExactCrmCustomerNames, normalizeCrmCustomerName } from "../../dashboard/crm/customer-name";
import { getCrmCustomerDraftIntent } from "../../dashboard/crm/customer-draft";
import { createCrmCustomerIdempotently } from "../../dashboard/crm/customer-create";
import { selectDealCustomer } from "../../dashboard/crm/customer-selection";
import { normalizeBrazilianState } from "../../dashboard/crm/brazilian-states";
import { buildCrmDealTagIds, withCrmDealTags } from "../../dashboard/crm/deal-tags";
import { CRMMoneyInput } from "./CRMMoneyInput";
import { CRMPortal } from "./CRMPortal";
import { CRMTagPicker } from "./CRMTagPicker";
import { CRMNewDealRelatedPanel, type CrmDealRelatedPanel } from "./CRMNewDealRelatedPanel";

type Client = ReturnType<typeof createCrmClient>;
type Props = {
  client: Client;
  pipelineId: string;
  stages: CrmStage[];
  membershipId: string;
  isOwner: boolean;
  canManageTags: boolean;
  canManageCustomerRecords: boolean;
  team: TeamMember[];
  tags: CrmTag[];
  onClose: () => void;
  onCreated: (record: CrmDealRecord) => void;
  onCustomerCreated?: (customer: CrmCustomer) => void;
  onTagCreated?: (name: string) => Promise<CrmTag>;
};

const field = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus-visible:border-[#00a83e] focus-visible:ring-2 focus-visible:ring-[#00a83e]/20 disabled:bg-slate-50";
const action = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#00a83e] px-4 py-2 text-sm font-semibold text-white transition-colors duration-200 hover:bg-[#008a33] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00a83e] disabled:opacity-50";

function errorMessage(error: unknown) {
  const api = error as { status?: number; message?: string };
  if (api.status === 401) return "Sessão expirada. Entre novamente para continuar.";
  if (api.status === 403) return "Seu acesso não permite esta operação.";
  if (api.status === 409) return "Os dados foram alterados. Atualize e tente novamente.";
  return api.message || (error instanceof Error ? error.message : "Serviço indisponível. Tente novamente.");
}

export function CRMNewDealServerModal({ client, pipelineId, stages, membershipId, isOwner, canManageTags, canManageCustomerRecords, team, tags, onClose, onCreated, onCustomerCreated, onTagCreated }: Props) {
  const [title, setTitle] = useState("");
  const [customerQuery, setCustomerQuery] = useState("");
  const [customers, setCustomers] = useState<CrmCustomer[]>([]);
  const [customerCursor, setCustomerCursor] = useState<string | null>(null);
  const [customerId, setCustomerId] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState<CrmCustomer | null>(null);
  const [farms, setFarms] = useState<CrmFarm[]>([]);
  const [farmId, setFarmId] = useState("");
  const [stageId, setStageId] = useState(stages[0]?.id ?? "");
  const [ownerId, setOwnerId] = useState(membershipId);
  const [amount, setAmount] = useState("");
  const [priority, setPriority] = useState("NORMAL");
  const [dateText, setDateText] = useState("");
  const [dateError, setDateError] = useState("");
  const [relatedPanel, setRelatedPanel] = useState<CrmDealRelatedPanel | null>(null);
  const [pendingCustomerId, setPendingCustomerId] = useState("");
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [quickName, setQuickName] = useState("");
  const [municipality, setMunicipality] = useState("");
  const [state, setState] = useState("");
  const [loadingCustomers, setLoadingCustomers] = useState(true);
  const [loadingFarms, setLoadingFarms] = useState(false);
  const [farmReloadKey, setFarmReloadKey] = useState(0);
  const [farmLoadError, setFarmLoadError] = useState("");
  const [farmCreateError, setFarmCreateError] = useState("");
  const [creatingCustomer, setCreatingCustomer] = useState(false);
  const [creatingFarm, setCreatingFarm] = useState(false);
  const [creatingDeal, setCreatingDeal] = useState(false);
  const [checkingCustomerMatch, setCheckingCustomerMatch] = useState(false);
  const [error, setError] = useState("");
  const [customerError, setCustomerError] = useState("");
  const [farmError, setFarmError] = useState("");
  const [amountError, setAmountError] = useState("");
  const shouldReduceMotion = useReducedMotion();
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const relatedSearchRef = useRef<HTMLInputElement>(null);
  const customerRequest = useRef(0);
  const farmRequest = useRef(0);
  const selectedCustomerRef = useRef<CrmCustomer | null>(null);
  const relatedPanelRef = useRef<CrmDealRelatedPanel | null>(relatedPanel);
  const customerIdRef = useRef(customerId);
  const customerCreationLock = useRef(false);
  const farmCreationLock = useRef(false);
  const dealCreationLock = useRef(false);
  const customerResolutionLock = useRef(false);
  const customerCreateKeys = useRef(new Map<string, string>());
  const customerCreateNames = useRef(new Map<string, string>());
  const createdCustomersByName = useRef(new Map<string, CrmCustomer>());
  const farmCreateKeys = useRef(new Map<string, string>());
  const dealCreateAttempt = useRef<{ signature: string; key: string } | null>(null);
  selectedCustomerRef.current = selectedCustomer;
  relatedPanelRef.current = relatedPanel;
  customerIdRef.current = customerId;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    titleRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !customerCreationLock.current && !farmCreationLock.current && !dealCreationLock.current && !customerResolutionLock.current) {
        if (relatedPanelRef.current) { setPendingCustomerId(customerIdRef.current); setRelatedPanel(null); return; }
        onClose();
      }
      if (event.key !== "Tab") return;
      const focusables = [...(dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex="0"]') ?? [])].filter((element) => element.getClientRects().length > 0);
      if (!focusables.length) return;
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); previous?.focus(); };
  }, [onClose]);

  useEffect(() => {
    if (relatedPanel === "customer") relatedSearchRef.current?.focus();
    else if (!relatedPanel) titleRef.current?.focus();
  }, [relatedPanel]);

  useEffect(() => {
    const request = ++customerRequest.current;
    const timer = window.setTimeout(() => {
      setLoadingCustomers(true);
      void client.listCustomers({ limit: 100, ...(customerQuery.trim() ? { q: customerQuery.trim() } : {}) })
        .then((page) => { if (request === customerRequest.current) { const selected = selectedCustomerRef.current; setCustomers(selected && !page.items.some((item) => item.id === selected.id) ? [selected, ...page.items] : page.items); setCustomerCursor(page.nextCursor); setCustomerError(""); } })
        .catch((cause) => { if (request === customerRequest.current) setCustomerError(errorMessage(cause)); })
        .finally(() => { if (request === customerRequest.current) setLoadingCustomers(false); });
    }, 200);
    return () => window.clearTimeout(timer);
  }, [client, customerQuery]);

  useEffect(() => {
    const request = ++farmRequest.current;
    setFarms([]);
    setFarmLoadError("");
    setFarmError(""); setFarmCreateError("");
    if (!customerId) { setLoadingFarms(false); return; }
    setLoadingFarms(true);
    void loadAllCrmPages((cursor) => client.listFarms(customerId, { limit: 100, ...(cursor ? { cursor } : {}) }))
      .then((items) => { if (request === farmRequest.current) setFarms((old) => [...old.filter((farm) => farm.customerId === customerId && !items.some((item) => item.id === farm.id)), ...items.filter((farm) => farm.customerId === customerId)]); })
      .catch((cause) => { if (request === farmRequest.current) setFarmLoadError(errorMessage(cause)); })
      .finally(() => { if (request === farmRequest.current) setLoadingFarms(false); });
  }, [client, customerId, farmReloadKey]);

  const loadMoreCustomers = async () => {
    if (!customerCursor || loadingCustomers) return;
    const request = customerRequest.current;
    setLoadingCustomers(true);
    try {
      const page = await client.listCustomers({ limit: 100, cursor: customerCursor, ...(customerQuery.trim() ? { q: customerQuery.trim() } : {}) });
      if (request === customerRequest.current) { setCustomers((old) => [...old, ...page.items]); setCustomerCursor(page.nextCursor); }
    } catch (cause) { if (request === customerRequest.current) setCustomerError(errorMessage(cause)); }
    finally { if (request === customerRequest.current) setLoadingCustomers(false); }
  };

  const selectCustomer = (customer: CrmCustomer | null) => {
    customerRequest.current++;
    setCustomerId(customer?.id ?? "");
    setSelectedCustomer(customer);
    setCustomerQuery(customer?.displayName ?? "");
    setCustomerError("");
  };

  const chooseCustomerCandidate = (id: string) => { setPendingCustomerId(id); setCustomerQuery(""); setCustomerError(""); };
  const confirmCustomerCandidate = () => {
    const nextId = pendingCustomerId;
    const candidate = nextId ? customers.find((customer) => customer.id === nextId) ?? (selectedCustomer?.id === nextId ? selectedCustomer : null) : null;
    if (nextId && !candidate) { setCustomerError("Atualize a busca e selecione um cliente disponível."); return; }
    const selection = selectDealCustomer(customerId, farmId, nextId);
    setCustomerId(selection.customerId); setSelectedCustomer(candidate); setFarmId(selection.farmId);
    setCustomerQuery(candidate?.displayName ?? ""); setCustomerError(""); setRelatedPanel(null);
    setFarmError(selection.needsFarmSelection ? "A fazenda anterior não pertence ao novo cliente; selecione outra." : "");
  };

  const openCustomerPanel = () => {
    setPendingCustomerId(customerId);
    setCustomerError("");
    setRelatedPanel("customer");
  };

  const closeRelatedPanel = () => {
    setPendingCustomerId(customerId);
    setRelatedPanel(null);
  };

  const createCustomerAndSelect = async (value: string, createHomonym = false, knownNoMatch = false, provisional = false): Promise<CrmCustomer | null> => {
    const displayName = value.trim().replace(/\s+/g, " ");
    if (!displayName || !canManageCustomerRecords) {
      if (displayName && !canManageCustomerRecords) setCustomerError("Seu acesso permite selecionar clientes existentes, mas não cadastrar clientes.");
      return null;
    }
    if (customerCreationLock.current) return null;
    const normalizedName = normalizeCrmCustomerName(displayName);
    const cached = createdCustomersByName.current.get(normalizedName);
    if (cached && !createHomonym) {
      if (provisional) { setPendingCustomerId(cached.id); setCustomers((current) => [cached, ...current.filter((item) => item.id !== cached.id)]); }
      else selectCustomer(cached);
      return cached;
    }
    customerCreationLock.current = true; setCreatingCustomer(true); setCustomerError(""); setError("");
    try {
      const hasPendingRequest = customerCreateKeys.current.has(normalizedName);
      if (!hasPendingRequest && !knownNoMatch) {
        if (!knownNoMatch) {
          const candidates = await loadAllCrmPages((cursor) => client.listCustomers({ limit: 100, q: displayName, ...(cursor ? { cursor } : {}) }));
          const exactMatches = findExactCrmCustomerNames(displayName, candidates);
          if (exactMatches.length) {
            setCustomers((current) => [...exactMatches, ...current.filter((customer) => !exactMatches.some((match) => match.id === customer.id))]);
            if (!createHomonym) return null;
            if (!window.confirm(`Já existe cliente chamado “${displayName}”. Deseja cadastrar outro cliente homônimo?`)) return null;
          }
        }
      }
      const { customer: created, created: newlyCreated } = await createCrmCustomerIdempotently(displayName, {
        keys: customerCreateKeys.current,
        requestNames: customerCreateNames.current,
        saved: createdCustomersByName.current,
        forceNew: createHomonym,
        create: (name, key) => client.createCustomer({ displayName: name }, key),
      });
      setCustomers((current) => [created, ...current.filter((customer) => customer.id !== created.id)]);
      if (newlyCreated) onCustomerCreated?.(created);
      if (provisional) {
        setPendingCustomerId(created.id); setCustomerQuery(displayName); setCustomers((current) => [created, ...current.filter((item) => item.id !== created.id)]);
      } else selectCustomer(created);
      return created;
    } catch (cause) {
      setCustomerError(errorMessage(cause));
      return null;
    } finally {
      customerCreationLock.current = false; setCreatingCustomer(false);
    }
  };

  const createLinkedRecord = async () => {
    if (farmCreationLock.current || dealCreationLock.current || !customerId || !quickName.trim()) return;
    const linkedCustomerId = customerId;
    const stateCode = normalizeBrazilianState(state);
    if (state.trim() && !stateCode) { setFarmCreateError("Selecione uma UF brasileira válida."); return; }
    const farmBody = { name: quickName.trim(), municipality: municipality.trim() || null, state: stateCode };
    const signature = JSON.stringify([linkedCustomerId, farmBody]);
    let key = farmCreateKeys.current.get(signature);
    if (!key) { key = globalThis.crypto.randomUUID(); farmCreateKeys.current.set(signature, key); }
    farmCreationLock.current = true; setCreatingFarm(true); setFarmCreateError("");
    try {
      const created = await client.createFarm(linkedCustomerId, farmBody, key);
      if (created.customerId !== linkedCustomerId) throw new Error("A propriedade retornada não pertence ao cliente selecionado.");
      farmCreateKeys.current.delete(signature);
    setFarms((old) => [created, ...old.filter((farm) => farm.id !== created.id)]); setFarmId(created.id);
      setQuickName(""); setMunicipality(""); setState(""); setFarmCreateError(""); setRelatedPanel(null);
    } catch (cause) { setFarmCreateError(errorMessage(cause)); }
    finally { farmCreationLock.current = false; setCreatingFarm(false); }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (dealCreationLock.current || customerCreationLock.current || farmCreationLock.current || customerResolutionLock.current || !stageId || customerError || checkingCustomerMatch) return;
    let estimatedAmount: string | null;
    let expectedCloseOn: string | null;
    try { estimatedAmount = parseCrmBrl(amount); setAmountError(""); }
    catch (cause) { setAmountError(errorMessage(cause)); return; }
    try { expectedCloseOn = parseCrmDate(dateText); setDateError(""); }
    catch (cause) { setDateError(errorMessage(cause)); return; }
    let linkedCustomerId = customerId;
    const customerIntent = getCrmCustomerDraftIntent(customerQuery, customerId);
    if (customerIntent.kind === "unresolved") {
      customerResolutionLock.current = true;
      setCheckingCustomerMatch(true); setCustomerError("");
      try {
        const candidates = await loadAllCrmPages((cursor) => client.listCustomers({ limit: 100, q: customerIntent.displayName, ...(cursor ? { cursor } : {}) }));
        const exactMatches = findExactCrmCustomerNames(customerIntent.displayName, candidates);
        if (exactMatches.length) {
          setCustomers((old) => [...exactMatches, ...old.filter((customer) => !exactMatches.some((match) => match.id === customer.id))]);
          setCustomerError("Selecione um cadastro existente antes de criar o negócio.");
          return;
        }
        if (!canManageCustomerRecords) {
          setCustomerError("Este nome não corresponde a um cliente cadastrado. Peça a um administrador para cadastrar o cliente ou limpe o campo para continuar sem vínculo.");
          return;
        }
        const created = await createCustomerAndSelect(customerIntent.displayName, false, true);
        if (!created) return;
        linkedCustomerId = created.id;
      } catch (cause) {
        setCustomerError(errorMessage(cause));
        return;
      } finally { customerResolutionLock.current = false; setCheckingCustomerMatch(false); }
    }
    if (farmId && !farms.some((farm) => farm.id === farmId && farm.customerId === linkedCustomerId)) { setFarmError("Selecione uma propriedade deste cliente."); return; }
    dealCreationLock.current = true; setCreatingDeal(true); setError("");
    try {
      const payload = withCrmDealTags({ pipelineId, stageId, ownerMembershipId: isOwner ? ownerId : membershipId, title: title.trim(), ...(linkedCustomerId ? { customerId: linkedCustomerId } : {}), ...(farmId ? { farmId } : {}), ...(estimatedAmount ? { estimatedAmount } : {}), priority, ...(expectedCloseOn ? { expectedCloseOn } : {}) }, buildCrmDealTagIds(tagIds));
      const signature = JSON.stringify(payload);
      if (dealCreateAttempt.current?.signature !== signature) dealCreateAttempt.current = { signature, key: globalThis.crypto.randomUUID() };
      const created = await client.createDeal(payload, dealCreateAttempt.current.key);
      onCreated(created);
      onClose();
    } catch (cause) { setError(errorMessage(cause)); }
    finally { dealCreationLock.current = false; setCreatingDeal(false); }
  };

  const label = "mb-1.5 block text-xs font-semibold text-slate-700";
  const selectedFarm = farms.find((farm) => farm.id === farmId && farm.customerId === customerId) ?? null;
  const committedCustomer = selectedCustomer ?? customers.find((customer) => customer.id === customerId) ?? null;
  const panelCustomerCreate = async (name: string) => {
    const created = await createCustomerAndSelect(name, false, false, true);
    if (!created) throw new Error("Não foi possível cadastrar este cliente. Verifique se já existe um cadastro com esse nome.");
  };
  return <CRMPortal><div className="crm-modal-backdrop fixed inset-0 z-[var(--layer-modal)] flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-[2px] sm:p-5" role="presentation">
    <motion.div ref={dialogRef} layout={!shouldReduceMotion} role="dialog" aria-modal="true" aria-label="Novo negócio" aria-describedby="crm-new-deal-intro" initial={shouldReduceMotion ? false : { opacity: 0, y: 8, scale: 0.99 }} animate={{ opacity: 1, y: 0, scale: 1, width: relatedPanel ? "min(1024px, calc(100vw - 1.5rem))" : "min(680px, calc(100vw - 1.5rem))" }} exit={shouldReduceMotion ? undefined : { opacity: 0, y: 6 }} transition={{ duration: shouldReduceMotion ? 0 : 0.18, ease: "easeOut" }} className="crm-modal-panel flex max-h-[calc(100dvh-1.5rem)] min-h-[min(500px,calc(100dvh-1.5rem))] w-full flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-2xl sm:max-h-[calc(100dvh-2.5rem)]">
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 p-4 sm:p-5"><div><p className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">Pipeline · Novo negócio</p><h2 className="mt-1 text-xl font-bold text-slate-900">Novo negócio</h2><p id="crm-new-deal-intro" className="mt-1 text-sm text-slate-500">Registre uma oportunidade comercial nesta organização.</p></div><button type="button" aria-label="Fechar formulário" disabled={creatingCustomer || creatingFarm || creatingDeal || checkingCustomerMatch} onClick={onClose} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00a83e]"><X size={18} /></button></header>
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <section className={`${relatedPanel ? "hidden md:flex md:w-[62%]" : "flex w-full"} min-w-0 flex-col`} aria-label="Dados do novo negócio">
          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
            {error && <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
            <form id="crm-new-deal-form" onSubmit={submit} onKeyDown={(event) => { if (event.key === "Enter" && !event.defaultPrevented && event.target instanceof HTMLInputElement) event.preventDefault(); }} className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
              <div className="sm:col-span-2"><label htmlFor="crm-title" className={label}>Título da oportunidade *</label><input ref={titleRef} id="crm-title" required maxLength={240} className={field} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ex.: Insumos para a próxima safra" /></div>
              <section className="space-y-3 rounded-xl border border-slate-200 p-3 sm:col-span-2"><div><h3 className="text-sm font-bold text-slate-800">Cliente e propriedade</h3><p className="mt-0.5 text-xs text-slate-500">O cliente e a fazenda ficam vinculados ao negócio após salvar.</p></div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div><span className={label}>Cliente / produtor</span><div className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3"><UserRound size={15} className="shrink-0 text-slate-400"/><span className="min-w-0 flex-1 truncate text-sm text-slate-800">{committedCustomer?.displayName ?? "Nenhum cliente vinculado"}</span><button type="button" className="shrink-0 text-xs font-semibold text-emerald-800 hover:underline" onClick={openCustomerPanel} disabled={creatingCustomer || creatingFarm || creatingDeal}>{committedCustomer ? "Trocar" : "Selecionar cliente"}</button></div>{customerQuery.trim() && !customerId && <p className="mt-1 text-[11px] text-slate-500">Novo cliente — será cadastrado ao criar o negócio.</p>}{checkingCustomerMatch && <p role="status" className="mt-1 text-xs text-slate-500">Verificando correspondências exatas…</p>}{customerError && <p role="alert" className="mt-1 text-xs text-rose-700">{customerError}</p>}</div>
                  <div><span className={label}>Fazenda / propriedade</span><div className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3"><span className="min-w-0 flex-1 truncate text-sm text-slate-800">{!customerId ? "Selecione um cliente primeiro" : loadingFarms ? "Carregando fazendas…" : selectedFarm ? `${selectedFarm.name}${selectedFarm.municipality ? ` · ${selectedFarm.municipality}` : ""}${selectedFarm.state ? `/${selectedFarm.state}` : ""}` : "Sem fazenda vinculada"}</span><button type="button" className="shrink-0 text-xs font-semibold text-emerald-800 hover:underline disabled:text-slate-400" onClick={() => { setFarmCreateError(""); setRelatedPanel("farm"); }} disabled={!customerId || loadingFarms || creatingFarm || creatingDeal || Boolean(farmLoadError)}>{selectedFarm ? "Trocar" : "Selecionar"}</button></div>{farmError && <p role="alert" className="mt-1 text-xs text-rose-700">{farmError}</p>}{farmLoadError && <div className="mt-1 flex flex-wrap items-center gap-2"><p role="alert" className="text-xs text-rose-700">Erro ao carregar fazendas.</p><button type="button" className="text-xs font-semibold text-emerald-700 underline" onClick={() => setFarmReloadKey((key) => key + 1)}>Tentar novamente</button></div>}{!loadingFarms && customerId && farms.filter((farm) => farm.customerId === customerId).length === 0 && !farmLoadError && <button type="button" className="mt-1 text-xs font-semibold text-emerald-800 hover:underline" onClick={() => { setFarmCreateError(""); setRelatedPanel("farm"); }} disabled={!canManageCustomerRecords || creatingFarm || creatingDeal}><Plus size={13} className="mr-1 inline"/>Criar nova fazenda</button>}</div>
                </div>
              </section>
              <div className="sm:col-span-2"><label className={label} htmlFor="crm-new-tags">Tags</label><CRMTagPicker id="crm-new-tags" tags={tags} selectedIds={tagIds} onChange={setTagIds} canCreate={canManageTags} onCreate={onTagCreated} disabled={creatingDeal} /></div>
              <div><label htmlFor="crm-stage" className={label}>Fase do pipeline *</label><select id="crm-stage" required className={field} value={stageId} onChange={(event) => setStageId(event.target.value)}>{stages.filter((stage) => stage.isActive).map((stage) => <option key={stage.id} value={stage.id}>{stage.name}</option>)}</select></div>
              {isOwner && <div><label htmlFor="crm-owner" className={label}>Consultor responsável</label><select id="crm-owner" className={field} value={ownerId} onChange={(event) => setOwnerId(event.target.value)}>{team.map((member) => <option key={member.membershipId} value={member.membershipId}>{formatFullName(member.name)}</option>)}</select></div>}
              <div><label htmlFor="crm-amount" className={label}>Valor estimado em BRL</label><CRMMoneyInput id="crm-amount" className={field} value={amount} onValueChange={(value) => { setAmount(value); setAmountError(""); }} placeholder="R$ 0,00" aria-invalid={Boolean(amountError)} aria-describedby={amountError ? "crm-amount-error" : undefined} />{amountError && <p id="crm-amount-error" role="alert" className="mt-1 text-xs text-rose-700">{amountError}</p>}</div>
              <div><label htmlFor="crm-priority" className={label}>Prioridade</label><select id="crm-priority" className={field} value={priority} onChange={(event) => setPriority(event.target.value)}><option value="LOW">Baixa</option><option value="NORMAL">Normal</option><option value="HIGH">Alta</option><option value="URGENT">Urgente</option></select></div>
              <div><label htmlFor="crm-close-date" className={label}>Previsão de fechamento</label><input id="crm-close-date" inputMode="numeric" placeholder="DD/MM/AAAA" className={field} value={dateText} onChange={(event) => { setDateText(event.target.value); setDateError(""); }} aria-invalid={Boolean(dateError)} aria-describedby={dateError ? "crm-date-error" : undefined} />{dateError && <p id="crm-date-error" role="alert" className="mt-1 text-xs text-rose-700">{dateError}</p>}</div>
            </form>
          </div>
          <footer className="flex shrink-0 justify-end gap-2 border-t border-slate-100 bg-white p-3 sm:p-4"><button type="button" className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700" onClick={onClose} disabled={creatingCustomer || creatingFarm || creatingDeal || checkingCustomerMatch}>Cancelar</button><button type="submit" form="crm-new-deal-form" className={action} disabled={creatingCustomer || creatingFarm || creatingDeal || !stageId || Boolean(customerError) || checkingCustomerMatch}>{creatingDeal ? <LoaderCircle size={16} className="animate-spin" /> : null}{creatingDeal ? "Criando negócio…" : "Criar negócio"}</button></footer>
        </section>
        <AnimatePresence initial={false}>{relatedPanel && <motion.div key={relatedPanel} initial={shouldReduceMotion ? false : { opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={shouldReduceMotion ? undefined : { opacity: 0, x: 14 }} transition={{ duration: shouldReduceMotion ? 0 : 0.18 }} className="flex min-h-0 w-full flex-1 flex-col md:w-[38%] md:border-l md:border-slate-200">
          <CRMNewDealRelatedPanel searchRef={relatedSearchRef} panel={relatedPanel} currentCustomer={committedCustomer} pendingCustomerId={pendingCustomerId} customerSearch={customerQuery} customers={customers} customerCursor={customerCursor} loadingCustomers={loadingCustomers} customerError={customerError} canManageCustomerRecords={canManageCustomerRecords} creatingCustomer={creatingCustomer} onSearchCustomer={(value) => {
            // Selecting a result clears the query. If it is already empty, don't
            // invalidate the in-flight/list request or leave loading stuck true.
            if (value === customerQuery) return;
            customerRequest.current++;
            setCustomerQuery(value);
            setCustomerError("");
            if (value.trim()) setCustomers([]);
            setCustomerCursor(null);
            setLoadingCustomers(true);
          }} onLoadMoreCustomers={() => void loadMoreCustomers()} onChooseCustomer={chooseCustomerCandidate} onCreateCustomer={panelCustomerCreate} onConfirmCustomer={confirmCustomerCandidate} currentFarms={farms.filter((farm) => farm.customerId === customerId)} selectedFarmId={farmId} loadingFarms={loadingFarms} farmError={farmLoadError} farmName={quickName} municipality={municipality} state={state} farmCreateError={farmCreateError} creatingFarm={creatingFarm} onChooseFarm={(id) => { if (id && !farms.some((farm) => farm.id === id && farm.customerId === customerId)) { setFarmError("Selecione uma propriedade deste cliente."); return; } setFarmId(id); setFarmError(""); setRelatedPanel(null); }} onFarmName={setQuickName} onMunicipality={setMunicipality} onState={setState} onCreateFarm={() => void createLinkedRecord()} onRetryFarms={() => setFarmReloadKey((key) => key + 1)} onBack={closeRelatedPanel} />
        </motion.div>}</AnimatePresence>
      </div>
    </motion.div>
  </div></CRMPortal>;
}
