import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { takeMagicLinkTokenFromLocation } from './auth/magic-link-url.ts';
import './index.css';

const initialMagicLinkToken = typeof window === 'undefined'
  ? null
  : takeMagicLinkTokenFromLocation(window.location, window.history);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App initialMagicLinkToken={initialMagicLinkToken} />
  </StrictMode>,
);
