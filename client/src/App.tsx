import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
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

function AccessGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<'checking' | 'signed-out' | 'signed-in'>('checking');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api.session()
      .then(() => setState('signed-in'))
      .catch(() => setState('signed-out'));
  }, []);

  const signIn = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      await api.login(username, password);
      setState('signed-in');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed. Check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  if (state === 'checking') return <div className="min-h-screen bg-slate-50" aria-label="Checking session" />;
  if (state === 'signed-in') return <>{children}</>;

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <form onSubmit={signIn} className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Sign in to SupportMind AI</h1>
          <p className="mt-1 text-sm text-slate-500">Use the account configured for this deployment.</p>
        </div>
        <label className="block space-y-1 text-sm font-medium text-slate-700">
          Username
          <input autoComplete="username" required value={username} onChange={(event) => setUsername(event.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-normal" />
        </label>
        <label className="block space-y-1 text-sm font-medium text-slate-700">
          Password
          <input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-normal" />
        </label>
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        <button type="submit" disabled={submitting} className="w-full rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </main>
  );
}

export function App() {
  return (
    <ToastProvider>
      <AccessGate>
        <BrowserRouter>
          <Layout>
            <Routes>
              <Route path="/" element={<AiWorkspacePage />} />
              <Route path="/overview" element={<OverviewPage />} />
              <Route path="/customers" element={<CustomersPage />} />
              <Route path="/customers/:id" element={<CustomerDetailPage />} />
              <Route path="/interactions" element={<InteractionsPage />} />
              <Route path="/commitments" element={<CommitmentsPage />} />
              <Route path="/briefings" element={<BriefingsPage />} />
              <Route path="/insights" element={<InsightsPage />} />
              <Route path="/memory" element={<MemoryCenterPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Layout>
        </BrowserRouter>
      </AccessGate>
    </ToastProvider>
  );
}

export default App;
