import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  FileText,
  MessageSquare,
  ArrowRight,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  BrainCircuit,
  Users,
  TrendingUp,
  Clock,
  ShieldAlert,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts';
import { api } from '../api/client';
import type { Commitment, Insight, Interaction, SystemStatus } from '../types';
import { Badge, statusVariant } from '../components/ui/Badge';
import { CompanyAvatar } from '../components/ui/CompanyAvatar';
import { useToast } from '../components/ui/Toast';

interface DashboardData {
  metrics: {
    totalCustomers: number;
    activeRelationships: number;
    pendingCommitments: number;
    overdueCommitments: number;
    interactionsRecorded: number;
    highRiskRelationships: number;
  };
  customerHealthChart: Array<{
    id: number;
    name: string;
    healthScore: number;
    status: string;
    interactions: number;
  }>;
  pendingCommitments: Commitment[];
  recentInteractions: Interaction[];
  insights: Insight[];
  systemStatus: SystemStatus;
}

export function OverviewPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [displayName, setDisplayName] = useState('Alex Rivera');
  const navigate = useNavigate();
  const { notify } = useToast();

  const loadDashboard = async () => {
    try {
      setError('');
      const [res, settings] = await Promise.all([
        api.get<DashboardData>('/dashboard'),
        api
          .get<{ user?: { name: string } }>('/settings')
          .catch(() => ({ user: undefined })),
      ]);
      setData(res);
      if (settings.user?.name) setDisplayName(settings.user.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load command center');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const handleQuickComplete = async (cm: Commitment) => {
    setUpdatingId(cm.id);
    try {
      await api.put(`/commitments/${cm.id}`, { status: 'completed' });
      notify(`Marked "${cm.title}" as completed`);
      await loadDashboard();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update commitment';
      setError(msg);
      notify(msg, 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-28 bg-white rounded-2xl border border-slate-200" />
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-20 bg-white rounded-xl border border-slate-200" />
          ))}
        </div>
        <div className="h-80 bg-white rounded-2xl border border-slate-200" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 bg-white rounded-xl border border-rose-200 text-rose-700 text-sm">
        {error || 'Unable to load overview.'}
      </div>
    );
  }

  const { metrics, insights, pendingCommitments, recentInteractions, customerHealthChart, systemStatus } = data;
  const topAlert = insights.find((i) => i.severity === 'high');
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const firstName = displayName.trim().split(/\s+/)[0] || 'there';

  const dailyBriefSummary = [
    `Tracking ${metrics.totalCustomers} customer relationships (${metrics.activeRelationships} active/expanding) across ${metrics.interactionsRecorded} recorded interactions.`,
    metrics.overdueCommitments > 0
      ? `${metrics.overdueCommitments} overdue commitment(s) and ${metrics.highRiskRelationships} high-risk account(s) require immediate follow-up.`
      : `All commitments are currently on track with ${metrics.pendingCommitments} open item(s).`,
    topAlert ? `Top priority: ${topAlert.title}.` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const kpis = [
    { label: 'Total Accounts', value: metrics.totalCustomers, tone: 'text-[#111827]', icon: Users, iconBg: 'bg-slate-100 text-slate-600', onClick: () => navigate('/customers') },
    { label: 'Active & Expanding', value: metrics.activeRelationships, tone: 'text-[#10B981]', icon: TrendingUp, iconBg: 'bg-emerald-50 text-[#10B981]', onClick: () => navigate('/customers') },
    { label: 'Interactions Logged', value: metrics.interactionsRecorded, tone: 'text-[#4F46E5]', icon: MessageSquare, iconBg: 'bg-indigo-50 text-[#4F46E5]', onClick: () => navigate('/interactions') },
    { label: 'Pending Promises', value: metrics.pendingCommitments, tone: 'text-[#F59E0B]', icon: Clock, iconBg: 'bg-amber-50 text-[#F59E0B]', onClick: () => navigate('/commitments') },
    { label: 'Overdue Promises', value: metrics.overdueCommitments, tone: 'text-[#EF4444]', icon: AlertTriangle, iconBg: 'bg-rose-50 text-[#EF4444]', onClick: () => navigate('/commitments') },
    { label: 'High-Risk Accounts', value: metrics.highRiskRelationships, tone: 'text-[#EF4444]', icon: ShieldAlert, iconBg: 'bg-rose-50 text-[#EF4444]', onClick: () => navigate('/insights') },
  ];

  return (
    <div className="space-y-6">
      {/* Personalized Welcome & Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              {greeting}, {firstName}
            </h1>
            <Badge dot variant={systemStatus.hindsight.connected ? 'emerald' : 'amber'}>
              {systemStatus.hindsight.connected
                ? `Hindsight ${systemStatus.hindsight.mode}`
                : 'Demo Memory Mode'}
            </Badge>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Your relationships. Remembered. Understood. — Here is your relationship intelligence briefing for today.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/customers?new=1')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200/90 rounded-lg text-slate-700 hover:bg-slate-50 shadow-2xs transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> Add Customer
          </button>
          <button
            type="button"
            onClick={() => navigate('/briefings')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200/90 rounded-lg text-slate-700 hover:bg-slate-50 shadow-2xs transition-colors"
          >
            <FileText className="w-3.5 h-3.5" /> Prepare Briefing
          </button>
          <button
            type="button"
            onClick={() => navigate('/interactions?new=1')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 shadow-xs transition-colors"
          >
            <MessageSquare className="w-3.5 h-3.5" /> Record Interaction
          </button>
        </div>
      </div>

      {/* AI Daily Relationship Summary */}
      <div className="bg-white rounded-2xl border border-indigo-200/70 p-4 sm:p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center shrink-0">
            <BrainCircuit className="w-4.5 h-4.5 text-indigo-600" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-900">Daily Relationship Intelligence Summary</span>
              <Badge variant="indigo">Grounded in customer records</Badge>
            </div>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">{dailyBriefSummary}</p>
          </div>
        </div>
        {topAlert?.customer_id && (
          <button
            type="button"
            onClick={() => navigate(`/customers/${topAlert.customer_id}`)}
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors self-start sm:self-center"
          >
            Inspect {topAlert.company_name} <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {kpis.map((k) => (
          <button
            key={k.label}
            type="button"
            onClick={k.onClick}
            className="text-left bg-white rounded-xl border border-[#E2E8F0] p-3.5 hover:border-indigo-300 hover:shadow-xs transition-all"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-medium text-[#64748B]">{k.label}</div>
              <div className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${k.iconBg}`}>
                <k.icon className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className={`text-2xl font-semibold tabular-nums mt-1.5 ${k.tone}`}>{k.value}</div>
          </button>
        ))}
      </div>

      {/* Main Command Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 7 cols: Recommendations + Health Chart */}
        <div className="lg:col-span-7 space-y-6">
          {/* Actionable AI Recommendations & Alerts */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-600" />
                <h2 className="text-sm font-semibold text-slate-900">Priority Alerts & AI Recommendations</h2>
              </div>
              <button
                type="button"
                onClick={() => navigate('/insights')}
                className="text-xs font-medium text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1"
              >
                All insights <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            <div className="space-y-2.5">
              {insights.slice(0, 4).map((ins) => (
                <div
                  key={ins.id}
                  onClick={() => ins.customer_id && navigate(`/customers/${ins.customer_id}`)}
                  className="p-3.5 rounded-xl border border-slate-200/70 bg-slate-50/50 hover:bg-white hover:border-indigo-200 cursor-pointer transition-all"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2">
                      <Badge dot variant={statusVariant(ins.severity)}>
                        {ins.severity}
                      </Badge>
                      <span className="text-xs font-semibold text-slate-900">{ins.title}</span>
                    </div>
                    <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">
                      {ins.evidence_type === 'data_backed' ? 'Data-Backed' : 'Suggestion'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{ins.description}</p>
                  <div className="mt-2 text-[11px] font-medium text-indigo-700">
                    Next action: {ins.recommended_action}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Relationship Health Chart */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Portfolio Relationship Health</h2>
                <p className="text-xs text-slate-500">Health score (0–100) across tracked accounts</p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/customers')}
                className="text-xs font-medium text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1"
              >
                Directory <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={customerHealthChart} margin={{ top: 6, right: 8, left: -20, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #E2E8F0',
                      boxShadow: '0 4px 12px rgba(15,23,42,0.08)',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="healthScore" name="Health Score" radius={[6, 6, 0, 0]} maxBarSize={40}>
                    {customerHealthChart.map((entry) => (
                      <Cell
                        key={entry.id}
                        fill={entry.healthScore >= 75 ? '#4F46E5' : entry.healthScore >= 60 ? '#F59E0B' : '#E11D48'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Right 5 cols: Commitments + Recent Interactions */}
        <div className="lg:col-span-5 space-y-6">
          {/* Upcoming & Overdue Commitments */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-900">Commitments Queue</h2>
              <button
                type="button"
                onClick={() => navigate('/commitments')}
                className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
              >
                Manage all
              </button>
            </div>
            {pendingCommitments.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">No open commitments.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {pendingCommitments.slice(0, 5).map((cm) => (
                  <div key={cm.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {cm.status === 'overdue' && <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />}
                        <span className="text-xs font-semibold text-slate-900 truncate">{cm.title}</span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                        <Badge variant={statusVariant(cm.status)}>{cm.status}</Badge>
                        <span className="text-[11px] text-slate-500">
                          {cm.company_name} · Due: {cm.due_date || 'Unspecified'}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={updatingId === cm.id}
                      onClick={() => handleQuickComplete(cm)}
                      className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200/80 rounded-lg hover:bg-emerald-100 disabled:opacity-50 transition-colors"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      {updatingId === cm.id ? '...' : 'Done'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent Interactions */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-900">Recent Interactions</h2>
              <button
                type="button"
                onClick={() => navigate('/interactions')}
                className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
              >
                Timeline
              </button>
            </div>
            {recentInteractions.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">No interactions recorded yet.</p>
            ) : (
              <div className="space-y-2.5">
                {recentInteractions.slice(0, 4).map((it) => (
                  <div
                    key={it.id}
                    onClick={() => navigate(`/customers/${it.customer_id}`)}
                    className="p-3 rounded-xl border border-slate-100 bg-slate-50/50 hover:bg-white hover:border-slate-200 cursor-pointer transition-all"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <CompanyAvatar name={it.company_name || 'Account'} size="sm" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate">{it.subject}</div>
                          <div className="text-[11px] text-slate-500">{it.company_name}</div>
                        </div>
                      </div>
                      <span className="text-[11px] text-slate-400 shrink-0">
                        {it.interaction_date.split('T')[0]}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-2 line-clamp-2">
                      {it.ai_summary || it.raw_notes}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
