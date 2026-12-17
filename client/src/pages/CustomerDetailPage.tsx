import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Mail,
  Phone,
  User,
  FileText,
  BrainCircuit,
  Sparkles,
  CheckCircle2,
  Plus,
  Loader2,
  Calendar,
} from 'lucide-react';
import { api } from '../api/client';
import type { Commitment, Contact, Customer, ExtractedFact, Interaction, RecalledMemory } from '../types';
import { Badge, statusVariant } from '../components/ui/Badge';
import { CompanyAvatar, HealthBar } from '../components/ui/CompanyAvatar';

interface ProfileResponse {
  customer: Customer;
  contacts: Contact[];
  interactions: Interaction[];
  facts: ExtractedFact[];
  commitments: Commitment[];
  memories: {
    success: boolean;
    mode: 'cloud' | 'local' | 'demo';
    isDemo: boolean;
    memories: RecalledMemory[];
    error?: string;
  };
}

export function CustomerDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [intelligence, setIntelligence] = useState<{ text: string; mode: string; isDemo: boolean; error?: string } | null>(null);
  const [reflecting, setReflecting] = useState(false);

  const loadProfile = async () => {
    try {
      setLoading(true);
      const res = await api.get<ProfileResponse>(`/customers/${id}`);
      setProfile(res);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load customer profile');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
  }, [id]);

  const handleGenerateIntelligence = async () => {
    if (!id) return;
    setReflecting(true);
    try {
      const res = await api.post<{
        reflection: { text: string; mode: string; isDemo: boolean; error?: string };
      }>(`/customers/${id}/intelligence`, {});
      setIntelligence(res.reflection);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate intelligence');
    } finally {
      setReflecting(false);
    }
  };

  const handleCompleteCommitment = async (commitmentId: number) => {
    try {
      await api.put(`/commitments/${commitmentId}`, { status: 'completed' });
      await loadProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update commitment');
    }
  };

  if (loading) {
    return <div className="h-96 bg-white rounded-2xl border border-slate-200 animate-pulse" />;
  }

  if (error || !profile) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => navigate('/customers')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Customers
        </button>
        <div className="p-6 bg-white rounded-xl border border-rose-200 text-rose-700 text-sm">
          {error || 'Customer not found.'}
        </div>
      </div>
    );
  }

  const { customer, interactions, facts, commitments, memories } = profile;
  const byCategory = (cat: ExtractedFact['category']) => facts.filter((f) => f.category === cat);
  const openCommitments = commitments.filter((c) => c.status !== 'completed' && c.status !== 'cancelled');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/customers')}
            className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 shadow-2xs"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <CompanyAvatar name={customer.company_name} size="lg" />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-semibold tracking-tight text-slate-900">{customer.company_name}</h1>
              <Badge dot variant={statusVariant(customer.relationship_status)}>
                {customer.relationship_status.replace('_', ' ')}
              </Badge>
              {customer.is_demo === 1 && <Badge variant="neutral">Sample Customer</Badge>}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {customer.industry} · {customer.company_size}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => navigate(`/interactions?new=1&customerId=${customer.id}`)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 shadow-2xs"
          >
            <Plus className="w-3.5 h-3.5" /> Record Interaction
          </button>
          <button
            type="button"
            onClick={() => navigate(`/briefings?customerId=${customer.id}`)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 shadow-xs"
          >
            <FileText className="w-3.5 h-3.5" /> Generate Meeting Briefing
          </button>
        </div>
      </div>

      {/* Attio-style Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Identity & Metrics Rail */}
        <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900">Relationship Health</span>
              <HealthBar score={customer.health_score} />
            </div>

            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 text-center">
              <div className="p-2 rounded-lg bg-slate-50">
                <div className="text-base font-semibold text-slate-900">{interactions.length}</div>
                <div className="text-[10px] text-slate-500">Interactions</div>
              </div>
              <div className="p-2 rounded-lg bg-slate-50">
                <div className="text-base font-semibold text-slate-900">{openCommitments.length}</div>
                <div className="text-[10px] text-slate-500">Open Promises</div>
              </div>
              <div className="p-2 rounded-lg bg-slate-50">
                <div className="text-base font-semibold text-slate-900">{facts.length}</div>
                <div className="text-[10px] text-slate-500">Key Facts</div>
              </div>
            </div>

            <div className="space-y-2.5 pt-3 border-t border-slate-100 text-xs">
              <div className="flex items-center gap-2 text-slate-700">
                <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="font-medium">{customer.contact_person}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-600">
                <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{customer.email}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-600">
                <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>{customer.phone || 'Not provided'}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-600">
                <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>
                  Next follow-up:{' '}
                  <strong className="text-slate-800">
                    {customer.next_follow_up_at ? customer.next_follow_up_at.split('T')[0] : 'Unspecified'}
                  </strong>
                </span>
              </div>
            </div>

            {customer.summary_notes && (
              <div className="pt-3 border-t border-slate-100">
                <div className="text-[11px] font-semibold text-slate-500 mb-1">Account Context</div>
                <p className="text-xs text-slate-600 leading-relaxed">{customer.summary_notes}</p>
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-400">
              Memory Bank: <code className="text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">{customer.hindsight_bank_id}</code>
            </div>
          </div>

          {/* Commitments Ledger */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-3 shadow-2xs">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Commitments ({commitments.length})
            </h2>
            {commitments.length === 0 ? (
              <p className="text-xs text-slate-400">No commitments linked to this customer.</p>
            ) : (
              <div className="space-y-2.5">
                {commitments.map((cm) => (
                  <div key={cm.id} className="p-3 rounded-xl border border-slate-200/80 bg-slate-50/50 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">{cm.title}</span>
                      <Badge variant={statusVariant(cm.status)}>{cm.status}</Badge>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Owner: {cm.responsible_person} · Due: {cm.due_date || 'Unspecified'}
                    </div>
                    {cm.status !== 'completed' && cm.status !== 'cancelled' && (
                      <button
                        type="button"
                        onClick={() => handleCompleteCommitment(cm.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-md hover:bg-emerald-100"
                      >
                        <CheckCircle2 className="w-3 h-3" /> Mark Completed
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Main Intelligence & Timeline Column */}
        <div className="lg:col-span-8 space-y-6">
          {/* Hindsight AI Relationship Intelligence */}
          <div className="bg-white rounded-2xl border border-indigo-200/80 p-5 shadow-2xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex items-center gap-2">
                <BrainCircuit className="w-4 h-4 text-indigo-600" />
                <h2 className="text-sm font-semibold text-slate-900">Hindsight Relationship Intelligence</h2>
                <Badge dot variant={memories.isDemo ? 'amber' : 'emerald'}>
                  {memories.isDemo ? 'Demo Memory' : `Hindsight ${memories.mode}`}
                </Badge>
              </div>
              <button
                type="button"
                onClick={handleGenerateIntelligence}
                disabled={reflecting}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-indigo-50 text-indigo-700 rounded-lg hover:bg-indigo-100 disabled:opacity-50 self-start"
              >
                {reflecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                {reflecting ? 'Reflecting...' : 'Reflect on History'}
              </button>
            </div>

            {intelligence ? (
              <div className="p-4 rounded-xl bg-indigo-50/50 border border-indigo-100 text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                {intelligence.text}
              </div>
            ) : memories.memories.length > 0 ? (
              <div className="space-y-2">
                {memories.memories.slice(0, 4).map((m) => (
                  <div key={m.id} className="text-xs text-slate-700 bg-slate-50 px-3.5 py-2.5 rounded-xl border border-slate-100">
                    <span className="font-semibold text-indigo-700 uppercase text-[10px] mr-2">[{m.type}]</span>
                    {m.text}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">No memories recalled yet. Record an interaction to build memory.</p>
            )}
          </div>

          {/* Structured Knowledge Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              { title: 'Requirements', items: byCategory('requirement'), empty: 'No requirements recorded.' },
              { title: 'Objections', items: byCategory('objection'), empty: 'No objections recorded.' },
              { title: 'Pricing Discussions', items: byCategory('pricing'), empty: 'No pricing discussions recorded.' },
              { title: 'Decisions Made', items: byCategory('decision'), empty: 'No formal decisions recorded.' },
            ].map((box) => (
              <div key={box.title} className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-3">
                  {box.title}
                </h3>
                {box.items.length === 0 ? (
                  <p className="text-xs text-slate-400">{box.empty}</p>
                ) : (
                  <ul className="space-y-2">
                    {box.items.map((item) => (
                      <li key={item.id} className="text-xs text-slate-700 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                        {item.content}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>

          {/* Chronological Interaction Timeline */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
            <h2 className="text-sm font-semibold text-slate-900 mb-4">Relationship Timeline</h2>
            {interactions.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No interactions recorded yet.</p>
            ) : (
              <div className="space-y-5">
                {interactions.map((it) => (
                  <div key={it.id} className="relative pl-5 border-l-2 border-indigo-200">
                    <span className="absolute -left-[5px] top-1 w-2 h-2 rounded-full bg-indigo-600 ring-4 ring-white" />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">{it.subject}</span>
                      <span className="text-[11px] text-slate-400">{it.interaction_date.split('T')[0]}</span>
                    </div>
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                      <Badge variant="neutral">{it.interaction_type}</Badge>
                      <Badge variant={statusVariant(it.ai_status)}>AI: {it.ai_status}</Badge>
                      <Badge variant={statusVariant(it.hindsight_status)}>Memory: {it.hindsight_status}</Badge>
                    </div>
                    <p className="text-xs text-slate-600 mt-2 leading-relaxed">{it.ai_summary || it.raw_notes}</p>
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
