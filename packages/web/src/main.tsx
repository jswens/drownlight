import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './ui/styles/base.css';
import './ui/styles/cards.css';
import './ui/styles/game.css';
import './ui/styles/sheets.css';
import './ui/styles/online.css';

/** `demo` builds play against bots on one device, with no server. Everything else talks to the server. */
const { App } = import.meta.env.MODE === 'demo' ? await import('./demo/App.tsx') : await import('./online/App.tsx');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
