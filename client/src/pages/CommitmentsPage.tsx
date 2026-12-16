import React, { useEffect, useState } from 'react';
import { CheckSquare, Plus, CheckCircle2, Pencil, Trash2, AlertTriangle, Clock, User } from 'lucide-react';
import { api } from '../api/client';
import type { Commitment, Customer } from '../types';
import { Badge, statusVariant } from '../components/ui/Badge';
import { CompanyAvatar } from '../components/ui/CompanyAvatar';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';

export function CommitmentsPage() {
  const [commitments, setCommitments] = useState<Commitment[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [customerFilter, setCustomerFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Commitment | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Commitment | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState({
    customer_id: '',
    title: '',
    description: '',
    responsible_person: 'Alex Rivera',
    due_date: '',
    priority: 'medium' as Commitment['priority'],
    status: 'pending' as Commitment['status'],
  });

  const loadData = async () => {
    try {
      setLoading(true);
      const q = new URLSearchParams();
      if (customerFilter) q.set('customer_id', customerFilter);
      if (statusFilter !== 'all') q.set('status', statusFilter);
      if (priorityFilter !== 'all') q.set('priority', priorityFilter);

      const [cmRes, cuRes] = await Promise.all([
        api.get<{ commitments: Commitment[] }>(`/commitments?${q.toString()}`),
        api.get<{ customers: Customer[] }>('/customers'),
      ]);
      setCommitments(cmRes.commitments);
      setCustomers(cuRes.customers);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load commitments');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [customerFilter, statusFilter, priorityFilter]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      customer_id: customers[0] ? String(customers[0].id) : '',
      title: '',
      description: '',
      responsible_person: 'Alex Rivera',
      due_date: '',
      priority: 'medium',
      status: 'pending',
    });
    setModalOpen(true);
  };

  const openEdit = (cm: Commitment) => {
    setEditing(cm);
    setForm({
      customer_id: String(cm.customer_id),
      title: cm.title,
      description: cm.description || '',
      responsible_person: cm.responsible_person,
      due_date: cm.due_date || '',
      priority: cm.priority,
      status: cm.status,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        customer_id: Number(form.customer_id),
        due_date: form.due_date ? form.due_date : null,
      };
      if (editing) {
        await api.put(`/commitments/${editing.id}`, payload);
      } else {
        await api.post('/commitments', payload);
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save commitment');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id: number, status: Commitment['status']) => {
    try {
      await api.put(`/commitments/${id}`, { status });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/commitments/${deleteTarget.id}`);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete commitment');
    } finally {
      setDeleting(false);
    }
  };

  const overdueCount = commitments.filter((c) => c.status === 'overdue').length;
  const openCount = commitments.filter((c) => c.status === 'pending' || c.status === 'in_progress').length;
  const completedCount = commitments.filter((c) => c.status === 'completed').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Commitment Workspace</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Track promises made across interactions with clear ownership, deadlines, and priority indicators.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 shadow-xs self-start"
        >
          <Plus className="w-3.5 h-3.5" /> Add Commitment
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white rounded-xl border border-rose-200/80 p-3.5">
          <div className="text-[11px] font-medium text-rose-600">Overdue</div>
          <div className="text-2xl font-semibold text-rose-700 tabular-nums mt-0.5">{overdueCount}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/90 p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Upcoming / In Progress</div>
          <div className="text-2xl font-semibold text-slate-900 tabular-nums mt-0.5">{openCount}</div>
        </div>
        <div className="bg-white rounded-xl border border-emerald-200/80 p-3.5">
          <div className="text-[11px] font-medium text-emerald-700">Completed</div>
          <div className="text-2xl font-semibold text-emerald-700 tabular-nums mt-0.5">{completedCount}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-3 flex flex-wrap gap-2.5 shadow-2xs">
        <select
          value={customerFilter}
          onChange={(e) => setCustomerFilter(e.target.value)}
          className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
        >
          <option value="">All Customers</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.company_name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
        >
          <option value="all">All Statuses</option>
          <option value="overdue">Overdue</option>
          <option value="pending">Pending</option>
          <option value="in_progress">In Progress</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
        >
          <option value="all">All Priorities</option>
          <option value="urgent">Urgent</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">{error}</div>
      )}

      {loading ? (
        <div className="h-64 bg-white rounded-2xl border border-slate-200 animate-pulse" />
      ) : commitments.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No commitments match your filters"
          description="Add a manual commitment or record an interaction containing promises."
        />
      ) : (
        <div className="space-y-2.5">
          {commitments.map((cm) => {
            const isOverdue = cm.status === 'overdue';
            return (
              <div
                key={cm.id}
                className={`bg-white rounded-2xl border p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4 shadow-2xs ${
                  isOverdue ? 'border-rose-300 bg-rose-50/20' : 'border-slate-200/90'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <CompanyAvatar name={cm.company_name || 'Account'} size="sm" />
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      {isOverdue && <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />}
                      <span className="text-sm font-semibold text-slate-900">{cm.title}</span>
                      <Badge dot variant={statusVariant(cm.status)}>
                        {cm.status.replace('_', ' ')}
                      </Badge>
                      <Badge variant={statusVariant(cm.priority)}>{cm.priority}</Badge>
                    </div>
                    {cm.description && <p className="text-xs text-slate-600">{cm.description}</p>}
                    <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-medium text-slate-700">{cm.company_name}</span>
                      <span className="inline-flex items-center gap-1">
                        <User className="w-3 h-3" /> {cm.responsible_person}
                      </span>
                      <span className={`inline-flex items-center gap-1 ${isOverdue ? 'text-rose-700 font-semibold' : ''}`}>
                        <Clock className="w-3 h-3" /> Due: {cm.due_date || 'Unspecified'}
                      </span>
                      {cm.source_interaction_subject && (
                        <span className="text-slate-400">From: "{cm.source_interaction_subject}"</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    value={cm.status}
                    onChange={(e) => handleStatusChange(cm.id, e.target.value as Commitment['status'])}
                    className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="pending">Pending</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                    <option value="overdue">Overdue</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                  {cm.status !== 'completed' && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(cm.id, 'completed')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg hover:bg-emerald-100"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Complete
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEdit(cm)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                    title="Edit"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(cm)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    title="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Commitment' : 'Add Commitment'}
        subtitle="Leave due date blank if no deadline was specified."
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          {!editing && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Customer *</label>
              <select
                required
                value={form.customer_id}
                onChange={(e) => setForm({ ...form, customer_id: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.company_name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Commitment Title *</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Responsible Person *</label>
              <input
                required
                value={form.responsible_person}
                onChange={(e) => setForm({ ...form, responsible_person: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Due Date (Optional)</label>
              <input
                type="date"
                value={form.due_date}
                onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value as Commitment['priority'] })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as Commitment['status'] })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="pending">Pending</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
                <option value="overdue">Overdue</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700"
            >
              {saving ? 'Saving...' : 'Save Commitment'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Commitment"
        description={`Delete "${deleteTarget?.title}"? This action cannot be undone.`}
      />
    </div>
  );
}
