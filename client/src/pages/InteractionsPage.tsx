import React, { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  MessageSquareText,
  Plus,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Users,
  Phone,
  Mail,
  Handshake,
  CalendarClock,
} from 'lucide-react';
import { api } from '../api/client';
import type { Customer, Interaction } from '../types';
import { Badge, statusVariant } from '../components/ui/Badge';
import { CompanyAvatar } from '../components/ui/CompanyAvatar';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';

function TypeIcon({ type }: { type: Interaction['interaction_type'] }) {
  switch (type) {
    case 'call':
      return <Phone className="w-3.5 h-3.5 text-blue-600" />;
    case 'email':
      return <Mail className="w-3.5 h-3.5 text-indigo-600" />;
    case 'negotiation':
      return <Handshake className="w-3.5 h-3.5 text-amber-600" />;
    case 'follow_up':
      return <CalendarClock className="w-3.5 h-3.5 text-emerald-600" />;
    default:
      return <Users className="w-3.5 h-3.5 text-slate-600" />;
  }
}

export function InteractionsPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [interactions, setInteractions] = useState<Interaction[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [customerFilter, setCustomerFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(searchParams.get('new') === '1');
  const [submitting, setSubmitting] = useState(false);
  const [retryingId, setRetryingId] = useState<number | null>(null);
  const [processingBanner, setProcessingBanner] = useState<{
    subject: string;
    aiStatus: string;
    aiError?: string | null;
    hindsightStatus: string;
    hindsightMode: string;
    hindsightError?: string | null;
    commitmentsCount: number;
  } | null>(null);

  const [form, setForm] = useState({
    customer_id: searchParams.get('customerId') || '',
    interaction_type: 'meeting' as Interaction['interaction_type'],
    interaction_date: new Date().toISOString().slice(0, 16),
    participants: '',
    subject: '',
    raw_notes: '',
    requirements_text: '',
    objections_text: '',
    pricing_text: '',
    decisions_text: '',
    promises_text: '',
    next_steps_text: '',
  });

  const loadData = async () => {
    try {
      setLoading(true);
      const q = new URLSearchParams();
      if (customerFilter) q.set('customer_id', customerFilter);
      if (typeFilter !== 'all') q.set('type', typeFilter);
      if (search.trim()) q.set('search', search.trim());

      const [intRes, custRes] = await Promise.all([
        api.get<{ interactions: Interaction[] }>(`/interactions?${q.toString()}`),
        api.get<{ customers: Customer[] }>('/customers'),
      ]);
      setInteractions(intRes.interactions);
      setCustomers(custRes.customers);
      if (!form.customer_id && custRes.customers.length > 0) {
        setForm((prev) => ({ ...prev, customer_id: String(custRes.customers[0].id) }));
      }
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load interactions');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [customerFilter, typeFilter]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await api.post<{
        interaction: Interaction;
        processing: {
          ai: { status: string; error: string | null; extracted: { commitments: unknown[] } };
          hindsight: { status: string; mode: string; error?: string };
        };
      }>('/interactions', {
        ...form,
        customer_id: Number(form.customer_id),
        interaction_date: new Date(form.interaction_date).toISOString(),
      });

      setProcessingBanner({
        subject: res.interaction.subject,
        aiStatus: res.processing.ai.status,
        aiError: res.processing.ai.error,
        hindsightStatus: res.processing.hindsight.status,
        hindsightMode: res.processing.hindsight.mode,
        hindsightError: res.processing.hindsight.error,
        commitmentsCount: res.processing.ai.extracted.commitments.length,
      });

      setModalOpen(false);
      setForm((prev) => ({
        ...prev,
        participants: '',
        subject: '',
        raw_notes: '',
        requirements_text: '',
        objections_text: '',
        pricing_text: '',
        decisions_text: '',
        promises_text: '',
        next_steps_text: '',
      }));
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record interaction');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetry = async (id: number) => {
    setRetryingId(id);
    try {
      await api.post(`/interactions/${id}/retry`, {});
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Retry failed');
    } finally {
      setRetryingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Conversation History</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Review customer conversations, interactions, and details remembered by your assistant.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 shadow-xs self-start"
        >
          <Plus className="w-3.5 h-3.5" /> Record Interaction
        </button>
      </div>

      {processingBanner && (
        <div className="bg-white rounded-2xl border border-indigo-200 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-xs">
          <div className="flex items-start gap-3">
            {processingBanner.hindsightStatus === 'failed' || processingBanner.aiStatus === 'failed' ? (
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1">
              <div className="text-xs font-semibold text-slate-900">
                Interaction Saved: "{processingBanner.subject}"
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Badge dot variant={statusVariant(processingBanner.aiStatus)}>
                  AI Extraction: {processingBanner.aiStatus}
                </Badge>
                <Badge dot variant={statusVariant(processingBanner.hindsightStatus)}>
                  Hindsight ({processingBanner.hindsightMode}): {processingBanner.hindsightStatus}
                </Badge>
                <Badge variant="indigo">{processingBanner.commitmentsCount} commitment(s) captured</Badge>
              </div>
              {(processingBanner.aiError || processingBanner.hindsightError) && (
                <p className="text-xs text-rose-600">
                  {processingBanner.aiError || processingBanner.hindsightError}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setProcessingBanner(null)}
            className="text-xs text-slate-500 hover:text-slate-800 self-end sm:self-center"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-3 flex flex-col md:flex-row gap-2.5 shadow-2xs">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadData();
          }}
          className="relative flex-1"
        >
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search subjects, notes, or customer..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-indigo-400"
          />
        </form>
        <select
          value={customerFilter}
          onChange={(e) => setCustomerFilter(e.target.value)}
          className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
        >
          <option value="">All Customers</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.company_name}{c.is_demo ? ' (Sample Customer)' : ''}
            </option>
          ))}
        </select>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
        >
          <option value="all">All Types</option>
          <option value="meeting">Meeting</option>
          <option value="call">Phone Call</option>
          <option value="email">Email</option>
          <option value="negotiation">Negotiation</option>
          <option value="follow_up">Follow-up</option>
          <option value="other">Other</option>
        </select>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">{error}</div>
      )}

      {loading ? (
        <div className="h-64 bg-white rounded-2xl border border-slate-200 animate-pulse" />
      ) : interactions.length === 0 ? (
        <EmptyState
          icon={MessageSquareText}
          title="No interactions found"
          description="Record a customer meeting, call, email, or negotiation to build persistent Hindsight memory."
        />
      ) : (
        <div className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-px before:bg-slate-200">
          {interactions.map((it) => (
            <div key={it.id} className="relative bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
              <span className="absolute -left-5.5 top-6 w-3 h-3 rounded-full bg-white border-2 border-indigo-600" />
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <CompanyAvatar name={it.company_name || 'Account'} size="sm" />
                  <button
                    type="button"
                    onClick={() => navigate(`/customers/${it.customer_id}`)}
                    className="text-xs font-semibold text-indigo-600 hover:underline"
                  >
                    {it.company_name}
                  </button>
                  {it.is_demo === 1 && <Badge variant="amber">Sample</Badge>}
                  <span className="text-slate-300">/</span>
                  <span className="text-sm font-semibold text-slate-900">{it.subject}</span>
                </div>
                <span className="text-[11px] font-medium text-slate-400">
                  {it.interaction_date.split('T')[0]}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                <Badge variant="neutral">
                  <TypeIcon type={it.interaction_type} />
                  {it.interaction_type.replace('_', ' ')}
                </Badge>
                <Badge dot variant={statusVariant(it.ai_status)}>
                  AI: {it.ai_status}
                </Badge>
                <Badge dot variant={statusVariant(it.hindsight_status)}>
                  Hindsight: {it.hindsight_status}
                </Badge>
                {it.participants && (
                  <span className="text-[11px] text-slate-500 ml-1">Participants: {it.participants}</span>
                )}
              </div>

              {it.ai_summary && (
                <div className="mt-3 p-3 rounded-xl bg-indigo-50/50 border border-indigo-100/80 text-xs text-slate-800 leading-relaxed">
                  <span className="font-semibold text-indigo-900">Key Takeaway: </span>
                  {it.ai_summary}
                </div>
              )}

              <p className="text-xs text-slate-600 mt-3 leading-relaxed whitespace-pre-wrap">{it.raw_notes}</p>

              {(it.ai_status === 'failed' || it.hindsight_status === 'failed') && (
                <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className="text-xs text-rose-600">{it.hindsight_error || it.ai_error}</span>
                  <button
                    type="button"
                    onClick={() => handleRetry(it.id)}
                    disabled={retryingId === it.id}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200 rounded-lg hover:bg-amber-100"
                  >
                    {retryingId === it.id ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3 h-3" />
                    )}
                    Retry Processing
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Record Interaction Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Customer Interaction"
        subtitle="Saved to SQLite, analyzed by LLM, and retained in Hindsight memory."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Customer *</label>
              <select
                required
                value={form.customer_id}
                onChange={(e) => setForm({ ...form, customer_id: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Select customer...</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.company_name}{c.is_demo ? ' (Sample Customer)' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Type *</label>
              <select
                value={form.interaction_type}
                onChange={(e) => setForm({ ...form, interaction_type: e.target.value as Interaction['interaction_type'] })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="meeting">Meeting</option>
                <option value="call">Phone Call</option>
                <option value="email">Email</option>
                <option value="negotiation">Negotiation</option>
                <option value="follow_up">Follow-up</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date & Time *</label>
              <input
                type="datetime-local"
                required
                value={form.interaction_date}
                onChange={(e) => setForm({ ...form, interaction_date: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Subject *</label>
              <input
                required
                placeholder="e.g., Q1 Pricing & Security Review"
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Participants</label>
              <input
                placeholder="e.g., Elena Vance, Alex Rivera"
                value={form.participants}
                onChange={(e) => setForm({ ...form, participants: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Conversation Notes / Transcript *</label>
            <textarea
              required
              rows={4}
              placeholder="Paste meeting notes, call summary, or email thread..."
              value={form.raw_notes}
              onChange={(e) => setForm({ ...form, raw_notes: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Requirements</label>
              <input
                placeholder="e.g., EU-Central data residency, SSO"
                value={form.requirements_text}
                onChange={(e) => setForm({ ...form, requirements_text: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Objections</label>
              <input
                placeholder="e.g., Annual license exceeds Q1 cap"
                value={form.objections_text}
                onChange={(e) => setForm({ ...form, objections_text: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Pricing Info</label>
              <input
                placeholder="e.g., $108,000/yr Phase 1"
                value={form.pricing_text}
                onChange={(e) => setForm({ ...form, pricing_text: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Decisions Made</label>
              <input
                placeholder="e.g., Proceed to legal redlines"
                value={form.decisions_text}
                onChange={(e) => setForm({ ...form, decisions_text: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Promises / Commitments Made</label>
              <input
                placeholder="e.g., Send DPA addendum by 2026-12-20"
                value={form.promises_text}
                onChange={(e) => setForm({ ...form, promises_text: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Next Steps</label>
              <input
                placeholder="e.g., Schedule security review"
                value={form.next_steps_text}
                onChange={(e) => setForm({ ...form, next_steps_text: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {submitting ? 'Processing & Retaining...' : 'Submit & Retain Memory'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
