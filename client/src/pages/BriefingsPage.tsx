import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FileText, Sparkles, Copy, Check, RefreshCw, Loader2 } from 'lucide-react';
import { api } from '../api/client';
import type { Briefing, Customer, RecalledMemory } from '../types';
import { Badge } from '../components/ui/Badge';
import { CompanyAvatar } from '../components/ui/CompanyAvatar';
import { EmptyState } from '../components/ui/EmptyState';

export function BriefingsPage() {
  const [searchParams] = useSearchParams();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [briefings, setBriefings] = useState<Briefing[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState(searchParams.get('customerId') || '');
  const [objective, setObjective] = useState('');
  const [activeBriefing, setActiveBriefing] = useState<Briefing | null>(null);
  const [recalledMemories, setRecalledMemories] = useState<RecalledMemory[]>([]);
  const [generating, setGenerating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const loadData = async () => {
    try {
      setLoading(true);
      const [cuRes, brRes] = await Promise.all([
        api.get<{ customers: Customer[] }>('/customers'),
        api.get<{ briefings: Briefing[] }>('/briefings'),
      ]);
      setCustomers(cuRes.customers);
      setBriefings(brRes.briefings);
      if (!selectedCustomerId && cuRes.customers.length > 0) {
        setSelectedCustomerId(String(cuRes.customers[0].id));
      }
      if (!activeBriefing && brRes.briefings.length > 0) {
        setActiveBriefing(brRes.briefings[0]);
      }
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load briefings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleGenerate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!selectedCustomerId) return;
    setGenerating(true);
    setError('');
    try {
      const res = await api.post<{
        briefing: Briefing;
        memoriesRecalled: RecalledMemory[];
        llmError: string | null;
      }>('/briefings/generate', {
        customer_id: Number(selectedCustomerId),
        objective,
      });
      setActiveBriefing(res.briefing);
      setRecalledMemories(res.memoriesRecalled || []);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate briefing');
    } finally {
      setGenerating(false);
    }
  };

  const copyBriefing = async () => {
    if (!activeBriefing) return;
    const c = activeBriefing.content;
    const text = [
      `MEETING BRIEFING — ${activeBriefing.company_name || ''}`,
      activeBriefing.objective ? `Objective: ${activeBriefing.objective}` : '',
      `\n1. Customer Overview\n${c.customerOverview}`,
      `\n2. Relationship History\n${c.relationshipHistory}`,
      `\n3. Previous Interactions Summary\n${c.previousInteractionsSummary}`,
      `\n4. Important Requirements\n- ${c.importantRequirements.join('\n- ')}`,
      `\n5. Previously Raised Objections\n- ${c.previousObjections.join('\n- ')}`,
      `\n6. Previous Pricing Discussions\n- ${c.pricingDiscussions.join('\n- ')}`,
      `\n7. Decisions Made\n- ${c.decisionsMade.join('\n- ')}`,
      `\n8. Open Commitments\n- ${c.openCommitments.join('\n- ')}`,
      `\n9. Overdue Follow-Ups\n- ${c.overdueFollowUps.join('\n- ')}`,
      `\n10. Customer Preferences\n- ${c.customerPreferences.join('\n- ')}`,
      `\n11. Potential Relationship Risks\n- ${c.potentialRisks.join('\n- ')}`,
      `\n12. Recommended Discussion Points\n- ${c.recommendedDiscussionPoints.join('\n- ')}`,
      `\n13. Suggested Next Actions\n- ${c.suggestedNextActions.join('\n- ')}`,
    ]
      .filter(Boolean)
      .join('\n');

    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Meeting Briefings</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          AI briefing workspace grounded in Hindsight memory recall, open commitments, and historical discussions.
        </p>
      </div>

      {/* Generator Bar */}
      <form
        onSubmit={handleGenerate}
        className="bg-white rounded-2xl border border-slate-200/90 p-4 flex flex-col lg:flex-row gap-3 shadow-2xs"
      >
        <div className="lg:w-64">
          <label className="block text-[11px] font-medium text-slate-600 mb-1">Customer *</label>
          <select
            required
            value={selectedCustomerId}
            onChange={(e) => setSelectedCustomerId(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.company_name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex-1">
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            Upcoming Meeting Objective (Optional)
          </label>
          <input
            value={objective}
            onChange={(e) => setObjective(e.target.value)}
            placeholder="e.g., Close Phase 1 MSA and confirm EU-Central data residency"
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
          />
        </div>
        <div className="flex items-end">
          <button
            type="submit"
            disabled={generating || !selectedCustomerId}
            className="w-full lg:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 shadow-xs"
          >
            {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            {generating ? 'Recalling & Generating...' : 'Generate Briefing'}
          </button>
        </div>
      </form>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">{error}</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Saved Briefings Rail */}
        <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200/90 p-4 space-y-2 h-fit shadow-2xs">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
            Saved Briefings ({briefings.length})
          </h2>
          {loading ? (
            <div className="h-32 bg-slate-50 rounded-lg animate-pulse" />
          ) : briefings.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 text-center">No saved briefings yet.</p>
          ) : (
            briefings.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  setActiveBriefing(b);
                  setSelectedCustomerId(String(b.customer_id));
                }}
                className={`w-full text-left p-3 rounded-xl border transition-all ${
                  activeBriefing?.id === b.id
                    ? 'bg-indigo-50/80 border-indigo-200'
                    : 'bg-white border-slate-100 hover:bg-slate-50'
                }`}
              >
                <div className="text-xs font-semibold text-slate-900 truncate">{b.company_name}</div>
                <div className="text-[11px] text-slate-500 truncate mt-0.5">
                  {b.objective || 'General relationship briefing'}
                </div>
                <div className="text-[10px] text-slate-400 mt-1">{b.created_at.split('T')[0]}</div>
              </button>
            ))
          )}
        </div>

        {/* Active Briefing Document */}
        <div className="lg:col-span-9">
          {!activeBriefing ? (
            <EmptyState
              icon={FileText}
              title="No briefing selected"
              description="Select a customer above and click Generate Briefing to synthesize a grounded meeting brief."
            />
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-6 space-y-6 shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="flex items-start gap-3">
                  <CompanyAvatar name={activeBriefing.company_name || 'Account'} size="md" />
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-base font-semibold text-slate-900">
                        {activeBriefing.company_name} — Executive Briefing
                      </h2>
                      <Badge dot variant={activeBriefing.hindsight_used ? 'emerald' : 'amber'}>
                        {activeBriefing.hindsight_used ? 'Hindsight Recalled' : 'DB + Demo Memory'}
                      </Badge>
                      <Badge variant={activeBriefing.llm_mode === 'groq' ? 'indigo' : 'neutral'}>
                        LLM: {activeBriefing.llm_mode}
                      </Badge>
                    </div>
                    {activeBriefing.objective && (
                      <p className="text-xs text-slate-600 mt-1">
                        <span className="font-medium text-slate-800">Objective:</span> {activeBriefing.objective}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleGenerate()}
                    disabled={generating}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Refresh
                  </button>
                  <button
                    type="button"
                    onClick={copyBriefing}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0B1324] text-white rounded-lg hover:bg-slate-800"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>

              {recalledMemories.length > 0 && (
                <div className="p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-100">
                  <div className="text-xs font-semibold text-indigo-900 mb-1.5">
                    Hindsight Memories Grounding This Brief ({recalledMemories.length})
                  </div>
                  <ul className="space-y-1 text-xs text-indigo-950/80">
                    {recalledMemories.slice(0, 4).map((m) => (
                      <li key={m.id}>• {m.text}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <SectionText title="1. Customer Overview" body={activeBriefing.content.customerOverview} />
                <SectionText title="2. Relationship History" body={activeBriefing.content.relationshipHistory} />
              </div>

              <SectionText
                title="3. Summary of Previous Interactions"
                body={activeBriefing.content.previousInteractionsSummary}
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <SectionList title="4. Important Requirements" items={activeBriefing.content.importantRequirements} />
                <SectionList title="5. Previously Raised Objections" items={activeBriefing.content.previousObjections} />
                <SectionList title="6. Previous Pricing Discussions" items={activeBriefing.content.pricingDiscussions} />
                <SectionList title="7. Decisions Already Made" items={activeBriefing.content.decisionsMade} />
                <SectionList title="8. Open Commitments" items={activeBriefing.content.openCommitments} />
                <SectionList title="9. Overdue Follow-Ups" items={activeBriefing.content.overdueFollowUps} highlight />
                <SectionList title="10. Customer Preferences" items={activeBriefing.content.customerPreferences} />
                <SectionList title="11. Potential Relationship Risks" items={activeBriefing.content.potentialRisks} highlight />
                <SectionList
                  title="12. Recommended Discussion Points"
                  items={activeBriefing.content.recommendedDiscussionPoints}
                />
                <SectionList title="13. Suggested Next Actions" items={activeBriefing.content.suggestedNextActions} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SectionText({ title, body }: { title: string; body: string }) {
  return (
    <div className="p-4 rounded-xl bg-slate-50/70 border border-slate-200/70">
      <h3 className="text-xs font-semibold text-slate-900 mb-1.5">{title}</h3>
      <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">{body}</p>
    </div>
  );
}

function SectionList({ title, items, highlight = false }: { title: string; items: string[]; highlight?: boolean }) {
  return (
    <div
      className={`p-4 rounded-xl border ${
        highlight ? 'bg-amber-50/40 border-amber-200/80' : 'bg-slate-50/70 border-slate-200/70'
      }`}
    >
      <h3 className="text-xs font-semibold text-slate-900 mb-2">{title}</h3>
      <ul className="space-y-1.5 text-xs text-slate-700">
        {items.map((item, idx) => (
          <li key={idx} className="leading-relaxed">
            • {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
