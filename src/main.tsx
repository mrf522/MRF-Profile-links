import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {registerSW} from 'virtual:pwa-register';
import {registerMrfQrWebMcpTools} from './lib/webmcp';

declare global {
  interface Window {
    __mrfqrUpdateSW?: (reloadPage?: boolean) => Promise<void>;
  }
}

const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    window.dispatchEvent(new CustomEvent('mrfqr:sw-need-refresh'));
  },
  onOfflineReady() {
    window.dispatchEvent(new CustomEvent('mrfqr:sw-offline-ready'));
  },
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return;
    // Periodically check for a newer service worker while online
    window.setInterval(() => {
      if (navigator.onLine) {
        void registration.update().catch(() => {});
      }
    }, 30 * 60 * 1000);
  },
  onRegisterError() {
    // Non-fatal in environments that restrict service workers
  },
});

window.__mrfqrUpdateSW = updateSW;

registerMrfQrWebMcpTools();

createRoot(document.getElementById('root')!).render(<App />);
