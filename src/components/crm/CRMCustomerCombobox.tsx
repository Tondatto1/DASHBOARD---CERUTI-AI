import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { Check, ChevronDown, LoaderCircle, Plus, X } from "lucide-react";
import type { CrmCustomer } from "../../dashboard/crm/api";

type Props = {
  id: string;
  label: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  query: string;
  selectedCustomer: Pick<CrmCustomer, "id" | "displayName"> & Partial<Pick<CrmCustomer, "personKind">> | null;
  customers: CrmCustomer[];
  loading?: boolean;
  error?: string;
  canCreate?: boolean;
  disabled?: boolean;
  clearQueryOnSelect?: boolean;
  onQueryChange: (query: string) => void;
  onSelect: (customer: CrmCustomer | null) => void;
  onCreate?: (name: string) => void | Promise<void>;
};

const input = "min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 pr-16 text-sm text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00a83e] disabled:opacity-50";

/** Shared accessible customer search/selection used by deal creation and editing. */
export function CRMCustomerCombobox({ id, label, inputRef, query, selectedCustomer, customers, loading = false, error = "", canCreate = false, disabled = false, clearQueryOnSelect = true, onQueryChange, onSelect, onCreate }: Props) {
  const [open, setOpen] = useState(Boolean(query.trim()));
  const [activeIndex, setActiveIndex] = useState(-1);
  const [queryEdited, setQueryEdited] = useState(Boolean(query));
  const root = useRef<HTMLDivElement>(null);
  const normalizedQuery = query.trim();
  const choices = customers.filter((item, index, all) => all.findIndex((candidate) => candidate.id === item.id) === index);
  const optionCount = choices.length + (canCreate && normalizedQuery ? 1 : 0);

  useEffect(() => { setQueryEdited(false); }, [selectedCustomer?.id]);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" && optionCount) { event.preventDefault(); setOpen(true); setActiveIndex((index) => index < 0 ? 0 : (index + 1) % optionCount); }
    else if (event.key === "ArrowUp" && optionCount) { event.preventDefault(); setOpen(true); setActiveIndex((index) => index < 0 ? optionCount - 1 : (index + optionCount - 1) % optionCount); }
    else if (event.key === "Escape" && open) { event.preventDefault(); event.stopPropagation(); setOpen(false); }
    else if (event.key === "Enter" && open && optionCount) {
      event.preventDefault();
      if (activeIndex < 0 && choices.length) onSelect(choices[0] ?? null);
      else if (activeIndex >= 0 && activeIndex < choices.length) onSelect(choices[activeIndex] ?? null);
      else if (canCreate && normalizedQuery) void onCreate?.(normalizedQuery);
      setOpen(false);
    }
  };

  return <div ref={root} className="relative min-w-0">
    <label className="mb-1 block text-xs font-semibold text-slate-600" htmlFor={id}>{label}</label>
    <input ref={inputRef} id={id} role="combobox" aria-label={label} aria-autocomplete="list" aria-expanded={open} aria-controls={`${id}-options`} aria-activedescendant={open && optionCount ? `${id}-option-${activeIndex}` : undefined} autoComplete="off" className={input} value={queryEdited ? query : query || selectedCustomer?.displayName || ""} placeholder="Insira o nome do cliente" disabled={disabled} onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onChange={(event) => { setQueryEdited(true); setActiveIndex(0); setOpen(true); onQueryChange(event.target.value); }} onKeyDown={handleKeyDown} />
    {selectedCustomer && !query && <span aria-hidden="true" className="pointer-events-none absolute right-9 top-[2.45rem] text-[10px] font-medium text-emerald-700">Vinculado</span>}
    {selectedCustomer && <button type="button" aria-label="Limpar cliente selecionado" disabled={disabled} className="absolute right-2 top-[2.05rem] rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00a83e]" onClick={() => { setQueryEdited(false); onSelect(null); onQueryChange(""); setOpen(false); }}><X size={14} /></button>}
    {open && <div id={`${id}-options`} role="listbox" aria-label="Sugestões de clientes" className="absolute left-0 right-0 top-full z-40 mt-1 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
      {loading && <p role="status" className="px-3 py-2 text-xs text-slate-500"><LoaderCircle size={13} className="mr-1.5 inline animate-spin" />Buscando clientes…</p>}
      {!loading && choices.map((customer, index) => <button id={`${id}-option-${index}`} key={customer.id} type="button" role="option" aria-selected={selectedCustomer?.id === customer.id} className={`flex min-h-9 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-emerald-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00a83e] ${selectedCustomer?.id === customer.id ? "bg-emerald-50 font-semibold text-emerald-900" : "text-slate-700"}`} onMouseDown={(event) => event.preventDefault()} onClick={() => { onSelect(customer); if (clearQueryOnSelect) onQueryChange(""); setOpen(false); }}><span className="min-w-0 truncate">{customer.displayName}<small className="ml-2 text-xs font-normal text-slate-500">{customer.personKind === "PERSON" ? "Pessoa" : customer.personKind === "COMPANY" ? "Empresa" : "Tipo não informado"}</small></span>{selectedCustomer?.id === customer.id && <Check size={14} className="shrink-0 text-emerald-700" />}</button>)}
      {!loading && choices.length === 0 && <p className="px-3 py-2 text-xs text-slate-500">Nenhum cliente encontrado.</p>}
      {!loading && canCreate && normalizedQuery && <button id={`${id}-option-${choices.length}`} type="button" role="option" aria-selected={activeIndex === choices.length} className="flex min-h-9 w-full items-center gap-2 rounded-lg border-t border-slate-100 px-3 py-2 text-left text-sm font-semibold text-emerald-800 hover:bg-emerald-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00a83e]" onMouseDown={(event) => event.preventDefault()} onClick={() => { void onCreate?.(normalizedQuery); setOpen(false); }}><Plus size={14} />Criar e selecionar “{normalizedQuery}”</button>}
      {error && <p role="alert" className="border-t border-slate-100 px-3 py-2 text-xs text-rose-700">{error}</p>}
    </div>}
    {error && !open && <p role="alert" className="mt-1 text-xs text-rose-700">{error}</p>}
  </div>;
}
