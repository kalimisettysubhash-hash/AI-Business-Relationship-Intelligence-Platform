import { useEffect, useState, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ToastProvider } from './components/ui/Toast';
import { Layout } from './components/Layout';
import { api } from './api/client';
import { OverviewPage } from './pages/OverviewPage';
import { CustomersPage } from './pages/CustomersPage';
import { CustomerDetailPage } from './pages/CustomerDetailPage';
import { InteractionsPage } from './pages/InteractionsPage';
import { CommitmentsPage } from './pages/CommitmentsPage';
import { BriefingsPage } from './pages/BriefingsPage';
import { InsightsPage } from './pages/InsightsPage';
import { MemoryCenterPage } from './pages/MemoryCenterPage';
import { SettingsPage } from './pages/SettingsPage';
import { AiWorkspacePage } from './pages/AiWorkspacePage';
import { LandingPage, SignInPage, ForgotPasswordPage, ResetPasswordPage } from './pages/PublicPages';

function ProtectedApp({ children }: { children: (role: 'admin' | 'member') => ReactNode }) {
  const [role, setRole] = useState<'admin' | 'member' | null>(null);
  const [ready, setReady] = useState(false);
  const location = useLocation();
  useEffect(() => {
    api.session<{ authenticated: boolean; role: 'admin' | 'member' }>()
      .then((session) => setRole(session.role))
      .catch(() => setRole(null))
      .finally(() => setReady(true));
  }, []);
  if (!ready) return <div className="min-h-screen bg-slate-50" aria-label="Checking session" />;
  if (!role) return <Navigate to={`/sign-in?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  return <>{children(role)}</>;
}

function AppRoutes() {
  return <Routes>
    <Route path="/" element={<LandingPage />} />
    <Route path="/sign-in" element={<SignInPage />} />
    <Route path="/forgot-password" element={<ForgotPasswordPage />} />
    <Route path="/reset-password" element={<ResetPasswordPage />} />
    <Route path="/app/*" element={<ProtectedApp>{(role) => <Layout role={role}>
      <Routes>
        <Route index element={<Navigate to="/app/overview" replace />} />
        <Route path="chat" element={<AiWorkspacePage />} />
        <Route path="overview" element={<OverviewPage />} />
        <Route path="customers" element={<CustomersPage />} />
        <Route path="customers/:id" element={<CustomerDetailPage />} />
        <Route path="interactions" element={<InteractionsPage />} />
        <Route path="commitments" element={<CommitmentsPage />} />
        <Route path="briefings" element={<BriefingsPage />} />
        <Route path="insights" element={<InsightsPage />} />
        <Route path="memory" element={role === 'admin' ? <MemoryCenterPage /> : <Navigate to="/app/overview" replace />} />
        <Route path="settings" element={role === 'admin' ? <SettingsPage /> : <Navigate to="/app/overview" replace />} />
        <Route path="*" element={<Navigate to="/app/overview" replace />} />
      </Routes>
    </Layout>}</ProtectedApp>} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>;
}

export function App() {
  return <ToastProvider><BrowserRouter><AppRoutes /></BrowserRouter></ToastProvider>;
}

export default App;
