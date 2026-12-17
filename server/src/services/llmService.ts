import Groq from 'groq-sdk';
import type Database from 'better-sqlite3';
import { z } from 'zod';
import { getEnvConfig } from '../config.js';

export const RECOMMENDED_GROQ_MODELS = [
  'openai/gpt-oss-120b',
  'qwen/qwen3-32b',
];

export const ExtractedCommitmentSchema = z.object({
  title: z.string().min(1),
  description: z.string().default(''),
  responsiblePerson: z.string().min(1),
  dueDate: z.string().nullable().default(null),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
});

export const ExtractedInteractionSchema = z.object({
  summary: z.string().min(1),
  facts: z.array(z.string()).default([]),
  preferences: z.array(z.string()).default([]),
  requirements: z.array(z.string()).default([]),
  objections: z.array(z.string()).default([]),
  pricingDiscussions: z.array(z.string()).default([]),
  decisions: z.array(z.string()).default([]),
  followUpActions: z.array(z.string()).default([]),
  commitments: z.array(ExtractedCommitmentSchema).default([]),
  memoryStatements: z.array(z.string()).default([]),
});

export type ExtractedInteraction = z.infer<typeof ExtractedInteractionSchema>;

export const MeetingBriefingSchema = z.object({
  customerOverview: z.string(),
  relationshipHistory: z.string(),
  previousInteractionsSummary: z.string(),
  importantRequirements: z.array(z.string()),
  previousObjections: z.array(z.string()),
  pricingDiscussions: z.array(z.string()),
  decisionsMade: z.array(z.string()),
  openCommitments: z.array(z.string()),
  overdueFollowUps: z.array(z.string()),
  customerPreferences: z.array(z.string()),
  potentialRisks: z.array(z.string()),
  recommendedDiscussionPoints: z.array(z.string()),
  suggestedNextActions: z.array(z.string()),
});

export type MeetingBriefingContent = z.infer<typeof MeetingBriefingSchema>;

export interface LlmStatus {
  configured: boolean;
  provider: 'groq' | 'demo';
  model: string;
  availableModels: string[];
}

export function getEffectiveLlmConfig(db: Database.Database): LlmStatus {
  const env = getEnvConfig();
  const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get('groq_model') as
    | { value: string }
    | undefined;
  const model = row?.value || env.groqModel || 'openai/gpt-oss-120b';
  const configured = Boolean(env.groqApiKey);

  return {
    configured,
    provider: configured ? 'groq' : 'demo',
    model,
    availableModels: RECOMMENDED_GROQ_MODELS,
  };
}

function getGroqClient(): Groq | null {
  const key = getEnvConfig().groqApiKey;
  if (!key) return null;
  return new Groq({ apiKey: key, timeout: 25000 });
}

function parseJsonSafely(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  return JSON.parse(candidate);
}

async function callGroqJson<T>(
  db: Database.Database,
  systemPrompt: string,
  userPrompt: string,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>
): Promise<{ ok: true; data: T; model: string } | { ok: false; error: string }> {
  const cfg = getEffectiveLlmConfig(db);
  const client = getGroqClient();
  if (!client) {
    return { ok: false, error: 'GROQ_API_KEY is not configured' };
  }

  try {
    const completion = await client.chat.completions.create({
      model: cfg.model,
      temperature: 0.15,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    });

    const content = completion.choices?.[0]?.message?.content;
    if (!content) {
      return { ok: false, error: 'Groq returned an empty response' };
    }

    const parsed = parseJsonSafely(content);
    const validated = schema.safeParse(parsed);
    if (!validated.success) {
      return {
        ok: false,
        error: `AI response failed schema validation: ${validated.error.issues[0]?.message || 'invalid format'}`,
      };
    }

    return { ok: true, data: validated.data, model: cfg.model };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Groq API request failed';
    return { ok: false, error: msg };
  }
}

