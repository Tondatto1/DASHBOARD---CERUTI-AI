import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';
import { handleMenuKeydown, isOutsideTeamMenu, placeTeamMenu } from '../../dashboard/team-interactions';

interface CalendarMenuItem {
  label: string;
  icon: ReactNode;
  onSelect: () => void;
  destructive?: boolean;
  disabled?: boolean;
  focusTriggerBeforeSelect?: boolean;
}

export function CalendarActionMenu({ label, icon, items, disabled = false, bordered = false }: {
  label: string;
  icon?: ReactNode;
  items: CalendarMenuItem[];
  disabled?: boolean;
  bordered?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const close = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) requestAnimationFrame(() => triggerRef.current?.focus());
  };

  useLayoutEffect(() => {
    if (!open || !triggerRef.current || !menuRef.current) return;
    const next = placeTeamMenu(triggerRef.current.getBoundingClientRect(), menuRef.current.getBoundingClientRect(), { width: window.innerWidth, height: window.innerHeight });
    setPosition({ top: next.top, left: next.left });
  }, [open, items.length]);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (menuRef.current && triggerRef.current && isOutsideTeamMenu(event.target, menuRef.current, triggerRef.current)) close();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); close(true); }
    };
    const closeOnScroll = (event: Event) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) close();
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    window.addEventListener('scroll', closeOnScroll, true);
    const focusFrame = requestAnimationFrame(() => menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not([disabled])')?.focus());
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
      window.removeEventListener('scroll', closeOnScroll, true);
      cancelAnimationFrame(focusFrame);
    };
  }, [open]);

  return <>
    <button ref={triggerRef} type="button" disabled={disabled} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => { setPosition(null); setOpen((value) => !value); }} className={`inline-flex min-h-9 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:opacity-50 ${bordered ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50' : 'text-slate-600 hover:bg-slate-100'}`}>
      {icon}{label}<ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
    </button>
    {open && createPortal(<div ref={menuRef} id={id} role="menu" aria-label={label} style={position ? { top: position.top, left: position.left } : { top: 0, left: 0, visibility: 'hidden' }} onKeyDown={(event) => {
      const focusable = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([disabled])') ?? [])];
      handleMenuKeydown(event, focusable, focusable.indexOf(document.activeElement as HTMLButtonElement), () => close(), triggerRef.current ?? { focus() {} });
    }} className="fixed z-[var(--layer-popover)] max-h-[calc(100vh-1rem)] min-w-44 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg ring-1 ring-slate-900/5">
      {items.map((item) => <button key={item.label} type="button" role="menuitem" disabled={item.disabled} onClick={() => {
        if (item.focusTriggerBeforeSelect) {
          triggerRef.current?.focus();
          close();
          item.onSelect();
        } else {
          close(true);
          item.onSelect();
        }
      }} className={`flex min-h-9 w-full items-center gap-2 rounded-md px-2.5 text-left text-[13px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:opacity-50 ${item.destructive ? 'text-red-700 hover:bg-red-50' : 'text-slate-700 hover:bg-slate-50'}`}>{item.icon}{item.label}</button>)}
    </div>, document.body)}
  </>;
}
