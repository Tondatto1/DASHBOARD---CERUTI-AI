import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal, UserRound } from 'lucide-react';
import type { CrmCustomer } from '../../dashboard/crm/api';
import { placeCustomerMenu } from '../../dashboard/crm/customer-menu';
import { formatFullName, formatShortName } from '../../dashboard/user-name';

export function CRMCustomerCard({ customer, selected, isOwner, canEdit, ownerName, ownerPeers = [], menuOpen: controlledMenuOpen, onMenuOpenChange, onOpen, onEdit }: {
  customer: CrmCustomer; selected: boolean; isOwner: boolean; canEdit: boolean; ownerName?: string | null; ownerPeers?: readonly string[];
  menuOpen?: boolean; onMenuOpenChange?: (open: boolean) => void; onOpen: () => void; onEdit: () => void;
}) {
  const [internalMenuOpen, setInternalMenuOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState<{ top: number; left: number } | null>(null);
  const menuOpen = controlledMenuOpen ?? internalMenuOpen;
  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const updateMenuOpen = (open: boolean) => {
    if (controlledMenuOpen === undefined) setInternalMenuOpen(open);
    onMenuOpenChange?.(open);
  };
  const closeMenu = (restoreFocus = false) => {
    updateMenuOpen(false);
    if (restoreFocus) requestAnimationFrame(() => triggerRef.current?.focus());
  };
  const kind = customer.personKind === 'PERSON' ? 'Pessoa' : customer.personKind === 'COMPANY' ? 'Empresa' : null;
  const fullOwnerName = ownerName ? formatFullName(ownerName) : '';
  const compactOwnerName = ownerName ? formatShortName(ownerName, ownerPeers) : '';

  useLayoutEffect(() => {
    if (!menuOpen || !triggerRef.current || !menuRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    setMenuPosition(placeCustomerMenu(rect, { width: menuRef.current.offsetWidth, height: menuRef.current.offsetHeight }, { width: window.innerWidth, height: window.innerHeight }));
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !triggerRef.current?.contains(target)) closeMenu();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); closeMenu(true); }
    };
    const reposition = () => {
      const anchor = triggerRef.current?.getBoundingClientRect();
      const menu = menuRef.current;
      if (anchor && menu) setMenuPosition(placeCustomerMenu(anchor, { width: menu.offsetWidth, height: menu.offsetHeight }, { width: window.innerWidth, height: window.innerHeight }));
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
    };
  }, [menuOpen]);

  const menu = menuOpen && <div ref={menuRef} id={menuId} role="menu" aria-label={`Ações para ${customer.displayName}`} onKeyDown={(event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const items = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
    if (!items.length) return;
    event.preventDefault();
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    const direction = event.key === 'ArrowDown' ? 1 : -1;
    items[index < 0 ? (direction > 0 ? 0 : items.length - 1) : (index + direction + items.length) % items.length]?.focus();
  }} style={menuPosition ? { top: menuPosition.top, left: menuPosition.left } : { top: 0, left: 0, visibility: 'hidden' }} className="fixed z-[var(--layer-popover)] max-h-[calc(100dvh-1rem)] min-w-48 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl ring-1 ring-slate-900/5">
    <button type="button" role="menuitem" className="block min-h-9 w-full rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:ring-2 focus-visible:ring-[#00a83e]" onClick={() => { closeMenu(true); onOpen(); }}>Visualizar detalhes</button>
    {canEdit && <button type="button" role="menuitem" className="block min-h-9 w-full rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:ring-2 focus-visible:ring-[#00a83e]" onClick={() => { closeMenu(true); onEdit(); }}>Editar</button>}
  </div>;

  return <article className="relative rounded-xl">
    <button type="button" onClick={onOpen} aria-current={selected ? 'true' : undefined} className={`w-full rounded-xl border-l-2 px-3 py-2.5 pr-11 text-left transition-colors ${selected ? 'border-emerald-600 bg-emerald-50/70' : 'border-transparent hover:bg-slate-50'}`}>
      <span className="flex items-center gap-2"><span className="block truncate text-sm font-semibold text-slate-800">{customer.displayName}</span>{customer.archivedAt && <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">Arquivado</span>}</span>
      <span className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
        {kind && <span>{kind}</span>}{kind && <span aria-hidden="true">·</span>}
        <span className="font-mono text-[10px] text-slate-400">#{customer.id.slice(-6)}</span>
      </span>
      <span className="mt-1 flex items-center gap-1 text-[11px] text-slate-500"><UserRound size={12} aria-hidden="true" />{isOwner ? (ownerName ? <span title={fullOwnerName} aria-label={`Responsável: ${fullOwnerName}`}>Responsável: {compactOwnerName}</span> : 'Sem responsável') : 'Na minha carteira'}</span>
    </button>
    <button ref={triggerRef} type="button" aria-label={`Ações para ${customer.displayName}`} aria-haspopup="menu" aria-expanded={menuOpen} aria-controls={menuOpen ? menuId : undefined} onClick={() => { setMenuPosition(null); updateMenuOpen(!menuOpen); }} className="absolute right-2 top-2 rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600"><MoreHorizontal size={17} /></button>
    {menuOpen && typeof document !== 'undefined' ? createPortal(menu, document.body) : null}
  </article>;
}