function splitNonEmpty(text: string): string[] {
  return text
    .split(/\n|;|(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 3);
}

function extractIsoDateIfPresent(text: string): string | null {
  const isoMatch = text.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  return isoMatch ? isoMatch[1] : null;
}

export function deterministicExtractInteraction(input: {
  customerName: string;
  interactionType: string;
  subject: string;
  participants: string;
  rawNotes: string;
  requirementsText: string;
  objectionsText: string;
  pricingText: string;
  decisionsText: string;
  promisesText: string;
  nextStepsText: string;
}): ExtractedInteraction {
  const requirements = splitNonEmpty(input.requirementsText);
  const objections = splitNonEmpty(input.objectionsText);
  const pricingDiscussions = splitNonEmpty(input.pricingText);
  const decisions = splitNonEmpty(input.decisionsText);
  const followUpActions = splitNonEmpty(input.nextStepsText);
  const rawSentences = splitNonEmpty(input.rawNotes);

  const preferences: string[] = [];
  const facts: string[] = [];
  const commitments: Array<z.infer<typeof ExtractedCommitmentSchema>> = [];

  for (const s of rawSentences) {
    const lower = s.toLowerCase();
    if (lower.includes('prefer') || lower.includes('prefers') || lower.includes('likes')) {
      preferences.push(s);
    } else if (
      lower.includes('require') ||
      lower.includes('need') ||
      lower.includes('must have')
    ) {
      if (!requirements.includes(s)) requirements.push(s);
    } else if (
      lower.includes('object') ||
      lower.includes('concern') ||
      lower.includes('pushback') ||
      lower.includes('blocker') ||
      lower.includes('too expensive')
    ) {
      if (!objections.includes(s)) objections.push(s);
    } else if (lower.includes('$') || lower.includes('budget') || lower.includes('pric') || lower.includes('discount')) {
      if (!pricingDiscussions.includes(s)) pricingDiscussions.push(s);
    } else if (lower.includes('decid') || lower.includes('agreed')) {
      if (!decisions.includes(s)) decisions.push(s);
    } else if (lower.includes('promis') || lower.includes('will send') || lower.includes('committed')) {
      // handled below if not in promisesText
      facts.push(s);
    } else {
      facts.push(s);
    }
  }

  const promiseLines = splitNonEmpty(input.promisesText);
  for (const line of promiseLines) {
    commitments.push({
      title: line.length > 72 ? `${line.slice(0, 69)}...` : line,
      description: line,
      responsiblePerson: input.participants.split(',')[0]?.trim() || 'Account Owner',
      dueDate: extractIsoDateIfPresent(line),
      priority: line.toLowerCase().includes('urgent') || line.toLowerCase().includes('asap') ? 'high' : 'medium',
    });
  }

  const memoryStatements = [
    `${input.customerName} (${input.interactionType} - ${input.subject}): ${rawSentences.slice(0, 2).join(' ')}`,
    ...preferences.map((p) => `Preference: ${p}`),
    ...requirements.map((r) => `Requirement: ${r}`),
    ...objections.map((o) => `Objection: ${o}`),
    ...pricingDiscussions.map((p) => `Pricing: ${p}`),
    ...decisions.map((d) => `Decision: ${d}`),
    ...promiseLines.map((p) => `Commitment: ${p}`),
  ].filter(Boolean);

  const summaryParts = [
    `${input.interactionType.toUpperCase()} regarding "${input.subject}".`,
    requirements.length ? `${requirements.length} requirement(s) noted.` : '',
    objections.length ? `${objections.length} objection(s) raised.` : '',
    commitments.length ? `${commitments.length} commitment(s) captured.` : '',
  ].filter(Boolean);

  return {
    summary: summaryParts.join(' '),
    facts: facts.slice(0, 6),
    preferences,
    requirements,
    objections,
    pricingDiscussions,
    decisions,
    followUpActions,
    commitments,
    memoryStatements: memoryStatements.slice(0, 10),
  };
}

export async function extractInteractionWithLlm(
  db: Database.Database,
  input: {
    customerName: string;
    interactionType: string;
    subject: string;
    participants: string;
    rawNotes: string;
    requirementsText: string;
    objectionsText: string;
    pricingText: string;
    decisionsText: string;
    promisesText: string;
    nextStepsText: string;
  }
): Promise<{
  mode: 'groq' | 'demo';
  data: ExtractedInteraction;
  error?: string;
}> {
  const cfg = getEffectiveLlmConfig(db);
  if (!cfg.configured) {
    return {
      mode: 'demo',
      data: deterministicExtractInteraction(input),
    };
  }

  const systemPrompt = `You are PROMISE, an enterprise business relationship intelligence extractor.
Extract ONLY facts explicitly supported by the provided interaction notes.
CRITICAL RULES:
1. Do NOT invent deadlines. If no explicit date (YYYY-MM-DD) is stated for a commitment, set dueDate to null.
2. Do NOT fabricate requirements, pricing, or decisions not present in the input.
3. Return valid JSON matching this exact shape:
{
  "summary": "1-2 sentence factual summary",
  "facts": ["..."],
  "preferences": ["..."],
  "requirements": ["..."],
  "objections": ["..."],
  "pricingDiscussions": ["..."],
  "decisions": ["..."],
  "followUpActions": ["..."],
  "commitments": [{ "title": "...", "description": "...", "responsiblePerson": "...", "dueDate": "YYYY-MM-DD or null", "priority": "low|medium|high|urgent" }],
  "memoryStatements": ["concise standalone memory sentences for Hindsight retention"]
}`;

  const userPrompt = `Customer: ${input.customerName}
Type: ${input.interactionType}
Subject: ${input.subject}
Participants: ${input.participants}
Notes: ${input.rawNotes}
Explicit Requirements Field: ${input.requirementsText || 'None'}
Explicit Objections Field: ${input.objectionsText || 'None'}
Explicit Pricing Field: ${input.pricingText || 'None'}
Explicit Decisions Field: ${input.decisionsText || 'None'}
Explicit Promises Field: ${input.promisesText || 'None'}
Explicit Next Steps Field: ${input.nextStepsText || 'None'}`;

  const res = await callGroqJson(db, systemPrompt, userPrompt, ExtractedInteractionSchema);
  if (res.ok) {
    return { mode: 'groq', data: res.data };
  }

  return {
    mode: 'demo',
    data: deterministicExtractInteraction(input),
    error: res.error,
  };
}

export async function generateBriefingWithLlm(
  db: Database.Database,
  context: {
    customer: {
      company_name: string;
      industry: string;
      contact_person: string;
      relationship_status: string;
      health_score: number;
      relationship_owner: string;
      summary_notes: string;
    };
    objective: string;
    interactions: Array<{ interaction_date: string; interaction_type: string; subject: string; ai_summary: string; raw_notes: string }>;
    facts: Array<{ category: string; content: string }>;
    commitments: Array<{ title: string; status: string; due_date: string | null; responsible_person: string; priority: string }>;
    recalledMemories: Array<{ text: string; type: string; isDemo: boolean }>;
  }
): Promise<{
  mode: 'groq' | 'demo';
  briefing: MeetingBriefingContent;
  error?: string;
}> {
  const fallbackBriefing = (): MeetingBriefingContent => {
    const byCat = (cat: string) =>
      context.facts.filter((f) => f.category === cat).map((f) => f.content);

    const openComms = context.commitments
      .filter((c) => c.status === 'pending' || c.status === 'in_progress')
      .map((c) => `${c.title} (Owner: ${c.responsible_person}, Due: ${c.due_date || 'Unspecified'}, Status: ${c.status})`);

    const overdueComms = context.commitments
      .filter((c) => c.status === 'overdue')
      .map((c) => `${c.title} (Owner: ${c.responsible_person}, Due: ${c.due_date || 'Unspecified'})`);

    const reqs = byCat('requirement');
    const objs = byCat('objection');
    const pricing = byCat('pricing');
    const decisions = byCat('decision');
    const prefs = byCat('preference');

    const risks: string[] = [];
    if (overdueComms.length > 0) risks.push(`${overdueComms.length} overdue commitment(s) require immediate resolution.`);
    if (context.customer.health_score < 60) risks.push(`Relationship health score is low (${context.customer.health_score}/100).`);
    if (objs.length > 0) risks.push(`${objs.length} historical objection(s) on record must be addressed.`);

    const recPoints: string[] = [];
    if (context.objective) recPoints.push(`Align on stated meeting objective: ${context.objective}`);
    if (overdueComms.length > 0) recPoints.push(`Acknowledge and close overdue commitment: ${overdueComms[0]}`);
    if (objs.length > 0) recPoints.push(`Address open/previous objection: ${objs[0]}`);
    if (reqs.length > 0) recPoints.push(`Confirm progress on requirement: ${reqs[0]}`);

    return {
      customerOverview: `${context.customer.company_name} (${context.customer.industry}) — Primary contact: ${context.customer.contact_person}. Status: ${context.customer.relationship_status}, Health Score: ${context.customer.health_score}/100. ${context.customer.summary_notes || ''}`.trim(),
      relationshipHistory:
        context.interactions.length > 0
          ? `${context.interactions.length} recorded interaction(s) managed by ${context.customer.relationship_owner}.`
          : 'No prior interactions recorded yet.',
      previousInteractionsSummary:
        context.interactions.length > 0
          ? context.interactions
              .slice(0, 5)
              .map((i) => `• [${i.interaction_date.split('T')[0]}] ${i.interaction_type.toUpperCase()} — ${i.subject}: ${i.ai_summary || i.raw_notes.slice(0, 140)}`)
              .join('\n')
          : 'Not available — no interactions recorded.',
      importantRequirements: reqs.length ? reqs : ['Not available — no requirements recorded.'],
      previousObjections: objs.length ? objs : ['Not available — no objections recorded.'],
      pricingDiscussions: pricing.length ? pricing : ['Not available — no pricing discussions recorded.'],
      decisionsMade: decisions.length ? decisions : ['Not available — no formal decisions recorded.'],
      openCommitments: openComms.length ? openComms : ['No open commitments.'],
      overdueFollowUps: overdueComms.length ? overdueComms : ['No overdue follow-ups.'],
      customerPreferences: prefs.length ? prefs : ['Not available — no explicit preferences recorded.'],
      potentialRisks: risks.length ? risks : ['No immediate risks flagged from current records.'],
      recommendedDiscussionPoints: recPoints.length ? recPoints : ['Confirm current priorities and next steps.'],
      suggestedNextActions:
        openComms.length || overdueComms.length
          ? ['Resolve any overdue commitments before proposing expansion.', 'Send a concise post-meeting recap confirming owners and dates.']
          : ['Document new requirements and confirm next follow-up date.'],
    };
  };

  const cfg = getEffectiveLlmConfig(db);
  if (!cfg.configured) {
    return { mode: 'demo', briefing: fallbackBriefing() };
  }

  const systemPrompt = `You are PROMISE, an AI Business Relationship Intelligence Briefing Generator.
Generate a grounded, executive-ready meeting briefing using ONLY the provided customer database records and Hindsight memories.
CRITICAL RULES:
- Never fabricate conversations, promises, pricing, or preferences.
- If information for a section is missing, explicitly state "Not available — no records found."
- Return valid JSON with these exact 13 keys:
customerOverview (string), relationshipHistory (string), previousInteractionsSummary (string),
importantRequirements (string[]), previousObjections (string[]), pricingDiscussions (string[]),
decisionsMade (string[]), openCommitments (string[]), overdueFollowUps (string[]),
customerPreferences (string[]), potentialRisks (string[]), recommendedDiscussionPoints (string[]),
suggestedNextActions (string[]).`;

  const userPrompt = JSON.stringify(context);
  const res = await callGroqJson(db, systemPrompt, userPrompt, MeetingBriefingSchema);
  if (res.ok) {
    return { mode: 'groq', briefing: res.data };
  }

  return { mode: 'demo', briefing: fallbackBriefing(), error: res.error };
}

export async function answerQuestionWithLlm(
  db: Database.Database,
  params: {
    question: string;
    customerName?: string;
    groundedContext: string;
  }
): Promise<{ mode: 'groq' | 'demo'; answer: string; error?: string }> {
  const cfg = getEffectiveLlmConfig(db);
  const client = getGroqClient();

  if (!client) {
    return {
      mode: 'demo',
      answer: params.groundedContext
        ? `[Demo Assistant — Grounded in Database & Demo Memory]\n\n${params.groundedContext}`
        : 'No matching records or memories were found to answer that question.',
    };
  }

  try {
    const completion = await client.chat.completions.create({
      model: cfg.model,
      temperature: 0.2,
      messages: [
        {
          role: 'system',
          content:
            'You are SupportMind AI Assistant. Answer using the current customer message and the provided customer-specific database records and Hindsight memories. Never use or infer information from another customer. When a relevant Hindsight memory records an earlier issue, preference, or troubleshooting step, acknowledge it and continue from that point; do not ask the customer to repeat information already present. Do not invent facts. If context is insufficient, say what is known and ask only for the missing detail.',
        },
        {
          role: 'user',
          content: `Question: ${params.question}\n${params.customerName ? `Scoped Customer: ${params.customerName}\n` : ''}\nGrounded Context:\n${params.groundedContext}`,
        },
      ],
    });

    const answer = completion.choices?.[0]?.message?.content?.trim();
    if (!answer) {
      throw new Error('Groq returned an empty response');
    }
    return { mode: 'groq', answer };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Groq request failed';
    return {
      mode: 'demo',
      answer: `[Fallback — Groq unavailable: ${msg}]\n\n${params.groundedContext}`,
      error: msg,
    };
  }
}
