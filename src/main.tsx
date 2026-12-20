import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {registerMrfQrWebMcpTools} from './lib/webmcp';

registerMrfQrWebMcpTools();

createRoot(document.getElementById('root')!).render(<App />);
