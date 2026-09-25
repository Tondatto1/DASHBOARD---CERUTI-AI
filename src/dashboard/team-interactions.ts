import { teamMemberCapabilities, type TeamMember } from './team';

type Scheduler = {
  setTimeout(callback: () => void, delayMs: number): unknown;
  clearTimeout(handle: unknown): void;
};

const browserScheduler: Scheduler = {
  setTimeout: (callback, delayMs) => globalThis.setTimeout(callback, delayMs),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export function createDebouncedSearch<T>(
  request: (query: string) => Promise<T>,
  callbacks: {
    onResult(value: T): void;
    onError?(error: unknown): void;
    onLoading?(loading: boolean): void;
  },
  delayMs = 350,
  scheduler: Scheduler = browserScheduler,
) {
  let sequence = 0;
  let timer: unknown;

  function cancel() {
    sequence += 1;
    if (timer !== undefined) scheduler.clearTimeout(timer);
    timer = undefined;
    callbacks.onLoading?.(false);
  }

  function search(query: string) {
    sequence += 1;
    const current = sequence;
    if (timer !== undefined) scheduler.clearTimeout(timer);
    callbacks.onLoading?.(true);
    timer = scheduler.setTimeout(() => {
      timer = undefined;
      void request(query).then((result) => {
        if (current === sequence) callbacks.onResult(result);
      }).catch((error: unknown) => {
        if (current === sequence) callbacks.onError?.(error);
      }).finally(() => {
        if (current === sequence) callbacks.onLoading?.(false);
      });
    }, delayMs);
  }

  return { search, cancel, dispose: cancel };
}

export function teamMenuActions(member: TeamMember, actorMembershipId: string) {
  const capabilities = teamMemberCapabilities(member, actorMembershipId);
  return [
    ...(capabilities.editEmail ? [{ id: 'email', label: 'Alterar e-mail' }] : []),
    ...(capabilities.editPhone ? [{ id: 'phone', label: 'Alterar WhatsApp' }] : []),
    ...(capabilities.remove ? [{ id: 'remove', label: 'Excluir colaborador', destructive: true }] : []),
  ];
}

export function placeTeamMenu(
  anchor: { top: number; bottom: number; left: number; right: number },
  menu: { width: number; height: number },
  viewport: { width: number; height: number },
) {
  const margin = 8;
  const gap = 8;
  const below = viewport.height - anchor.bottom;
  const above = anchor.top;
  const side = below < menu.height + gap && above >= menu.height + gap ? 'top' : 'bottom';
  const desiredTop = side === 'top' ? anchor.top - menu.height - gap : anchor.bottom + gap;
  const maxLeft = Math.max(margin, viewport.width - menu.width - margin);
  return {
    side,
    top: Math.max(margin, Math.min(desiredTop, viewport.height - menu.height - margin)),
    left: Math.max(margin, Math.min(anchor.right - menu.width, maxLeft)),
  };
}

export function handleMenuKeydown(
  event: { key: string; preventDefault(): void },
  focusable: Array<{ focus(): void }>,
  activeIndex: number,
  close: () => void,
  trigger: { focus(): void },
) {
  if (event.key === 'Tab') {
    close();
    trigger.focus();
    return;
  }
  if (event.key === 'Escape') {
    event.preventDefault();
    close();
    trigger.focus();
    return;
  }
  if (!focusable.length) return;
  let next = -1;
  if (event.key === 'ArrowDown') next = (activeIndex + 1 + focusable.length) % focusable.length;
  if (event.key === 'ArrowUp') next = (activeIndex - 1 + focusable.length) % focusable.length;
  if (event.key === 'Home') next = 0;
  if (event.key === 'End') next = focusable.length - 1;
  if (next >= 0) {
    event.preventDefault();
    focusable[next].focus();
  }
}

export function isOutsideTeamMenu(target: unknown, menu: { contains(target: unknown): boolean }, trigger: { contains(target: unknown): boolean }) {
  return !menu.contains(target) && !trigger.contains(target);
}

export function focusCapacityTarget(target: {
  scrollIntoView(options: { behavior: ScrollBehavior; block: ScrollLogicalPosition }): void;
  focus(options: { preventScroll: boolean }): void;
}) {
  target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  target.focus({ preventScroll: true });
}

export function navigateToCollaboratorCapacity(selectTab: (tab: 'planos') => void, requestFocus: () => void) {
  selectTab('planos');
  requestFocus();
}

type Focusable = { focus(): void };
type KeyEvent = { key: string; shiftKey?: boolean; preventDefault(): void };

export function handleDialogKeydown(event: KeyEvent, focusable: Focusable[], active: Focusable | null, close: () => void) {
  if (event.key === 'Escape') {
    event.preventDefault();
    close();
    return;
  }
  if (event.key !== 'Tab') return;
  if (focusable.length === 0) {
    event.preventDefault();
    return;
  }
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && (active === first || !focusable.includes(active as Focusable))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (active === last || !focusable.includes(active as Focusable))) {
    event.preventDefault();
    first.focus();
  }
}

export function restoreOpenerFocus(element: {
  focus(options: { preventScroll: boolean }): void;
  isConnected?: boolean;
  getClientRects?: () => { length: number };
} | null) {
  if (!element || element.isConnected === false) return;
  if (typeof element.getClientRects === 'function' && element.getClientRects().length === 0) return;
  element.focus({ preventScroll: true });
}

export function shouldOpenTeamAddRequest(requestId: number, consumedId: number) {
  return requestId > consumedId;
}

export function focusFirstDialogControl(dialog: { querySelector(selector: string): { focus(): void } | null }) {
  const input = dialog.querySelector('input:not([disabled])');
  const first = input ?? dialog.querySelector('button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])');
  first?.focus();
  return first;
}

export function focusAnnouncementTarget(target: { focus(options: { preventScroll: boolean }): void }) {
  target.focus({ preventScroll: false });
}

export const teamResponsiveLayout = {
  cards: 'md:hidden',
  table: 'hidden md:block',
  tableContent: 'min-w-[960px]',
  tableViewport: 'overflow-x-auto',
  listViewport: 'max-h-[62vh] overflow-y-auto',
  desktopTable: 'hidden md:block',
  mobileCards: 'md:hidden',
  mobileDrawer: 'md:hidden',
} as const;
