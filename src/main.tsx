import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { takeDashboardAccessTokenFromLocation } from './auth/magic-link-url.ts';
import './index.css';

const initialAccessToken = typeof window === 'undefined'
  ? null
  : takeDashboardAccessTokenFromLocation(window.location, window.history);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App initialMagicLinkToken={initialAccessToken} />
  </StrictMode>,
);
