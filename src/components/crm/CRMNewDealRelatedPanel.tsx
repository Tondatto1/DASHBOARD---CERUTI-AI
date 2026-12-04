import { useEffect, useState, type RefObject } from "react";
import { ArrowLeft, Check, LoaderCircle, Plus, X } from "lucide-react";
import type { CrmCustomer, CrmFarm } from "../../dashboard/crm/api";
import { BRAZILIAN_STATES } from "../../dashboard/crm/brazilian-states";
import { CRMCustomerCombobox } from "./CRMCustomerCombobox";

export type CrmDealRelatedPanel = "customer" | "farm";

type Props = {
  searchRef: RefObject<HTMLInputElement | null>;
  panel: CrmDealRelatedPanel;
  currentCustomer: CrmCustomer | null;
  pendingCustomerId: string;
  customerSearch: string;
  customers: CrmCustomer[];
  customerCursor: string | null;
  loadingCustomers: boolean;
  customerError: string;
  canManageCustomerRecords: boolean;
  creatingCustomer: boolean;
  onSearchCustomer: (value: string) => void;
  onLoadMoreCustomers: () => void;
  onChooseCustomer: (id: string) => void;
  onCreateCustomer: (name: string) => Promise<void>;
  onConfirmCustomer: () => void;
  currentFarms: CrmFarm[];
  selectedFarmId: string;
  loadingFarms: boolean;
  farmError: string;
  farmName: string;
  municipality: string;
  state: string;
  farmCreateError: string;
  creatingFarm: boolean;
  onChooseFarm: (id: string) => void;
  onFarmName: (value: string) => void;
  onMunicipality: (value: string) => void;
  onState: (value: string) => void;
  onCreateFarm: () => void;
  onRetryFarms: () => void;
  onBack: () => void;
};

