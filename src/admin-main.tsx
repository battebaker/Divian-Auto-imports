import {createRoot} from 'react-dom/client';
import AdminSiteApp from './AdminSiteApp.tsx';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';
import './index.css';

createRoot(document.getElementById('admin-root')!).render(
  <ErrorBoundary>
    <AdminSiteApp />
  </ErrorBoundary>
);
