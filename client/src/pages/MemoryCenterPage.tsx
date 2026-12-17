import React, { useEffect, useState } from 'react';
import {
  BrainCircuit,
  Search,
  Sparkles,
  ArrowRight,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Send,
  Database,
} from 'lucide-react';
import { api } from '../api/client';
import type { Commitment, Customer, ExtractedFact, MemoryLog, RecalledMemory, SystemStatus } from '../types';
import { Badge, statusVariant } from '../components/ui/Badge';
import { CompanyAvatar } from '../components/ui/CompanyAvatar';

interface CustomerContextSnapshot {
  facts: ExtractedFact[];
  commitments: Commitment[];
  memories: RecalledMemory[];
}

export function MemoryCenterPage() {
  const [status, setStatus] = useState<SystemStatus['hindsight'] | null>(null);
  const [stats, setStats] = useState<{ total_ops: number; live_success: number; failed_ops: number; demo_ops: number } | null>(null);
  const [logs, setLogs] = useState<MemoryLog[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');

  const [snapshot, setSnapshot] = useState<CustomerContextSnapshot | null>(null);
  const [snapshotLoading, setSnapshotLoading] = useState(false);

  const [query, setQuery] = useState('What requirements, objections, and pricing were discussed?');
  const [recalled, setRecalled] = useState<RecalledMemory[]>([]);
  const [reflection, setReflection] = useState<string>('');
  const [runningOp, setRunningOp] = useState<'recall' | 'reflect' | null>(null);

  const [askInput, setAskInput] = useState('What did this customer request and what promises are still open?');
  const [askAnswer, setAskAnswer] = useState<{ text: string; sources: Array<{ label: string }>; mode: string } | null>(null);
  const [asking, setAsking] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAll = async () => {
    try {
      setLoading(true);
      const [stRes, logRes, cuRes] = await Promise.all([
        api.get<{ status: SystemStatus['hindsight']; stats: typeof stats }>('/memory/status'),
        api.get<{ logs: MemoryLog[] }>('/memory/logs?limit=25'),
        api.get<{ customers: Customer[] }>('/memory/customers'),
      ]);
      setStatus(stRes.status);
      setStats(stRes.stats);
      setLogs(logRes.logs);
      setCustomers(cuRes.customers);
      if (!selectedCustomerId && cuRes.customers.length > 0) {
        setSelectedCustomerId(String(cuRes.customers[0].id));
      }
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Memory Center');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (!selectedCustomerId) return;
    setSnapshotLoading(true);
    api
      .get<{
        facts: ExtractedFact[];
        commitments: Commitment[];
        memories: { memories: RecalledMemory[] };
      }>(`/customers/${selectedCustomerId}`)
      .then((res) => {
        setSnapshot({
          facts: res.facts,
          commitments: res.commitments,
          memories: res.memories.memories,
        });
      })
      .catch(() => {})
      .finally(() => setSnapshotLoading(false));
  }, [selectedCustomerId]);

  const runRecall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomerId || !query.trim()) return;
    setRunningOp('recall');
    setError('');
    try {
      const res = await api.post<{ result: { memories: RecalledMemory[]; error?: string } }>('/memory/recall', {
        customer_id: Number(selectedCustomerId),
        query,
        limit: 10,
      });
      setRecalled(res.result.memories);
      if (res.result.error) setError(res.result.error);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Recall failed');
    } finally {
      setRunningOp(null);
    }
  };

  const runReflect = async () => {
    if (!selectedCustomerId || !query.trim()) return;
    setRunningOp('reflect');
    setError('');
    try {
      const res = await api.post<{ result: { text: string; error?: string } }>('/memory/reflect', {
        customer_id: Number(selectedCustomerId),
        query,
      });
      setReflection(res.result.text);
      if (res.result.error) setError(res.result.error);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reflect failed');
    } finally {
      setRunningOp(null);
    }
  };

  const runAskDemo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomerId || !askInput.trim()) return;
    setAsking(true);
    setError('');
    try {
      const res = await api.post<{
        answer: string;
        sources: Array<{ type: string; label: string }>;
        memoryMode: string;
      }>('/assistant/ask', {
        question: askInput,
        customer_id: Number(selectedCustomerId),
      });
      setAskAnswer({ text: res.answer, sources: res.sources, mode: res.memoryMode });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Grounded Q&A failed');
    } finally {
      setAsking(false);
    }
  };

  const selectedCustomer = customers.find((c) => String(c.id) === selectedCustomerId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Memory Center</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Persistent relationship memory per customer bank — inspect remembered facts, run Recall/Reflect, and test grounded Q&A.
          </p>
        </div>
        {status && (
          <Badge dot variant={status.connected ? 'emerald' : 'amber'} className="self-start">
            {status.connected ? `Connected: ${status.mode} (${status.version || 'live'})` : 'Demo Memory Mode'}
          </Badge>
        )}
      </div>

      {/* Pipeline & Stats */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-700">
            <span className="px-2.5 py-1 rounded-md bg-slate-100">Interaction</span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="px-2.5 py-1 rounded-md bg-slate-100">Extraction</span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700">Hindsight Retain</span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700">Memory Recall</span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700">Grounded Intelligence</span>
          </div>
          {stats && (
            <div className="flex items-center gap-3 text-xs text-slate-600">
              <span>Total Ops: <strong className="text-slate-900">{stats.total_ops || 0}</strong></span>
              <span>Live: <strong className="text-emerald-700">{stats.live_success || 0}</strong></span>
              <span>Demo: <strong className="text-amber-700">{stats.demo_ops || 0}</strong></span>
              <span>Failed: <strong className="text-rose-700">{stats.failed_ops || 0}</strong></span>
            </div>
          )}
        </div>
        {status && !status.connected && status.error && (
          <p className="text-xs text-amber-800 bg-amber-50 px-3 py-2 rounded-lg border border-amber-200/80">
            {status.error}
          </p>
        )}
      </div>

      {/* Customer Selector + Interactive Memory Workspace */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            {selectedCustomer && <CompanyAvatar name={selectedCustomer.company_name} size="sm" />}
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Customer Memory Bank Explorer</h2>
              <p className="text-[11px] text-slate-500">
                Strict per-customer isolation prevents cross-account memory leakage.
              </p>
            </div>
          </div>
          <select
            value={selectedCustomerId}
            onChange={(e) => setSelectedCustomerId(e.target.value)}
            className="sm:w-72 px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white font-medium"
          >
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.company_name}{c.is_demo ? ' (Sample Customer)' : ''} ({c.hindsight_bank_id})
              </option>
            ))}
          </select>
        </div>

        {selectedCustomer?.is_demo === 1 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
            Sample customer data — these are seeded customer records. Memory connectivity and mode are shown separately above.
          </div>
        )}

        {/* Remembered Facts, Commitments & Preferences Snapshot */}
        {snapshotLoading ? (
          <div className="h-28 bg-slate-50 rounded-xl animate-pulse" />
        ) : snapshot ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/70">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Remembered Memories ({snapshot.memories.length})
              </div>
              {snapshot.memories.length === 0 ? (
                <p className="text-slate-400">No memories stored yet.</p>
              ) : (
                <ul className="space-y-1.5">
                  {snapshot.memories.slice(0, 4).map((m) => (
                    <li key={m.id} className="text-slate-700 leading-relaxed">
                      <span className="font-semibold text-indigo-700 uppercase text-[10px] mr-1">[{m.type}]</span>
                      {m.text}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/70">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Facts & Preferences ({snapshot.facts.length})
              </div>
              {snapshot.facts.length === 0 ? (
                <p className="text-slate-400">No facts extracted yet.</p>
              ) : (
                <ul className="space-y-1.5">
                  {snapshot.facts.slice(0, 4).map((f) => (
                    <li key={f.id} className="text-slate-700 leading-relaxed">
                      <span className="font-semibold text-slate-900 capitalize">{f.category}: </span>
                      {f.content}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/70">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Tracked Commitments ({snapshot.commitments.length})
              </div>
              {snapshot.commitments.length === 0 ? (
                <p className="text-slate-400">No commitments recorded.</p>
              ) : (
                <ul className="space-y-1.5">
                  {snapshot.commitments.slice(0, 4).map((c) => (
                    <li key={c.id} className="text-slate-700 flex items-center justify-between gap-2">
                      <span className="truncate">{c.title}</span>
                      <Badge variant={statusVariant(c.status)}>{c.status}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}

        {/* Interactive Recall & Reflect */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-2 border-t border-slate-100">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <BrainCircuit className="w-4 h-4 text-indigo-600" />
              <h3 className="text-xs font-semibold text-slate-900">Hindsight Recall & Reflect</h3>
            </div>
            <form onSubmit={runRecall} className="flex flex-col sm:flex-row gap-2">
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Query customer memory bank..."
                className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
              <div className="flex gap-1.5">
                <button
                  type="submit"
                  disabled={runningOp !== null}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
                >
                  {runningOp === 'recall' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                  Recall
                </button>
                <button
                  type="button"
                  onClick={runReflect}
                  disabled={runningOp !== null}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium bg-[#0B1324] text-white rounded-lg hover:bg-slate-800 disabled:opacity-50"
                >
                  {runningOp === 'reflect' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  Reflect
                </button>
              </div>
            </form>

            {reflection && (
              <div className="p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-100 text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                {reflection}
              </div>
            )}

            {recalled.length > 0 && (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {recalled.map((m) => (
                  <div key={m.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs flex items-start justify-between gap-2">
                    <div>
                      <span className="font-semibold text-indigo-700 uppercase text-[10px] mr-1.5">[{m.type}]</span>
                      <span className="text-slate-800">{m.text}</span>
                    </div>
                    <Badge variant={m.isDemo ? 'amber' : 'emerald'}>{m.isDemo ? 'Demo' : 'Hindsight'}</Badge>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Interactive Grounded Q&A Demonstration */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-600" />
              <h3 className="text-xs font-semibold text-slate-900">Interactive Grounded Q&A</h3>
            </div>
            <form onSubmit={runAskDemo} className="flex gap-2">
              <input
                value={askInput}
                onChange={(e) => setAskInput(e.target.value)}
                placeholder="Ask SupportMind AI about this customer..."
                className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
              <button
                type="submit"
                disabled={asking || !selectedCustomerId}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
              >
                {asking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                Ask
              </button>
            </form>
            {askAnswer && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <p className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">{askAnswer.text}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <Badge dot variant={askAnswer.mode === 'demo' ? 'amber' : 'emerald'}>
                    Memory: {askAnswer.mode}
                  </Badge>
                  {askAnswer.sources.map((s, idx) => (
                    <Badge key={idx} variant="neutral">
                      <Database className="w-2.5 h-2.5" /> {s.label}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">{error}</div>
        )}
      </div>

      {/* Operation Logs */}
      <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-2xs">
        <div className="px-5 py-3.5 border-b border-slate-100">
          <h2 className="text-sm font-semibold text-slate-900">Memory Operation Audit Log</h2>
        </div>
        {loading ? (
          <div className="h-44 animate-pulse bg-slate-50" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/60 border-b border-slate-200/80 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-4">Operation</th>
                  <th className="py-2.5 px-4">Customer / Bank</th>
                  <th className="py-2.5 px-4">Summary / Query</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Latency</th>
                  <th className="py-2.5 px-4">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4 font-semibold uppercase text-slate-700">{log.operation}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{log.company_name || 'System'}</div>
                      <div className="text-[11px] text-slate-400">{log.bank_id}</div>
                    </td>
                    <td className="py-3 px-4 max-w-md">
                      <div className="text-slate-800 line-clamp-1">{log.query_or_summary}</div>
                      <div className="text-[11px] text-slate-500 line-clamp-1">{log.details}</div>
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant={statusVariant(log.status)}>
                        {log.status === 'success' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : log.status === 'failed' ? (
                          <AlertCircle className="w-3 h-3" />
                        ) : null}
                        {log.status} ({log.mode})
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-slate-600 tabular-nums">{log.latency_ms} ms</td>
                    <td className="py-3 px-4 text-slate-400">{log.created_at.replace('T', ' ').slice(0, 16)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