const input = "min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus-visible:border-[#00a83e] focus-visible:ring-2 focus-visible:ring-[#00a83e]/15";
const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00a83e] disabled:opacity-50";
const primary = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg bg-[#00a83e] px-3 py-2 text-xs font-semibold text-white hover:bg-[#008a33] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00a83e] disabled:opacity-50";

export function CRMNewDealRelatedPanel(props: Props) {
  const [customerCreateError, setCustomerCreateError] = useState("");
  const [creatingCustomerInline, setCreatingCustomerInline] = useState(false);
  const [showFarmForm, setShowFarmForm] = useState(false);
  const isCustomerPanel = props.panel === "customer";
  const selectedCustomer = props.customers.find((customer) => customer.id === props.pendingCustomerId) ?? (props.currentCustomer?.id === props.pendingCustomerId ? props.currentCustomer : null);
  useEffect(() => { setCustomerCreateError(""); }, [props.customerSearch]);

  const createCustomer = async () => {
    if (!props.customerSearch.trim() || creatingCustomerInline) return;
    setCreatingCustomerInline(true);
    setCustomerCreateError("");
    try { await props.onCreateCustomer(props.customerSearch); }
    catch (cause) { setCustomerCreateError(cause instanceof Error ? cause.message : "Não foi possível cadastrar o cliente."); }
    finally { setCreatingCustomerInline(false); }
  };

  return <section aria-label={isCustomerPanel ? "Selecionar cliente" : "Selecionar ou criar fazenda"} className="flex min-h-0 flex-1 flex-col bg-slate-50/70 md:min-w-[340px]">
    <header className="flex shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-4 py-3"><button type="button" className={button + " md:hidden"} onClick={props.onBack}><ArrowLeft size={14} />Voltar</button><div className="min-w-0 flex-1"><h3 className="truncate text-sm font-bold text-slate-900">{isCustomerPanel ? "Cliente e produtor" : "Fazenda e propriedade"}</h3><p className="mt-0.5 truncate text-xs text-slate-500">{isCustomerPanel ? "Escolha um cadastro para vincular ao negócio." : props.currentCustomer?.displayName ?? "Selecione um cliente primeiro"}</p></div><button type="button" aria-label="Fechar painel relacionado" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" onClick={props.onBack}><X size={16} /></button></header>
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
      {isCustomerPanel ? <>
        <CRMCustomerCombobox inputRef={props.searchRef} id="crm-related-customer-search" label="Cliente / produtor" query={props.customerSearch} selectedCustomer={selectedCustomer} customers={props.customers} loading={props.loadingCustomers} error={props.customerError || customerCreateError} canCreate={props.canManageCustomerRecords} disabled={props.creatingCustomer || creatingCustomerInline} clearQueryOnSelect={false} onQueryChange={props.onSearchCustomer} onSelect={(customer) => props.onChooseCustomer(customer?.id ?? "")} onCreate={createCustomer} />
        {props.customerCursor && <button type="button" className="text-xs font-semibold text-emerald-800 hover:underline disabled:opacity-50" onClick={props.onLoadMoreCustomers} disabled={props.loadingCustomers}>Carregar mais clientes</button>}
        {props.canManageCustomerRecords && !props.currentCustomer && !props.customers.length && !props.customerSearch.trim() && <p className="text-xs text-slate-500">Digite o nome para buscar ou cadastrar um cliente.</p>}
      </> : <>
        <button type="button" className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50" onClick={() => props.onChooseFarm("")}>Sem fazenda vinculada {props.selectedFarmId === "" && <Check size={14} className="float-right text-emerald-700" />}</button>
        {props.loadingFarms && <p role="status" className="text-xs text-slate-500"><LoaderCircle size={14} className="mr-2 inline animate-spin" />Carregando fazendas…</p>}
        {props.farmError && <div className="text-xs text-rose-700" role="alert">{props.farmError}<button type="button" className="ml-2 underline" onClick={props.onRetryFarms}>Tentar novamente</button></div>}
        {!props.loadingFarms && !props.farmError && props.currentFarms.map((farm) => <button key={farm.id} type="button" className={`w-full rounded-lg border px-3 py-2 text-left hover:bg-emerald-50 ${props.selectedFarmId === farm.id ? "border-emerald-200 bg-emerald-50/70" : "border-slate-200 bg-white"}`} onClick={() => props.onChooseFarm(farm.id)}><span className="block truncate text-sm font-semibold text-slate-800">{farm.name}</span><span className="mt-0.5 block truncate text-xs text-slate-500">{[farm.municipality, farm.state].filter(Boolean).join("/") || "Localização não informada"}</span></button>)}
        {!props.loadingFarms && !props.farmError && props.currentFarms.length === 0 && <p className="rounded-lg border border-dashed border-slate-200 bg-white px-3 py-4 text-center text-xs text-slate-500">Nenhuma fazenda cadastrada para este cliente.</p>}
        {props.canManageCustomerRecords && <div className="rounded-xl border border-slate-200 bg-white p-3"><div className="flex items-center justify-between gap-2"><h4 className="text-xs font-semibold text-slate-700">Nova propriedade</h4>{!showFarmForm && <button type="button" className="text-xs font-semibold text-emerald-800" onClick={() => setShowFarmForm(true)}><Plus size={13} className="mr-1 inline" />Criar fazenda</button>}</div>{showFarmForm && <div className="mt-3 space-y-2"><label className="block text-xs font-medium text-slate-600" htmlFor="crm-related-farm-name">Nome da fazenda</label><input id="crm-related-farm-name" className={input} value={props.farmName} onChange={(event) => props.onFarmName(event.target.value)} placeholder="Ex.: Fazenda Santa Fé" disabled={props.creatingFarm} /><input aria-label="Município" className={input} value={props.municipality} onChange={(event) => props.onMunicipality(event.target.value)} placeholder="Município (opcional)" disabled={props.creatingFarm} /><label className="block text-xs font-medium text-slate-600" htmlFor="crm-related-farm-state">UF (opcional)</label><select id="crm-related-farm-state" className={input} value={props.state} onChange={(event) => props.onState(event.target.value)} disabled={props.creatingFarm}><option value="">Selecione a UF</option>{BRAZILIAN_STATES.map(([code, name]) => <option key={code} value={code}>{code} — {name}</option>)}</select>{props.farmCreateError && <p role="alert" className="text-xs text-rose-700">{props.farmCreateError}</p>}<button type="button" className={primary + " w-full"} disabled={props.creatingFarm || !props.farmName.trim()} onClick={props.onCreateFarm}>{props.creatingFarm ? <LoaderCircle size={14} className="animate-spin" /> : <Plus size={14} />}Cadastrar e selecionar</button></div>}</div>}
      </>}
    </div>
    {isCustomerPanel && <footer className="flex shrink-0 justify-end gap-2 border-t border-slate-200 bg-white p-3"><button type="button" className={button} onClick={props.onBack}>Cancelar</button><button type="button" className={primary} onClick={props.onConfirmCustomer} disabled={(!selectedCustomer && !(props.currentCustomer && !props.pendingCustomerId)) || props.pendingCustomerId === (props.currentCustomer?.id ?? "")}>Confirmar cliente</button></footer>}
  </section>;
}
