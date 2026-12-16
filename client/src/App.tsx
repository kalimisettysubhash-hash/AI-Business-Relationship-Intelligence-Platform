import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from './components/Layout';
import { FloatingAssistant } from './components/FloatingAssistant';
import { OverviewPage } from './pages/OverviewPage';
import { CustomersPage } from './pages/CustomersPage';
import { CustomerDetailPage } from './pages/CustomerDetailPage';
import { InteractionsPage } from './pages/InteractionsPage';
import { CommitmentsPage } from './pages/CommitmentsPage';
import { BriefingsPage } from './pages/BriefingsPage';
import { InsightsPage } from './pages/InsightsPage';
import { MemoryCenterPage } from './pages/MemoryCenterPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<OverviewPage />} />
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
      <FloatingAssistant />
    </BrowserRouter>
  );
}

export default App;
