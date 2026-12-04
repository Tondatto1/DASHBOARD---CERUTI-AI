import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Mail, MoreVertical, Phone, Trash2 } from 'lucide-react';

import { handleMenuKeydown, isOutsideTeamMenu, placeTeamMenu, teamMenuActions } from '../dashboard/team-interactions';
import type { TeamMember } from '../dashboard/team';
import { formatFullName } from '../dashboard/user-name';

type Props = {
  member: TeamMember;
  actorMembershipId: string;
  disabled: boolean;
  onEditEmail(): void;
  onEditPhone(): void;
  onRemove(): void;
  permissions?: { editEmail: boolean; editPhone: boolean; remove: boolean };
  hideWhenEmpty?: boolean;
};

export function TeamMemberActionsMenu({ member, actorMembershipId, disabled, onEditEmail, onEditPhone, onRemove, permissions, hideWhenEmpty = false }: Props) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const actions = permissions ? [
    ...(permissions.editEmail ? [{ id: 'email' as const, label: 'Alterar e-mail' }] : []),
    ...(permissions.editPhone ? [{ id: 'phone' as const, label: 'Alterar WhatsApp' }] : []),
    ...(permissions.remove ? [{ id: 'remove' as const, label: 'Excluir colaborador', destructive: true }] : []),
  ] : teamMenuActions(member, actorMembershipId);

  function close(restoreFocus = false) {
    setOpen(false);
    if (restoreFocus) requestAnimationFrame(() => triggerRef.current?.focus());
  }

  useLayoutEffect(() => {
    if (!open || !triggerRef.current || !menuRef.current) return;
    const anchor = triggerRef.current.getBoundingClientRect();
    const menu = menuRef.current.getBoundingClientRect();
    const next = placeTeamMenu(anchor, menu, { width: window.innerWidth, height: window.innerHeight });
    setPosition({ top: next.top, left: next.left });
  }, [open, actions.length]);

  useEffect(() => {
    if (!open) return;
    const menu = menuRef.current;
    const closeOutside = (event: PointerEvent) => {
      if (menu && triggerRef.current && isOutsideTeamMenu(event.target, menu, triggerRef.current)) close();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        close(true);
      }
    };
    const closeOnScroll = (event: Event) => {
      if (menu && !menu.contains(event.target as Node)) close();
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    window.addEventListener('scroll', closeOnScroll, true);
    const firstFrame = requestAnimationFrame(() => menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus());
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
      window.removeEventListener('scroll', closeOnScroll, true);
      cancelAnimationFrame(firstFrame);
    };
  }, [open]);

  if (!actions.length) return hideWhenEmpty ? null : <span className="text-slate-300" aria-hidden="true">—</span>;

  const closeThen = (action: () => void) => {
    close();
    triggerRef.current?.focus();
    action();
  };

  const activeIndex = () => [...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])]
    .indexOf(document.activeElement as HTMLButtonElement);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={`Ações de ${formatFullName(member.name)}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={`team-actions-${member.membershipId}`}
        onClick={() => { setPosition(null); setOpen((value) => !value); }}
        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 disabled:opacity-50 lg:min-h-9 lg:min-w-9"
      >
        <MoreVertical className="h-5 w-5" aria-hidden="true" />
      </button>
      {open && createPortal(
        <div
          ref={menuRef}
          role="menu"
          id={`team-actions-${member.membershipId}`}
          aria-label={`Ações de ${formatFullName(member.name)}`}
          style={position ? { top: position.top, left: position.left } : { top: 0, left: 0, visibility: 'hidden' }}
          onKeyDown={(event) => handleMenuKeydown(event, [...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])], activeIndex(), () => close(), triggerRef.current ?? { focus() {} })}
          className="fixed z-[var(--layer-popover)] max-h-[calc(100vh-1rem)] min-w-52 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 text-left shadow-xl ring-1 ring-slate-900/5"
        >
          {actions.map((action) => (
            <button
              key={action.id}
              type="button"
              role="menuitem"
              disabled={disabled}
              onClick={() => closeThen(action.id === 'email' ? onEditEmail : action.id === 'phone' ? onEditPhone : onRemove)}
              className={`flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 disabled:opacity-50 ${action.destructive ? 'mt-1 border-t border-slate-100 pt-2.5 text-red-600 hover:bg-red-50' : 'text-slate-700 hover:bg-slate-50'}`}
            >
              {action.id === 'email' ? <Mail className="h-4 w-4 text-emerald-700" aria-hidden="true" /> : action.id === 'phone' ? <Phone className="h-4 w-4 text-emerald-700" aria-hidden="true" /> : <Trash2 className="h-4 w-4 text-red-600" aria-hidden="true" />}
              {action.label}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
