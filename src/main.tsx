import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { FanLivePortal } from './components/fan-portal/FanLivePortal.tsx';
import { ClientConnectPortal } from './components/onboarding/ClientConnectPortal.tsx';
import './index.css';

const pathname = typeof window !== 'undefined' ? window.location.pathname : '';
const searchParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;

const isFanPortal = pathname.startsWith('/fan-demo') || searchParams?.get('mode') === 'fan';
const isClientConnect = pathname.startsWith('/conectar') || searchParams?.get('mode') === 'conectar';

createRoot(document.getElementById('root')!).render(
  isClientConnect ? <ClientConnectPortal /> : isFanPortal ? <FanLivePortal /> : <App />
);
