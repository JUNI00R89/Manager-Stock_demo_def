import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App.tsx';
import './styles/index.css';
import './styles/editorial.css';
import { startInstallListener } from './app/services/installApp';

// Antes de pintar: el aviso de instalar puede llegar apenas carga la página.
startInstallListener();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// En producción la app queda guardada en el equipo y abre aunque no haya internet (ver src/serviceWorker.js).
if (import.meta.env.PROD && 'serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js').catch(() => undefined));
}
