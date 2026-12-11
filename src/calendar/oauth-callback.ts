import type { CalendarProvider } from './types';

export type OAuthCallbackResult = {
  feedback: { status: 'success' | 'error'; provider: CalendarProvider };
  cleanUrl: string;
  source?: 'AGENT_CAMPO';
  resultToken?: string | null;
};

export function parseOAuthCallback(value: string): OAuthCallbackResult | null {
  const url = new URL(value, 'https://dashboard.ceruti.local');
  const status = url.searchParams.get('calendarOAuth');
  const selectedProvider = url.searchParams.get('provider');
  if ((status !== 'success' && status !== 'error') || (selectedProvider !== 'google' && selectedProvider !== 'microsoft')) return null;
  const agentCampo = url.searchParams.get('source') === 'agent_campo' || url.searchParams.has('resultToken');
  const resultToken = url.searchParams.get('resultToken');
  url.searchParams.delete('calendarOAuth');
  url.searchParams.delete('provider');
  url.searchParams.delete('code');
  if (agentCampo) {
    url.searchParams.delete('source');
    url.searchParams.delete('resultToken');
  }
  return {
    feedback: { status, provider: selectedProvider },
    cleanUrl: `${url.pathname}${url.search}${url.hash}`,
    ...(agentCampo ? { source: 'AGENT_CAMPO' as const, resultToken: resultToken && /^[0-9a-f]{64}$/u.test(resultToken) ? resultToken : null } : {}),
  };
}
