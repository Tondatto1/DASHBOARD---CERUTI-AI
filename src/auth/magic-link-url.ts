export interface MagicLinkLocation {
  pathname: string;
  search: string;
  hash: string;
}

export interface MagicLinkHistory {
  state: unknown;
  replaceState(data: unknown, unused: string, url?: string | URL | null): void;
}

/** Reads an access token only on the supported public access paths and removes its fragment. */
export function takeDashboardAccessTokenFromLocation(location: MagicLinkLocation, history: MagicLinkHistory) {
  if (location.pathname !== "/acesso" && location.pathname !== "/ativar-conta") return null;

  const fragment = location.hash.startsWith("#") ? location.hash.slice(1) : location.hash;
  const token = new URLSearchParams(fragment).get("token")?.trim() || null;
  if (location.hash) history.replaceState(history.state, "", `${location.pathname}${location.search}`);
  return token;
}

/** Backwards-compatible Magic Link helper. */
export function takeMagicLinkTokenFromLocation(location: MagicLinkLocation, history: MagicLinkHistory) {
  if (location.pathname !== "/acesso") return null;
  return takeDashboardAccessTokenFromLocation(location, history);
}
