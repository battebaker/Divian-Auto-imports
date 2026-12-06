import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import AdminSiteApp from './AdminSiteApp.tsx';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';
import './index.css';

registerSW({immediate: true});

createRoot(document.getElementById('admin-root')!).render(
  <ErrorBoundary>
    <AdminSiteApp />
  </ErrorBoundary>
);
