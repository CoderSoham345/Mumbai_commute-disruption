import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { listenForInstallPrompt } from './utils/installPrompt';

listenForInstallPrompt(window);

createRoot(document.getElementById('root')!).render(<App />);
