import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, ArrowRight } from 'lucide-react';
import { api } from '../api/client';
import type { Customer, Insight } from '../types';
import { Badge, statusVariant } from '../components/ui/Badge';
import { CompanyAvatar } from '../components/ui/CompanyAvatar';
import { EmptyState } from '../components/ui/EmptyState';

export function InsightsPage() {
  const [insights, setInsights] = useState<Insight[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [severity, setSeverity] = useState('all');
  const [customerId, setCustomerId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const loadData = async () => {
    try {
      setLoading(true);
      const q = new URLSearchParams();
      if (severity !== 'all') q.set('severity', severity);
      if (customerId) q.set('customer_id', customerId);
      const [insRes, cuRes] = await Promise.all([
        api.get<{ insights: Insight[] }>(`/insights?${q.toString()}`),
        api.get<{ customers: Customer[] }>('/customers'),
      ]);
      setInsights(insRes.insights);
      setCustomers(cuRes.customers);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load insights');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [severity, customerId]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">AI Relationship Insights</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Actionable intelligence explaining what happened, why it matters, supporting evidence, and next steps.
          </p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/90 p-3 flex flex-wrap gap-2.5 shadow-2xs">
        <select
          value={severity}
          onChange={(e) => setSeverity(e.target.value)}
          className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
        >
          <option value="all">All Severities</option>
          <option value="high">High Priority</option>
          <option value="medium">Medium Priority</option>
          <option value="low">Low Priority</option>
        </select>
        <select
          value={customerId}
          onChange={(e) => setCustomerId(e.target.value)}
          className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
        >
          <option value="">All Customers</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.company_name}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">{error}</div>
      )}

      {loading ? (
        <div className="h-64 bg-white rounded-2xl border border-slate-200 animate-pulse" />
      ) : insights.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No insights match your filters"
          description="Try broadening your severity or customer filter."
        />
      ) : (
        <div className="space-y-3">
          {insights.map((ins) => (
            <div
              key={ins.id}
              className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="flex items-center gap-3">
                  {ins.company_name && <CompanyAvatar name={ins.company_name} size="sm" />}
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-semibold text-slate-900">{ins.title}</h3>
                      <Badge dot variant={statusVariant(ins.severity)}>
                        {ins.severity}
                      </Badge>
                      <Badge variant={ins.evidence_type === 'data_backed' ? 'indigo' : 'amber'}>
                        {ins.evidence_type === 'data_backed' ? 'Data-Backed' : 'AI Suggestion'}
                      </Badge>
                    </div>
                  </div>
                </div>
                {ins.customer_id && (
                  <button
                    type="button"
                    onClick={() => navigate(`/app/customers/${ins.customer_id}`)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 self-start"
                  >
                    Open {ins.company_name} <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                    What Happened
                  </div>
                  <p className="text-slate-700 leading-relaxed">{ins.description}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                    Why It Matters
                  </div>
                  <p className="text-slate-700 leading-relaxed">{ins.why_it_matters}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                    Supporting Evidence
                  </div>
                  <p className="text-slate-700 leading-relaxed">{ins.source_evidence}</p>
                </div>
                <div className="p-3 rounded-xl bg-indigo-50/60 border border-indigo-100">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-indigo-700 mb-1">
                    Recommended Action
                  </div>
                  <p className="text-indigo-950 font-medium leading-relaxed">{ins.recommended_action}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
