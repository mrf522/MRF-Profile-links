import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {registerSW} from 'virtual:pwa-register';
import {registerMrfQrWebMcpTools} from './lib/webmcp';

registerSW({immediate: true});
registerMrfQrWebMcpTools();

createRoot(document.getElementById('root')!).render(<App />);
