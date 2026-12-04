export type CustomerMenuRect = { top: number; right: number; bottom: number; left: number };

export function toggleCustomerMenu(currentCustomerId: string | null, clickedCustomerId: string) {
  return currentCustomerId === clickedCustomerId ? null : clickedCustomerId;
}

export function placeCustomerMenu(anchor: CustomerMenuRect, menu: { width: number; height: number }, viewport: { width: number; height: number }) {
  const padding = 8;
  const gap = 4;
  const below = viewport.height - anchor.bottom - padding;
  const above = anchor.top - padding;
  const top = below >= menu.height + gap || below >= above
    ? Math.min(anchor.bottom + gap, viewport.height - menu.height - padding)
    : Math.max(padding, anchor.top - menu.height - gap);
  const left = Math.max(padding, Math.min(anchor.right - menu.width, viewport.width - menu.width - padding));
  return { top, left };
}
