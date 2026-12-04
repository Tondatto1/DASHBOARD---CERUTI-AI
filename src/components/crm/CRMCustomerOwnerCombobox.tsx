import React, { useMemo, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import type { TeamMember } from "../../dashboard/team";
import { formatFullName } from "../../dashboard/user-name";

const eligible = (member: TeamMember) => member.membershipStatus === "ACTIVE" && member.roles.some((role) => role === "OWNER" || role === "SELLER");
const roleName = (member: TeamMember) => member.roles.includes("OWNER") ? "Gestor" : "Vendedor";

export function CRMCustomerOwnerCombobox({ team, value, onChange, loading = false, error = "", id = "crm-customer-owner", label = "Responsável comercial", allowUnassigned = true }: {
  team: TeamMember[]; value: string; onChange: (value: string) => void; loading?: boolean; error?: string;
  id?: string; label?: string; allowUnassigned?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const members = useMemo(() => team.filter(eligible), [team]);
  const filtered = useMemo(() => members.filter((member) => member.name.toLocaleLowerCase("pt-BR").includes(query.trim().toLocaleLowerCase("pt-BR"))), [members, query]);
  const optionOffset = allowUnassigned ? 1 : 0;
  const optionCount = filtered.length + optionOffset;
  const current = members.find((member) => member.membershipId === value);
  const choose = (membershipId: string) => { onChange(membershipId); setQuery(""); setOpen(false); };
  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") { event.preventDefault(); setOpen(false); setQuery(""); return; }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault(); setOpen(true);
      setActiveIndex((index) => {
        if (!optionCount) return -1;
        if (index < 0) return event.key === "ArrowDown" ? 0 : optionCount - 1;
        return (index + (event.key === "ArrowDown" ? 1 : -1) + optionCount) % optionCount;
      });
      return;
    }
    if (event.key === "Enter" && open && activeIndex >= 0) {
      if (allowUnassigned && activeIndex === 0) { event.preventDefault(); choose(""); return; }
      const member = filtered[activeIndex - optionOffset];
      if (member) { event.preventDefault(); choose(member.membershipId); }
    }
  };

  return <div className="relative min-w-0">
    <label htmlFor={`${id}-search`} className="block text-xs font-semibold text-slate-600">{label}</label>
    <div className="mt-1 flex min-h-10 items-center rounded-lg border border-slate-200 bg-white focus-within:ring-2 focus-within:ring-emerald-600/30">
      <input ref={inputRef} id={`${id}-search`} role="combobox" aria-label={`Buscar ${label.toLocaleLowerCase("pt-BR")}`} aria-autocomplete="list" aria-expanded={open} aria-controls={`${id}-options`} aria-activedescendant={open && activeIndex >= 0 && (allowUnassigned && activeIndex === 0 ? true : Boolean(filtered[activeIndex - optionOffset])) ? `${id}-option-${allowUnassigned && activeIndex === 0 ? "empty" : activeIndex - optionOffset}` : undefined} className="min-w-0 flex-1 rounded-lg bg-transparent px-3 py-2 text-sm outline-none" value={open ? query : current ? formatFullName(current.name) : value ? "Responsável indisponível" : ""} placeholder={current ? formatFullName(current.name) : "Buscar por nome"} onFocus={() => { setQuery(""); setActiveIndex(-1); setOpen(true); }} onChange={(event) => { setQuery(event.target.value); setActiveIndex(event.target.value ? optionOffset : -1); setOpen(true); }} onKeyDown={handleKeyDown} />
      <button type="button" aria-label="Mostrar responsáveis" aria-expanded={open} className="mr-1 rounded-md p-1.5 text-slate-500 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600" onClick={() => { setOpen((currentOpen) => !currentOpen); inputRef.current?.focus(); }}><ChevronDown size={15} /></button>
    </div>
    {open && <div className="absolute left-0 right-0 top-full z-[var(--layer-popover)] mt-1 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl" role="listbox" id={`${id}-options`} aria-label="Responsáveis elegíveis">
      {allowUnassigned && <button type="button" role="option" id={`${id}-option-empty`} aria-selected={!value} className={`flex min-h-10 w-full items-center justify-between rounded-lg px-3 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600 ${!value ? "bg-emerald-50 font-semibold text-emerald-900" : "text-slate-700 hover:bg-slate-50"}`} onMouseEnter={() => setActiveIndex(0)} onMouseDown={(event) => event.preventDefault()} onClick={() => choose("")}>Sem responsável{!value && <Check size={14} />}</button>}
      {loading ? <p role="status" className="px-3 py-3 text-sm text-slate-500">Carregando responsáveis…</p> : error ? <p role="alert" className="px-3 py-3 text-sm text-rose-700">Não foi possível carregar os responsáveis.</p> : filtered.map((member, index) => <button key={member.membershipId} type="button" role="option" id={`${id}-option-${index}`} aria-selected={value === member.membershipId} className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600 ${value === member.membershipId ? "bg-emerald-50 text-emerald-900" : "text-slate-700 hover:bg-slate-50"}`} onMouseEnter={() => setActiveIndex(index + optionOffset)} onMouseDown={(event) => event.preventDefault()} onClick={() => choose(member.membershipId)}><span className="min-w-0"><span className="block truncate text-sm font-semibold">{formatFullName(member.name)}{value === member.membershipId && <span className="ml-2 text-[10px] text-emerald-700">Atual</span>}</span><span className="block text-xs text-slate-500">{roleName(member)}</span></span>{value === member.membershipId && <Check size={14} />}</button>)}
      {!loading && !error && filtered.length === 0 && <p className="px-3 py-3 text-sm text-slate-500">Nenhum responsável encontrado.</p>}
    </div>}
  </div>;
}
