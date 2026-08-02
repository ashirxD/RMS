/*
 * Renderer entry point.
 *
 * Import order is significant: Bootstrap's stylesheet must be evaluated before
 * the application stylesheet so that local rules win on equal specificity
 * without needing `!important`.
 */
import 'bootstrap/dist/css/bootstrap.min.css';
import '@/assets/styles/global.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from '@/App';

const rootElement = document.getElementById('root');

if (rootElement === null) {
  throw new Error('Renderer bootstrap failed: #root is missing from index.html.');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
