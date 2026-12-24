import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {
  applyThemeToDocument,
  getSavedThemePreference,
  resolveTheme,
} from './hooks/useTheme.ts';
import { setupServiceWorkerUpdates } from './utils/swUpdater.ts';

// Synchronous CSP-safe theme initialization before first React render (no inline scripts in index.html)
applyThemeToDocument(resolveTheme(getSavedThemePreference()));

createRoot(document.getElementById('root')!).render(<App />);

if (import.meta.env.PROD) {
  setupServiceWorkerUpdates();
}
