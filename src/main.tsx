import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// self-hosted fonts (offline-safe; latin subsets only to keep precache lean)
import '@fontsource/big-shoulders-display/latin-700';
import '@fontsource/big-shoulders-display/latin-800';
import '@fontsource/jetbrains-mono/latin-400';
import '@fontsource/jetbrains-mono/latin-500';
import '@fontsource/jetbrains-mono/latin-700';
import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import { App } from './App';

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('#root missing from index.html');

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
