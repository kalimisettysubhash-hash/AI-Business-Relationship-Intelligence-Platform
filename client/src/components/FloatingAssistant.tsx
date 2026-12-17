import { useEffect, useState } from 'react';
import { Sparkles, X, Send, Loader2, BrainCircuit, AlertCircle, Database, RotateCcw } from 'lucide-react';
import { api } from '../api/client';
import type { Customer } from '../types';
import { Badge } from './ui/Badge';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  mode?: 'groq' | 'demo';
  memoryMode?: 'cloud' | 'local' | 'demo';
  scopedCustomer?: string | null;
  sources?: Array<{ type: string; label: string }>;
  error?: string | null;
}

const SAMPLE_QUESTIONS = [
  'What did Acme Technologies request in our previous meeting?',
  'Which commitments are still pending for NovaTech?',
  'What objections did Vertex Innovations raise earlier?',
  'Which customers have overdue follow-ups?',
];

const INITIAL_MESSAGE: Message = {
  id: 'welcome',
  role: 'assistant',
  text: 'Ask anything about customer history, requirements, objections, or open promises. Every answer is grounded in SQLite records and Hindsight memory.',
};

export function FloatingAssistant() {
  const [open, setOpen] = useState(false);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<Message[]>([INITIAL_MESSAGE]);

  useEffect(() => {
    if (open && customers.length === 0) {
      api
        .get<{ customers: Customer[] }>('/customers')
        .then((res) => setCustomers(res.customers))
        .catch(() => {});
    }
  }, [open, customers.length]);

  const askQuestion = async (questionText: string) => {
    const q = questionText.trim();
    if (!q || loading) return;

    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: q }]);
    setInput('');
    setLoading(true);

    try {
      const res = await api.post<{
        answer: string;
        mode: 'groq' | 'demo';
        memoryMode: 'cloud' | 'local' | 'demo';
        scopedCustomer: { id: number; company_name: string } | null;
        sources: Array<{ type: string; label: string }>;
        error: string | null;
      }>('/assistant/ask', {
        question: q,
        customer_id: selectedCustomerId ? Number(selectedCustomerId) : null,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.answer,
          mode: res.mode,
          memoryMode: res.memoryMode,
          scopedCustomer: res.scopedCustomer?.company_name || null,
          sources: res.sources,
          error: res.error,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: err instanceof Error ? err.message : 'Unable to answer right now.',
          error: 'Request failed',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-50">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="group flex items-center gap-2 pl-3.5 pr-4 py-2.5 rounded-full bg-[#0B1324] text-white text-xs font-medium shadow-lg hover:bg-indigo-600 transition-all"
        >
          <Sparkles className="w-3.5 h-3.5 text-indigo-400 group-hover:text-white transition-colors" />
          <span>Ask PROMISE AI</span>
        </button>
      ) : (
        <div className="w-[400px] max-w-[calc(100vw-2rem)] h-[560px] max-h-[82vh] bg-white rounded-2xl border border-slate-200/90 shadow-2xl flex flex-col overflow-hidden">
          <div className="px-4 py-3 bg-[#0B1324] text-white flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center">
                <BrainCircuit className="w-4 h-4 text-indigo-300" />
              </div>
              <div>
                <div className="text-xs font-semibold">PROMISE Intelligence</div>
                <div className="text-[10px] text-slate-400">Hindsight Memory + CRM Grounding</div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setMessages([INITIAL_MESSAGE])}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                title="Clear conversation"
                aria-label="Clear conversation"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                aria-label="Close assistant"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="px-4 py-2 bg-slate-50 border-b border-slate-200/80 flex items-center gap-2">
            <span className="text-[11px] font-medium text-slate-500 shrink-0">Customer Scope:</span>
            <select
              value={selectedCustomerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
              className="flex-1 text-xs bg-white border border-slate-200 rounded-md px-2 py-1 text-slate-700 focus:outline-none focus:border-indigo-400"
            >
              <option value="">Auto-detect or Portfolio-wide</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.company_name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F9FAFB]">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[90%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-white border border-slate-200/90 text-slate-800 shadow-2xs'
                  }`}
                >
                  {m.text}
                </div>
                {m.role === 'assistant' && (m.sources?.length || m.scopedCustomer || m.error) && (
                  <div className="flex flex-wrap items-center gap-1 mt-1.5">
                    {m.scopedCustomer && <Badge variant="indigo">Scoped: {m.scopedCustomer}</Badge>}
                    {m.memoryMode && (
                      <Badge dot variant={m.memoryMode === 'demo' ? 'amber' : 'emerald'}>
                        {m.memoryMode === 'demo' ? 'Demo Memory' : `Hindsight ${m.memoryMode}`}
                      </Badge>
                    )}
                    {m.sources?.map((s, idx) => (
                      <Badge key={idx} variant="neutral">
                        <Database className="w-2.5 h-2.5" /> {s.label}
                      </Badge>
                    ))}
                    {m.error && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-rose-600">
                        <AlertCircle className="w-3 h-3" /> {m.error}
                      </span>
                    )}
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                <span>Recalling Hindsight memories...</span>
              </div>
            )}
          </div>

          <div className="px-3 py-2 border-t border-slate-100 bg-white flex gap-1.5 overflow-x-auto">
            {SAMPLE_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => askQuestion(q)}
                className="shrink-0 text-[11px] px-2.5 py-1 rounded-full bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-slate-600 transition-colors"
              >
                {q}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              askQuestion(input);
            }}
            className="p-3 border-t border-slate-200 bg-white flex gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about a customer or commitment..."
              className="flex-1 text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-400"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="px-3 py-2 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors"
              aria-label="Send question"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
