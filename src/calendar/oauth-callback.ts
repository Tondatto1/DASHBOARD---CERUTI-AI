import type { CalendarProvider } from './types';

export type OAuthCallbackResult = {
  feedback: { status: 'success' | 'error'; provider: CalendarProvider };
  cleanUrl: string;
};

export function parseOAuthCallback(value: string): OAuthCallbackResult | null {
  const url = new URL(value, 'https://dashboard.ceruti.local');
  const status = url.searchParams.get('calendarOAuth');
  const selectedProvider = url.searchParams.get('provider');
  if ((status !== 'success' && status !== 'error') || (selectedProvider !== 'google' && selectedProvider !== 'microsoft')) return null;
  url.searchParams.delete('calendarOAuth');
  url.searchParams.delete('provider');
  url.searchParams.delete('code');
  return {
    feedback: { status, provider: selectedProvider },
    cleanUrl: `${url.pathname}${url.search}${url.hash}`,
  };
}
