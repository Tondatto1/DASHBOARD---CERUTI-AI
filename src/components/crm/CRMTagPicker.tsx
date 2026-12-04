import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Plus, X } from "lucide-react";
import type { CrmTag } from "../../dashboard/crm/api";
import { crmTagStyle } from "../../dashboard/crm/tag-color";

type Props = {
  id: string;
  tags: CrmTag[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  canCreate?: boolean;
  onCreate?: (name: string) => Promise<CrmTag>;
  disabled?: boolean;
};

export function CRMTagPicker({ id, tags, selectedIds, onChange, canCreate = false, onCreate, disabled = false }: Props) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const selected = selectedIds.map((tagId) => tags.find((tag) => tag.id === tagId)).filter((tag): tag is CrmTag => Boolean(tag));
  const normalizedQuery = query.trim().toLocaleLowerCase("pt-BR");
  const matches = tags.filter((tag) => !selectedIds.includes(tag.id) && (!normalizedQuery || tag.name.toLocaleLowerCase("pt-BR").includes(normalizedQuery)));

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => { if (!rootRef.current?.contains(event.target as Node)) setOpen(false); };
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); inputRef.current?.focus(); } };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("pointerdown", onPointerDown); document.removeEventListener("keydown", onKeyDown); };
  }, [open]);

  const toggle = (tag: CrmTag) => {
    onChange(selectedIds.includes(tag.id) ? selectedIds.filter((id) => id !== tag.id) : [...selectedIds, tag.id]);
    setQuery(""); setOpen(false); setError("");
    inputRef.current?.focus();
  };

  const create = async () => {
    if (!canCreate || !onCreate || !query.trim() || creating) return;
    setCreating(true); setError("");
    try {
      const tag = await onCreate(query.trim());
      onChange([...selectedIds, tag.id]); setQuery(""); setOpen(false);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível criar a tag."); }
    finally { setCreating(false); }
  };

  return <div ref={rootRef} className="min-w-0">
    <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 focus-within:border-[#00a83e] focus-within:ring-2 focus-within:ring-[#00a83e]/15">
      {selected.map((tag) => <span key={tag.id} className="inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-1 text-xs font-medium" style={crmTagStyle(tag.color)}><span className="max-w-48 truncate">{tag.name}</span><button type="button" aria-label={`Remover tag ${tag.name}`} onClick={() => onChange(selectedIds.filter((item) => item !== tag.id))} disabled={disabled} className="rounded-full p-0.5 hover:bg-white/70 disabled:opacity-50"><X size={12} /></button></span>)}
      <input ref={inputRef} id={id} role="combobox" aria-label="Buscar ou adicionar tags" aria-autocomplete="list" aria-expanded={open} aria-controls={`${id}-options`} value={query} onFocus={() => setOpen(true)} onChange={(event) => { setQuery(event.target.value); setOpen(true); setError(""); }} onKeyDown={(event) => { if (event.key === "Escape") { setOpen(false); return; } if (event.key === "ArrowDown" && open) { event.preventDefault(); rootRef.current?.querySelector<HTMLElement>(`#${id}-options [role="option"]`)?.focus(); } if (event.key === "Enter" && open) { event.preventDefault(); const first = matches[0]; if (first) toggle(first); else if (canCreate && normalizedQuery) void create(); } }} disabled={disabled || creating} className="min-w-28 flex-1 border-0 bg-transparent px-2 py-1 text-sm outline-none placeholder:text-slate-400" placeholder={selected.length ? "Adicionar tag…" : "Buscar tags…"} />
    </div>
    {open && <div id={`${id}-options`} role="listbox" aria-label="Tags disponíveis" onKeyDown={(event) => { if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return; const options = [...(rootRef.current?.querySelectorAll<HTMLElement>(`#${id}-options [role="option"]`) ?? [])]; const index = options.indexOf(document.activeElement as HTMLElement); if (index >= 0) { event.preventDefault(); options[(index + (event.key === "ArrowDown" ? 1 : options.length - 1)) % options.length]?.focus(); } }} className="mt-1 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
      {matches.map((tag) => <button key={tag.id} type="button" role="option" aria-selected="false" className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-emerald-50 focus-visible:bg-emerald-50" onClick={() => toggle(tag)}><span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: tag.color ?? "#00a83e" }} />{tag.name}</button>)}
      {matches.length === 0 && <p className="px-3 py-2 text-xs text-slate-500">{tags.length ? "Nenhuma tag encontrada." : "Nenhuma tag cadastrada."}</p>}
      {canCreate && onCreate && normalizedQuery && !tags.some((tag) => tag.name.toLocaleLowerCase("pt-BR") === normalizedQuery) && <button type="button" role="option" aria-selected="false" className="flex w-full items-center gap-2 border-t border-slate-100 px-3 py-2 text-left text-sm font-semibold text-emerald-800 hover:bg-emerald-50" onClick={() => void create()}>{creating ? <LoaderCircle size={14} className="animate-spin" /> : <Plus size={14} />}Criar tag “{query.trim()}”</button>}
    </div>}
    {error && <p role="alert" className="mt-1 text-xs text-rose-700">{error}</p>}
  </div>;
}
