export function dashboardEmailConfirmationToken(pathname: string, search: string): string | null {
  if (!pathname.replace(/\/+$/u, '').endsWith('/activate')) return null;
  const token = new URLSearchParams(search).get('token')?.trim();
  return token || null;
}
