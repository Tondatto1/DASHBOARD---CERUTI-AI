import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

export const CRM_COLOR_PALETTE = [
  ["Verde", "#00a83e"], ["Azul", "#0284c7"], ["Ciano", "#0891b2"], ["Violeta", "#7c3aed"],
  ["Âmbar", "#d97706"], ["Vermelho", "#e11d48"], ["Rosa", "#c026d3"], ["Cinza", "#64748b"],
] as const;

type Props = { value: string; onChange: (value: string) => void; label: string; disabled?: boolean };

export function CRMColorPicker({ value, onChange, label, disabled = false }: Props) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const selectedLabel = CRM_COLOR_PALETTE.find(([, color]) => color.toLocaleLowerCase() === value.toLocaleLowerCase())?.[0] ?? "Personalizada";

  useLayoutEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const anchor = buttonRef.current;
      if (!anchor) return;
      const rect = anchor.getBoundingClientRect();
      const popup = popoverRef.current;
      const width = popup?.offsetWidth || 224;
      const height = popup?.offsetHeight || 224;
      const padding = 8;
      const gap = 4;
      const below = window.innerHeight - rect.bottom - padding;
      const above = rect.top - padding;
      const top = below >= height + gap || below >= above
        ? Math.min(rect.bottom + gap, window.innerHeight - height - padding)
        : Math.max(padding, rect.top - height - gap);
      const left = Math.max(padding, Math.min(rect.left, window.innerWidth - width - padding));
      setPosition({ top, left });
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !popoverRef.current?.contains(target)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setOpen(false); buttonRef.current?.focus(); }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("pointerdown", onPointerDown); document.removeEventListener("keydown", onKeyDown); };
  }, [open]);

  return <div ref={rootRef} className="relative inline-flex min-w-0">
    <button ref={buttonRef} type="button" aria-label={label} aria-haspopup="listbox" aria-expanded={open} disabled={disabled} onClick={() => { setPosition(null); setOpen((current) => !current); }} className="inline-flex min-h-10 min-w-32 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00a83e] disabled:opacity-50">
      <span aria-hidden="true" className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/10" style={{ backgroundColor: value || "#00a83e" }} />
      <span className="truncate">{selectedLabel}</span><ChevronDown size={13} className="ml-auto shrink-0 text-slate-400" />
    </button>
    {open && typeof document !== "undefined" && createPortal(<div ref={popoverRef} role="listbox" aria-label="Cores disponíveis" className="fixed z-[var(--layer-popover)] grid max-h-[min(14rem,calc(100dvh-1rem))] w-56 grid-cols-2 gap-1 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-xl" style={{ top: position?.top ?? 0, left: position?.left ?? 0, visibility: position ? "visible" : "hidden" }}>
      {CRM_COLOR_PALETTE.map(([name, color]) => <button key={color} type="button" role="option" aria-selected={value.toLocaleLowerCase() === color} onClick={() => { onChange(color); setOpen(false); }} className={`flex min-h-9 items-center gap-2 rounded-lg px-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00a83e] ${value.toLocaleLowerCase() === color ? "bg-emerald-50" : ""}`}>
        <span aria-hidden="true" className="h-3.5 w-3.5 rounded-full border border-black/10" style={{ backgroundColor: color }} />{name}{value.toLocaleLowerCase() === color && <Check size={13} className="ml-auto text-emerald-700" />}
      </button>)}
      <label className="col-span-2 flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
        <span aria-hidden="true" className="h-3.5 w-3.5 rounded-full border border-slate-300" style={{ backgroundColor: value }} />Personalizada
        <input aria-label="Cor personalizada" type="color" value={/^#[\da-f]{6}$/iu.test(value) ? value : "#00a83e"} onChange={(event) => onChange(event.target.value)} className="ml-auto h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0" />
      </label>
    </div>, document.body)}
  </div>;
}
