import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { takeDashboardAccessTokenFromLocation } from './auth/magic-link-url.ts';
import { takeAgentCampoCalendarTicket, takeAgentCampoOAuthCallback } from './calendar/agent-campo-connect.ts';
import './index.css';

const initialAccessToken = typeof window === 'undefined'
  ? null
  : takeDashboardAccessTokenFromLocation(window.location, window.history);
const initialCalendarConnectTicket = typeof window === 'undefined'
  ? null
  : takeAgentCampoCalendarTicket(window.location, window.history);
const initialAgentCampoOAuthCallback = typeof window === 'undefined'
  ? null
  : takeAgentCampoOAuthCallback(window.location, window.history, (() => {
    try { return window.sessionStorage; }
    catch { return undefined; }
  })());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App
      initialMagicLinkToken={initialAccessToken}
      initialCalendarConnectTicket={initialCalendarConnectTicket}
      initialAgentCampoOAuthCallback={initialAgentCampoOAuthCallback ?? undefined}
    />
  </StrictMode>,
);
