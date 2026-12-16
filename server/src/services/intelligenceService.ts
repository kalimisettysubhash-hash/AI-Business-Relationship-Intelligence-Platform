import type Database from 'better-sqlite3';

export interface ComputedInsight {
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

export function syncOverdueCommitments(db: Database.Database): number {
  const today = new Date().toISOString().split('T')[0];
  const result = db
    .prepare(`
      UPDATE commitments
      SET status = 'overdue', updated_at = datetime('now')
      WHERE due_date IS NOT NULL
        AND due_date < ?
        AND status IN ('pending', 'in_progress')
    `)
    .run(today);
  return result.changes;
}

export function generateDataBackedInsights(db: Database.Database): ComputedInsight[] {
  syncOverdueCommitments(db);
  const insights: ComputedInsight[] = [];

  // 1. Overdue commitments
  const overdueRows = db
    .prepare(`
      SELECT c.id, c.title, c.due_date, c.responsible_person, c.customer_id, cu.company_name
      FROM commitments c
      JOIN customers cu ON cu.id = c.customer_id
      WHERE c.status = 'overdue'
      ORDER BY c.due_date ASC
    `)
    .all() as Array<{
    id: number;
    title: string;
    due_date: string | null;
    responsible_person: string;
    customer_id: number;
    company_name: string;
  }>;

  for (const row of overdueRows) {
    insights.push({
      id: `overdue-${row.id}`,
      customer_id: row.customer_id,
      company_name: row.company_name,
      insight_type: 'overdue_commitment',
      title: `Overdue commitment for ${row.company_name}`,
      description: `"${row.title}" assigned to ${row.responsible_person} was due on ${row.due_date || 'an earlier date'}.`,
      why_it_matters: 'Unfulfilled promises erode executive trust and stall deal progression.',
      source_evidence: `Commitment #${row.id} (Status: overdue, Due: ${row.due_date || 'Unspecified'})`,
      recommended_action: `Complete "${row.title}" immediately and send a concise status update to ${row.company_name}.`,
      severity: 'high',
      evidence_type: 'data_backed',
    });
  }

  // 2. Customers not contacted recently (> 14 days)
  const staleCutoff = new Date();
  staleCutoff.setDate(staleCutoff.getDate() - 14);
  const staleIso = staleCutoff.toISOString();

  const staleCustomers = db
    .prepare(`
      SELECT id, company_name, contact_person, last_interaction_at, relationship_status
      FROM customers
      WHERE relationship_status != 'inactive'
        AND (last_interaction_at IS NULL OR last_interaction_at < ?)
    `)
    .all(staleIso) as Array<{
    id: number;
    company_name: string;
    contact_person: string;
    last_interaction_at: string | null;
    relationship_status: string;
  }>;

  for (const cu of staleCustomers) {
    const lastDate = cu.last_interaction_at ? cu.last_interaction_at.split('T')[0] : 'Never';
    insights.push({
      id: `stale-${cu.id}`,
      customer_id: cu.id,
      company_name: cu.company_name,
      insight_type: 'stale_relationship',
      title: `No recent contact with ${cu.company_name}`,
      description: `Last recorded interaction with ${cu.contact_person} was ${lastDate} (over 14 days ago).`,
      why_it_matters: 'Long gaps between touchpoints increase competitor risk and reduce momentum.',
      source_evidence: `Customer record #${cu.id} (last_interaction_at: ${lastDate})`,
      recommended_action: `Schedule a brief check-in or send a value-add update to ${cu.contact_person}.`,
      severity: cu.relationship_status === 'at_risk' ? 'high' : 'medium',
      evidence_type: 'data_backed',
    });
  }

  // 3. Repeated or unresolved objections
  const objectionsByCustomer = db
    .prepare(`
      SELECT ef.customer_id, cu.company_name, COUNT(*) as cnt, GROUP_CONCAT(ef.content, ' | ') as contents
      FROM extracted_facts ef
      JOIN customers cu ON cu.id = ef.customer_id
      WHERE ef.category = 'objection' AND ef.resolved = 0
      GROUP BY ef.customer_id
      HAVING cnt >= 1
    `)
    .all() as Array<{ customer_id: number; company_name: string; cnt: number; contents: string }>;

  for (const obj of objectionsByCustomer) {
    const isRepeated = obj.cnt > 1;
    insights.push({
      id: `objection-${obj.customer_id}`,
      customer_id: obj.customer_id,
      company_name: obj.company_name,
      insight_type: isRepeated ? 'repeated_objection' : 'unresolved_objection',
      title: isRepeated
        ? `Repeated unresolved objections at ${obj.company_name}`
        : `Unresolved objection at ${obj.company_name}`,
      description: `${obj.cnt} unresolved objection(s): ${obj.contents.slice(0, 220)}`,
      why_it_matters: 'Unresolved objections frequently resurface at procurement and block final sign-off.',
      source_evidence: `${obj.cnt} unresolved objection record(s) in extracted_facts`,
      recommended_action: 'Prepare a targeted mitigation response and confirm resolution in the next meeting.',
      severity: isRepeated ? 'high' : 'medium',
      evidence_type: 'data_backed',
    });
  }

  // 4. Unresolved requirements
  const reqRows = db
    .prepare(`
      SELECT ef.customer_id, cu.company_name, COUNT(*) as cnt, GROUP_CONCAT(ef.content, ' | ') as contents
      FROM extracted_facts ef
      JOIN customers cu ON cu.id = ef.customer_id
      WHERE ef.category = 'requirement' AND ef.resolved = 0
      GROUP BY ef.customer_id
    `)
    .all() as Array<{ customer_id: number; company_name: string; cnt: number; contents: string }>;

  for (const req of reqRows) {
    insights.push({
      id: `req-${req.customer_id}`,
      customer_id: req.customer_id,
      company_name: req.company_name,
      insight_type: 'unresolved_requirement',
      title: `Open technical/business requirements for ${req.company_name}`,
      description: `${req.cnt} open requirement(s): ${req.contents.slice(0, 200)}`,
      why_it_matters: 'Confirming requirement coverage early prevents late-stage technical vetoes.',
      source_evidence: `${req.cnt} open requirement(s) linked to ${req.company_name}`,
      recommended_action: 'Verify delivery readiness with solutions engineering and share confirmation.',
      severity: 'medium',
      evidence_type: 'data_backed',
    });
  }

  // 5. Customer preferences discovered over time (AI-assisted personalization suggestion)
  const prefRows = db
    .prepare(`
      SELECT ef.customer_id, cu.company_name, ef.content
      FROM extracted_facts ef
      JOIN customers cu ON cu.id = ef.customer_id
      WHERE ef.category = 'preference'
    `)
    .all() as Array<{ customer_id: number; company_name: string; content: string }>;

  for (const pref of prefRows) {
    insights.push({
      id: `pref-${pref.customer_id}-${pref.content.slice(0, 12)}`,
      customer_id: pref.customer_id,
      company_name: pref.company_name,
      insight_type: 'customer_preference',
      title: `Communication preference learned for ${pref.company_name}`,
      description: pref.content,
      why_it_matters: 'Matching stakeholder communication style improves responsiveness and rapport.',
      source_evidence: `Extracted preference from historical interaction`,
      recommended_action: 'Tailor upcoming outreach and meeting follow-ups to match this stated preference.',
      severity: 'low',
      evidence_type: 'ai_suggestion',
    });
  }

  const severityOrder = { high: 0, medium: 1, low: 2 };
  insights.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);
  return insights;
}
