import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { FanLivePortal } from './components/fan-portal/FanLivePortal.tsx';
import './index.css';

const isFanPortal =
  typeof window !== 'undefined' &&
  (window.location.pathname.startsWith('/fan-demo') ||
    new URLSearchParams(window.location.search).get('mode') === 'fan');

createRoot(document.getElementById('root')!).render(
  isFanPortal ? <FanLivePortal /> : <App />
);
