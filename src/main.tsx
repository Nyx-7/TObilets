import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {setupServiceWorkerUpdates} from './utils/swUpdater.ts';

createRoot(document.getElementById('root')!).render(<App />);

if (import.meta.env.PROD) {
  setupServiceWorkerUpdates();
}
