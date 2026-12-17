export interface SystemStatus {
  hindsight: {
    mode: 'cloud' | 'local' | 'demo';
    connected: boolean;
    isDemo: boolean;
    apiUrl: string;
    version?: string;
    error?: string;
  };
  llm: {
    configured: boolean;
    provider: 'groq' | 'demo';
    model: string;
    availableModels: string[];
  };
}

export interface Customer {
  id: number;
  company_name: string;
  industry: string;
  contact_person: string;
  email: string;
  phone: string;
  company_size: string;
  relationship_owner: string;
  relationship_status: 'active' | 'at_risk' | 'prospect' | 'expanding' | 'inactive';
  health_score: number;
  last_interaction_at: string | null;
  next_follow_up_at: string | null;
  hindsight_bank_id?: string;
  summary_notes: string;
  is_demo: number;
  interaction_count?: number;
  open_commitments_count?: number;
  created_at: string;
  updated_at: string;
}

export interface Contact {
  id: number;
  customer_id: number;
  name: string;
  title: string;
  email: string;
  phone: string;
  is_primary: number;
}

export interface Interaction {
  id: number;
  customer_id: number;
  company_name?: string;
  interaction_type: 'meeting' | 'call' | 'email' | 'negotiation' | 'follow_up' | 'other';
  interaction_date: string;
  participants: string;
  subject: string;
  raw_notes: string;
  requirements_text: string;
  objections_text: string;
  pricing_text: string;
  decisions_text: string;
  promises_text: string;
  next_steps_text: string;
  ai_summary: string;
  ai_status: 'pending' | 'processed' | 'failed' | 'demo';
  hindsight_status: 'pending' | 'retained' | 'failed' | 'demo';
  ai_error?: string | null;
  hindsight_error?: string | null;
  is_demo: number;
  created_at: string;
}

export interface ExtractedFact {
  id: number;
  interaction_id: number;
  customer_id: number;
  category: 'fact' | 'preference' | 'requirement' | 'objection' | 'pricing' | 'decision' | 'follow_up';
  content: string;
  source_type: 'ai' | 'manual' | 'demo';
  resolved: number;
  created_at: string;
}

export interface Commitment {
  id: number;
  customer_id: number;
  company_name?: string;
  interaction_id: number | null;
  source_interaction_subject?: string | null;
  title: string;
  description: string;
  responsible_person: string;
  due_date: string | null;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'pending' | 'in_progress' | 'completed' | 'overdue' | 'cancelled';
  is_demo: number;
  created_at: string;
}

export interface Insight {
  id: string;
  customer_id: number | null;
  company_name: string | null;
  insight_type: string;
  title: string;
  description: string;
  why_it_matters: string;
  source_evidence: string;
  recommended_action: string;
  severity: 'low' | 'medium' | 'high';
  evidence_type: 'data_backed' | 'ai_suggestion';
}

export interface RecalledMemory {
  id: string;
  text: string;
  type: string;
  context?: string | null;
  occurred_start?: string | null;
  isDemo: boolean;
}

export interface MemoryLog {
  id: number;
  customer_id: number | null;
  company_name?: string | null;
  interaction_id: number | null;
  operation: 'retain' | 'recall' | 'reflect';
  bank_id: string;
  query_or_summary: string;
  status: 'success' | 'failed' | 'demo';
  mode: 'cloud' | 'local' | 'demo';
  details: string;
  latency_ms: number;
  created_at: string;
}

export interface MeetingBriefingContent {
  customerOverview: string;
  relationshipHistory: string;
  previousInteractionsSummary: string;
  importantRequirements: string[];
  previousObjections: string[];
  pricingDiscussions: string[];
  decisionsMade: string[];
  openCommitments: string[];
  overdueFollowUps: string[];
  customerPreferences: string[];
  potentialRisks: string[];
  recommendedDiscussionPoints: string[];
  suggestedNextActions: string[];
}

export interface Briefing {
  id: number;
  customer_id: number;
  company_name?: string;
  objective: string;
  content: MeetingBriefingContent;
  hindsight_used: number;
  llm_mode: 'groq' | 'demo';
  created_at: string;
}
