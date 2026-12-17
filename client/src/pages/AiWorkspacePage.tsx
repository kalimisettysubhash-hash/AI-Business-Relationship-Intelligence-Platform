import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowUp,
  BrainCircuit,
  Check,
  Copy,
  LoaderCircle,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  UserRound,
} from 'lucide-react';
import { api } from '../api/client';
import type { Customer } from '../types';
import { MarkdownMessage } from '../components/MarkdownMessage';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  question?: string;
  sources?: Array<{ type: string; label: string }>;
}

const suggestedPrompts = [
  'Summarize recent customer activity',
  'Which follow-ups need attention?',
  'What preferences should I remember?',
];

export function AiWorkspacePage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState('');
  const conversationEnd = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api
      .get<{ customers: Customer[] }>('/customers')
      .then((result) => setCustomers(result.customers))
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Unable to load customers.');
      });
  }, []);

  useEffect(() => {
    conversationEnd.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  const ask = async (prompt: string) => {
    const question = prompt.trim();
    if (!question || loading) return;

    setError('');
    setMessages((current) => [...current, { id: `user-${Date.now()}`, role: 'user', text: question }]);
    setInput('');
    setLoading(true);

    try {
      const response = await api.post<{
        answer: string;
        sources: Array<{ type: string; label: string }>;
        error?: string | null;
      }>('/assistant/ask', {
        question,
        customer_id: selectedCustomerId ? Number(selectedCustomerId) : null,
      });

      setMessages((current) => [
        ...current,
        {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          text: response.answer,
          question,
          sources: response.sources,
        },
      ]);
      if (response.error) setError(response.error);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to get an answer right now.');
    } finally {
      setLoading(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void ask(input);
  };

  const clearChat = () => {
    setMessages([]);
    setInput('');
    setError('');
  };

  const copyMessage = async (message: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(message.text);
      setCopiedId(message.id);
      window.setTimeout(() => setCopiedId(''), 1500);
    } catch {
      setError('Could not copy this response. Check your browser clipboard permissions.');
    }
  };

  return (
    <section className="flex h-[calc(100dvh-3.5rem)] min-h-120 flex-col bg-[#F8F9FF]">
      <div className="shrink-0 border-b border-[#e8ebfa] bg-white/70 px-4 py-4 sm:px-7">
        <div className="mx-auto flex w-full max-w-262.5 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F0EEFF] text-[#5848F5]">
              <BrainCircuit className="h-4.5 w-4.5" />
            </div>
            <div>
              <h1 className="text-[17px] font-semibold tracking-tight text-[#17213D]">AI Support Chat</h1>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                Ask about customer relationships. Answers are grounded in your saved memories.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 pl-12 sm:pl-0">
            <label htmlFor="chat-customer" className="sr-only">Customer scope</label>
            <select
              id="chat-customer"
              value={selectedCustomerId}
              onChange={(event) => setSelectedCustomerId(event.target.value)}
              className="h-9 min-w-0 max-w-52.5 rounded-lg border border-[#E3E7F5] bg-white px-2.5 text-[11px] text-slate-700 focus:border-indigo-300"
            >
              <option value="">All customers</option>
              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.company_name}{customer.is_demo ? ' (Sample Customer)' : ''}
                </option>
              ))}
            </select>
            <button type="button" onClick={clearChat} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E3E7F5] bg-white px-2.5 text-[11px] font-medium text-slate-600 transition hover:border-indigo-200 hover:text-indigo-700">
              <Plus className="h-3.5 w-3.5" />
              New Chat
            </button>
            {messages.length > 0 && (
              <button type="button" onClick={clearChat} aria-label="Clear conversation" title="Clear conversation" className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E3E7F5] bg-white text-slate-500 transition hover:border-rose-200 hover:text-rose-600">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-7">
        <div className="mx-auto flex min-h-full w-full max-w-215 flex-col">
          {messages.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-8">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFEDFF] text-[#5D4BFF]">
                <Sparkles className="h-5 w-5" />
              </div>
              <h2 className="text-center text-xl font-semibold tracking-tight text-[#17213D] sm:text-2xl">
                How can I help you today?
              </h2>
              <p className="mt-2 max-w-md text-center text-xs leading-relaxed text-slate-500">
                Ask a question about your customers, past conversations, or next steps.
                Choose a customer above to focus the answer.
              </p>
              <div className="mt-7 grid w-full grid-cols-1 gap-2.5 sm:grid-cols-3">
                {suggestedPrompts.map((prompt) => (
                  <button
                    type="button"
                    key={prompt}
                    onClick={() => void ask(prompt)}
                    className="group flex min-h-20.5 items-start gap-3 rounded-xl border border-[#E5E8F7] bg-white p-3.5 text-left shadow-[0_1px_2px_rgba(30,41,90,0.03)] transition hover:border-[#C8C2FF] hover:shadow-[0_5px_18px_rgba(76,64,200,0.08)]"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F0EEFF] text-[#5D4BFF]">
                      <Sparkles className="h-3.5 w-3.5" />
                    </span>
                    <span className="pt-1 text-[11px] font-medium leading-relaxed text-slate-700 group-hover:text-[#5143DF]">{prompt}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-5 pb-6">
              {messages.map((message) => (
                <div key={message.id} className={`flex items-start gap-2.5 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  {message.role === 'assistant' && (
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#EFEDFF] text-[#5D4BFF]">
                      <BrainCircuit className="h-3.5 w-3.5" />
                    </div>
                  )}
                  <div className={`max-w-[88%] sm:max-w-[78%] ${message.role === 'user' ? 'order-first' : ''}`}>
                    <div className={`rounded-2xl px-4 py-3 text-[12px] leading-[1.75] shadow-[0_1px_2px_rgba(20,30,70,0.04)] ${
                      message.role === 'user'
                        ? 'rounded-tr-md bg-[#F0EEFF] text-[#26315B]'
                        : 'rounded-tl-md border border-[#E5E8F5] bg-white text-slate-700'
                    }`}>
                      {message.role === 'assistant'
                        ? <MarkdownMessage text={message.text} />
                        : <p className="whitespace-pre-wrap">{message.text}</p>}
                    </div>
                    {message.role === 'assistant' && (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[9px] font-medium text-emerald-700">
                          <Check className="h-3 w-3" /> Memory used
                        </span>
                        {message.sources?.map((source, index) => (
                          <span key={`${source.type}-${index}`} className="rounded-full bg-slate-100 px-2 py-1 text-[9px] text-slate-500">{source.label}</span>
                        ))}
                        <button type="button" onClick={() => void copyMessage(message)} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[9px] text-slate-500 hover:bg-white hover:text-indigo-700">
                          {copiedId === message.id ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                          {copiedId === message.id ? 'Copied' : 'Copy'}
                        </button>
                        <button type="button" onClick={() => void ask(message.question || '')} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[9px] text-slate-500 hover:bg-white hover:text-indigo-700">
                          <RefreshCw className="h-3 w-3" /> Regenerate
                        </button>
                      </div>
                    )}
                  </div>
                  {message.role === 'user' && (
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E8EBF5] text-slate-600">
                      <UserRound className="h-3.5 w-3.5" />
                    </div>
                  )}
                </div>
              ))}
              {loading && (
                <div className="flex items-center gap-2.5 pl-1 text-[11px] text-slate-500">
                  <LoaderCircle className="h-4 w-4 animate-spin text-[#5D4BFF]" />
                  Searching customer memories...
                </div>
              )}
              <div ref={conversationEnd} />
            </div>
          )}
        </div>
      </div>

      <div className="shrink-0 border-t border-[#E8EBF6] bg-white/75 px-4 py-3 sm:px-7 sm:py-4">
        <div className="mx-auto max-w-215">
          {error && <p role="alert" className="mb-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-700">{error}</p>}
          <form onSubmit={submit} className="flex items-center gap-2 rounded-xl border border-[#DEE3F3] bg-white p-1.5 shadow-[0_3px_15px_rgba(37,48,100,0.05)] focus-within:border-[#BDB5FF] focus-within:ring-2 focus-within:ring-[#EFEDFF]">
            <label htmlFor="chat-prompt" className="sr-only">Your message</label>
            <input
              id="chat-prompt"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Ask a question about your customers..."
              className="h-9 min-w-0 flex-1 bg-transparent px-2.5 text-[11px] text-slate-700 placeholder:text-slate-400"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send message"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#5D4BFF] text-white transition hover:bg-[#4E3FE3] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          </form>
          <p className="mt-2 text-center text-[9px] text-slate-400">AI responses can be inaccurate. Verify important details with your source records.</p>
        </div>
      </div>
    </section>
  );
}
