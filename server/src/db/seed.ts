import type Database from 'better-sqlite3';

function daysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString();
}

function daysFromNow(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

function dateDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().split('T')[0];
}

export function seedDatabase(db: Database.Database, forceReset = false): { seeded: boolean; message: string } {
  const existing = db.prepare('SELECT COUNT(*) as count FROM customers').get() as { count: number };
  if (existing.count > 0 && !forceReset) {
    return { seeded: false, message: 'Database already contains data.' };
  }

  const runSeed = db.transaction(() => {
    if (forceReset) {
      db.exec(`
        DELETE FROM memory_logs;
        DELETE FROM demo_memories;
        DELETE FROM insights;
        DELETE FROM briefings;
        DELETE FROM commitments;
        DELETE FROM extracted_facts;
        DELETE FROM interactions;
        DELETE FROM contacts;
        DELETE FROM customers;
        DELETE FROM users;
      `);
    }

    db.prepare(`
      INSERT OR IGNORE INTO users (name, email, role, avatar_initials)
      VALUES (?, ?, ?, ?)
    `).run('Alex Rivera', 'alex.rivera@promise-intel.io', 'VP of Strategic Accounts', 'AR');

    const insertCustomer = db.prepare(`
      INSERT INTO customers (
        company_name, industry, contact_person, email, phone, company_size,
        relationship_owner, relationship_status, health_score, last_interaction_at,
        next_follow_up_at, hindsight_bank_id, summary_notes, is_demo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);

    const insertContact = db.prepare(`
      INSERT INTO contacts (customer_id, name, title, email, phone, is_primary)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const insertInteraction = db.prepare(`
      INSERT INTO interactions (
        customer_id, interaction_type, interaction_date, participants, subject,
        raw_notes, requirements_text, objections_text, pricing_text, decisions_text,
        promises_text, next_steps_text, ai_summary, ai_status, hindsight_status, is_demo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'demo', 'demo', 1)
    `);

    const insertFact = db.prepare(`
      INSERT INTO extracted_facts (interaction_id, customer_id, category, content, source_type, resolved)
      VALUES (?, ?, ?, ?, 'demo', ?)
    `);

    const insertCommitment = db.prepare(`
      INSERT INTO commitments (
        customer_id, interaction_id, title, description, responsible_person,
        due_date, priority, status, is_demo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);

    const insertDemoMemory = db.prepare(`
      INSERT INTO demo_memories (customer_id, interaction_id, bank_id, memory_type, content)
      VALUES (?, ?, ?, ?, ?)
    `);

    const insertMemoryLog = db.prepare(`
      INSERT INTO memory_logs (customer_id, interaction_id, operation, bank_id, query_or_summary, status, mode, details, latency_ms)
      VALUES (?, ?, ?, ?, ?, 'demo', 'demo', ?, ?)
    `);

    // 1. Acme Technologies
    const acmeId = Number(
      insertCustomer.run(
        'Acme Technologies',
        'FinTech & Payments',
        'Elena Vance',
        'elena.vance@acmetech.io',
        '+1 (415) 890-3412',
        'Enterprise (1,200+ employees)',
        'Alex Rivera',
        'active',
        78,
        daysAgo(3),
        daysFromNow(2),
        'promise-customer-acme-technologies',
        'Enterprise FinTech evaluating multi-region deployment. Strong executive sponsorship from Elena Vance, but CFO requires annual billing cap and SOC2 Type II attestation.'
      ).lastInsertRowid
    );
    insertContact.run(acmeId, 'Elena Vance', 'VP of Platform Engineering', 'elena.vance@acmetech.io', '+1 (415) 890-3412', 1);
    insertContact.run(acmeId, 'Marcus Chen', 'Chief Financial Officer', 'm.chen@acmetech.io', '+1 (415) 890-3499', 0);

    const acmeInt1 = Number(
      insertInteraction.run(
        acmeId,
        'meeting',
        daysAgo(24),
        'Elena Vance, Marcus Chen, Alex Rivera',
        'Initial Architecture & Commercial Discovery',
        'Met with Elena and Marcus to review Acme Technologies Q1 platform modernization. Elena confirmed they need SSO/SAML, SOC2 Type II compliance, and 99.95% SLA. Marcus pushed back on the $145,000 annual enterprise license, stating their Q1 cap is $115,000 unless phased rollout pricing is offered. Elena prefers concise written recaps via email after calls rather than long slide decks. We promised to deliver a revised 2-phase pricing proposal and share our SOC2 Type II bridge letter.',
        'SSO/SAML authentication, SOC2 Type II compliance, 99.95% uptime SLA',
        'Annual $145,000 license exceeds $115,000 Q1 budget cap',
        'Initial quote $145,000/yr; customer requested phased rollout under $115,000 for Phase 1',
        'Agreed to evaluate a 2-phase rollout starting with 250 seats',
        'Alex Rivera promised to send revised 2-phase pricing proposal and SOC2 bridge letter',
        'Schedule commercial review once revised quote is delivered',
        'Discovery meeting surfaced strict SOC2/SSO requirements and a $115K Q1 budget ceiling. Customer prefers concise email recaps.'
      ).lastInsertRowid
    );

    const acmeInt2 = Number(
      insertInteraction.run(
        acmeId,
        'negotiation',
        daysAgo(3),
        'Elena Vance, Alex Rivera',
        'Phase 1 Pricing Review & Security Follow-up',
        'Follow-up call with Elena after sending the $108,000 Phase 1 proposal. Elena confirmed the revised pricing fits Marcus’s Q1 cap and security approved our SOC2 Type II report. However, Elena raised a new concern about data residency in EU-Central (Frankfurt) for their German subsidiary. Decision: Acme will proceed to legal redlines if we confirm EU-Central hosting availability and provide an updated DPA addendum by Friday.',
        'EU-Central (Frankfurt) data residency for German subsidiary',
        'Concerned about EU-Central hosting readiness before signing MSA',
        'Phase 1 proposal at $108,000/yr accepted in principle by CFO',
        'Proceed to legal redlines contingent on EU-Central hosting confirmation and DPA addendum',
        'Alex Rivera promised to deliver EU-Central hosting confirmation and updated DPA addendum',
        'Send DPA addendum and confirm Frankfurt region SLA',
        'Phase 1 pricing ($108K) accepted. New requirement: EU-Central data residency and DPA addendum needed to unlock legal redlines.'
      ).lastInsertRowid
    );

    insertFact.run(acmeInt1, acmeId, 'preference', 'Elena Vance prefers concise written email recaps over slide decks', 1);
    insertFact.run(acmeInt1, acmeId, 'requirement', 'Requires SSO/SAML and SOC2 Type II compliance with 99.95% SLA', 1);
    insertFact.run(acmeInt1, acmeId, 'objection', 'Initial $145,000/yr quote exceeded $115,000 Q1 budget cap', 1);
    insertFact.run(acmeInt1, acmeId, 'pricing', 'Phase 1 revised proposal agreed at $108,000/yr for 250 seats', 1);
    insertFact.run(acmeInt2, acmeId, 'requirement', 'EU-Central (Frankfurt) data residency required for German subsidiary', 0);
    insertFact.run(acmeInt2, acmeId, 'decision', 'Proceeding to MSA legal redlines once DPA addendum is delivered', 0);

    insertCommitment.run(acmeId, acmeInt1, 'Send SOC2 Type II bridge letter & Phase 1 quote', 'Deliver $108,000 phased quote and SOC2 documentation to Elena and Marcus.', 'Alex Rivera', dateDaysAgo(18), 'high', 'completed');
    insertCommitment.run(acmeId, acmeInt2, 'Deliver EU-Central DPA addendum', 'Provide updated Data Processing Addendum confirming Frankfurt region hosting SLA.', 'Alex Rivera', dateDaysAgo(1), 'urgent', 'overdue');
    insertCommitment.run(acmeId, acmeInt2, 'Provide technical sandbox credentials', 'Elena requested sandbox access for 3 platform engineers.', 'Alex Rivera', daysFromNow(3), 'medium', 'in_progress');

    insertDemoMemory.run(acmeId, acmeInt1, 'promise-customer-acme-technologies', 'preference', 'Elena Vance prefers concise written email recaps rather than long slide decks.');
    insertDemoMemory.run(acmeId, acmeInt1, 'promise-customer-acme-technologies', 'world_fact', 'Acme Technologies has a $115,000 Q1 budget cap enforced by CFO Marcus Chen; initial $145,000 quote was rejected.');
    insertDemoMemory.run(acmeId, acmeInt2, 'promise-customer-acme-technologies', 'experience', 'Phase 1 $108,000/yr proposal accepted in principle; EU-Central Frankfurt data residency and DPA addendum are the final gate before MSA redlines.');
    insertMemoryLog.run(acmeId, acmeInt2, 'retain', 'promise-customer-acme-technologies', 'Retained Acme Phase 1 pricing acceptance & EU-Central DPA requirement', 'Demo memory stored locally (Hindsight not connected)', 18);

    // 2. NovaTech Solutions
    const novaId = Number(
      insertCustomer.run(
        'NovaTech Solutions',
        'Healthcare AI',
        'Dr. Priya Nair',
        'priya.nair@novatechhealth.com',
        '+1 (617) 555-0194',
        'Growth (350 employees)',
        'Alex Rivera',
        'expanding',
        86,
        daysAgo(5),
        daysFromNow(4),
        'promise-customer-novatech-solutions',
        'Fast-moving healthcare analytics partner. Strictly requires HIPAA BAA and zero data retention on LLM inference.'
      ).lastInsertRowid
    );
    insertContact.run(novaId, 'Dr. Priya Nair', 'Chief Medical Information Officer', 'priya.nair@novatechhealth.com', '+1 (617) 555-0194', 1);

    const novaInt1 = Number(
      insertInteraction.run(
        novaId,
        'email',
        daysAgo(16),
        'Dr. Priya Nair, Alex Rivera',
        'HIPAA Compliance & Async Workflow Preferences',
        'Dr. Nair emailed that her clinical leadership team prefers asynchronous Loom/email updates instead of frequent status calls. She emphasized that NovaTech cannot use any AI vendor without a signed HIPAA BAA and zero-retention inference guarantees. Budget approved up to $72,000/yr for initial clinical pilot.',
        'Signed HIPAA BAA, zero data retention on LLM inference',
        'Cannot proceed without formal HIPAA BAA sign-off',
        'Approved pilot budget up to $72,000/yr',
        'Confirmed clinical pilot scope for 2 hospital networks',
        'Alex Rivera promised to share standard HIPAA BAA template',
        'Arrange live clinical workflow demo with Dr. Nair and IT security',
        'Dr. Nair confirmed $72K pilot budget, HIPAA BAA mandate, and preference for async updates.'
      ).lastInsertRowid
    );

    const novaInt2 = Number(
      insertInteraction.run(
        novaId,
        'call',
        daysAgo(5),
        'Dr. Priya Nair, Samira Patel (Security), Alex Rivera',
        'Clinical Demo Scheduling & Pilot Expansion',
        'Quick 20-minute call. Samira reviewed our BAA template and had no major redlines. Dr. Nair asked us to arrange a tailored product demonstration showing patient-intake commitment tracking and audit logs next Thursday. She also mentioned wanting to expand from 2 to 4 hospital networks if the 60-day pilot hits 90% adoption.',
        'Audit logging for all AI extractions, 60-day pilot KPI tracking',
        'None raised during call; BAA template approved by security',
        'Potential expansion from $72,000 pilot to $140,000 annual contract',
        'Security approved BAA draft; agreed to 60-day pilot with 90% adoption target',
        'Alex Rivera promised to arrange tailored product demonstration for next Thursday',
        'Send calendar invite and custom healthcare dataset demo preview',
        'BAA draft cleared security. Demo requested for next Thursday with potential 2x expansion.'
      ).lastInsertRowid
    );

    insertFact.run(novaInt1, novaId, 'preference', 'Dr. Priya Nair prefers asynchronous email/Loom updates over frequent calls', 0);
    insertFact.run(novaInt1, novaId, 'requirement', 'Mandatory signed HIPAA BAA and zero LLM data retention', 1);
    insertFact.run(novaInt2, novaId, 'pricing', '$72,000/yr pilot approved; potential $140,000/yr expansion across 4 hospital networks', 0);

    insertCommitment.run(novaId, novaInt1, 'Send HIPAA BAA template', 'Email signed BAA template and zero-retention architecture brief to Dr. Nair.', 'Alex Rivera', dateDaysAgo(12), 'high', 'completed');
    insertCommitment.run(novaId, novaInt2, 'Arrange tailored clinical product demonstration', 'Run live demo covering audit logs and clinical intake workflows.', 'Alex Rivera', daysFromNow(4), 'high', 'pending');
    insertCommitment.run(novaId, novaInt2, 'Share sample anonymized dataset schema', 'Dr. Nair agreed to provide sample clinical workflow schema before demo.', 'Dr. Priya Nair', daysFromNow(2), 'medium', 'pending');

    insertDemoMemory.run(novaId, novaInt1, 'promise-customer-novatech-solutions', 'preference', 'Dr. Priya Nair prefers async email or video updates over recurring phone meetings.');
    insertDemoMemory.run(novaId, novaInt2, 'promise-customer-novatech-solutions', 'experience', 'HIPAA BAA cleared security review; 60-day pilot ($72K) can expand to 4 hospitals ($140K) if 90% adoption is met.');
    insertMemoryLog.run(novaId, novaInt2, 'retain', 'promise-customer-novatech-solutions', 'Retained NovaTech BAA clearance & 4-hospital expansion criteria', 'Demo memory stored locally (Hindsight not connected)', 15);

    // 3. BlueWave Systems
    const blueId = Number(
      insertCustomer.run(
        'BlueWave Systems',
        'Logistics & Supply Chain',
        'Jordan Mercer',
        'j.mercer@bluewavesys.com',
        '+1 (312) 555-0148',
        'Enterprise (2,500 employees)',
        'Alex Rivera',
        'active',
        82,
        daysAgo(7),
        daysFromNow(5),
        'promise-customer-bluewave-systems',
        'Existing customer renewing annual contract and evaluating 3 additional regional distribution hubs.'
      ).lastInsertRowid
    );
    insertContact.run(blueId, 'Jordan Mercer', 'Director of Global Operations', 'j.mercer@bluewavesys.com', '+1 (312) 555-0148', 1);

    const blueInt1 = Number(
      insertInteraction.run(
        blueId,
        'meeting',
        daysAgo(7),
        'Jordan Mercer, Alex Rivera',
        'Annual Renewal & Multi-Hub Volume Discount',
        'Reviewed Q4 usage metrics with Jordan. Adoption is at 94% across their Chicago hub. Jordan wants to add Dallas, Rotterdam, and Singapore hubs in Q1, requesting a 15% volume discount on multi-year commitment. Jordan also requested a dedicated Slack Connect channel for their ops leads.',
        'Multi-hub rollout (Dallas, Rotterdam, Singapore), Dedicated Slack Connect channel',
        'Needs 15% volume discount to justify 3-year lock-in to procurement',
        'Requesting 15% volume discount on 3-year multi-hub renewal (~$195,000/yr)',
        'Agreed to prepare 3-year tiered renewal quote with 12-15% discount options',
        'Alex Rivera promised to send 3-year renewal quotation with volume tiers',
        'Get finance approval on 15% multi-year discount and send quote',
        'High adoption (94%). BlueWave wants to expand to 3 new hubs with a 15% 3-year volume discount.'
      ).lastInsertRowid
    );

    insertFact.run(blueInt1, blueId, 'requirement', 'Rollout to Dallas, Rotterdam, and Singapore hubs + Slack Connect channel', 0);
    insertFact.run(blueInt1, blueId, 'pricing', 'Negotiating 15% volume discount on 3-year ~$195,000/yr renewal', 0);

    insertCommitment.run(blueId, blueInt1, 'Send revised 3-year multi-hub quotation', 'Include 12% and 15% volume discount options for Dallas, Rotterdam, and Singapore.', 'Alex Rivera', daysFromNow(5), 'high', 'in_progress');

    insertDemoMemory.run(blueId, blueInt1, 'promise-customer-bluewave-systems', 'experience', 'BlueWave has 94% adoption in Chicago and is expanding to Dallas, Rotterdam, and Singapore with a 15% 3-year discount request.');
    insertMemoryLog.run(blueId, blueInt1, 'retain', 'promise-customer-bluewave-systems', 'Retained BlueWave 3-hub expansion & volume discount negotiation', 'Demo memory stored locally (Hindsight not connected)', 14);

    // 4. Vertex Innovations (At-Risk!)
    const vertexId = Number(
      insertCustomer.run(
        'Vertex Innovations',
        'Industrial Manufacturing',
        'karl.hofmann@vertexinnovations.com'.split('@')[0] ? 'Karl Hofmann' : 'Karl Hofmann',
        'karl.hofmann@vertexinnovations.com',
        '+1 (248) 555-0177',
        'Mid-Market (600 employees)',
        'Alex Rivera',
        'at_risk',
        42,
        daysAgo(21),
        dateDaysAgo(3),
        'promise-customer-vertex-innovations',
        'At-risk account. Repeated concerns about 8-week ERP integration timeline and lack of recent follow-up.'
      ).lastInsertRowid
    );
    insertContact.run(vertexId, 'Karl Hofmann', 'VP of Supply Operations', 'karl.hofmann@vertexinnovations.com', '+1 (248) 555-0177', 1);

    const vertexInt1 = Number(
      insertInteraction.run(
        vertexId,
        'call',
        daysAgo(35),
        'Karl Hofmann, Alex Rivera',
        'ERP Integration Timeline Concerns',
        'Karl expressed frustration that our standard 8-week SAP ERP integration timeline is too slow for their plant go-live. He asked if we have a fast-track 3-week connector.',
        'Fast-track SAP ERP integration under 4 weeks',
        '8-week implementation timeline is too long for plant go-live',
        'Budget $65,000/yr already earmarked if timeline works',
        'Agreed to check with solutions engineering on fast-track SAP connector',
        'Alex Rivera promised to deliver a 3-week fast-track integration plan',
        'Follow up with solutions engineering timeline',
        'Karl objected to 8-week SAP ERP timeline; needs <4 week fast-track plan.'
      ).lastInsertRowid
    );

    const vertexInt2 = Number(
      insertInteraction.run(
        vertexId,
        'follow_up',
        daysAgo(21),
        'Karl Hofmann, Alex Rivera',
        'Second Follow-up on Implementation Timeline',
        'Karl followed up again asking for the revised SAP implementation timeline and reference customer in manufacturing. He warned they are evaluating a competitor if we cannot commit to a 4-week milestone.',
        'Manufacturing reference customer + 4-week SAP milestone guarantee',
        'Repeated objection: still waiting on fast-track SAP timeline; competitor evaluation underway',
        'No pricing objection; timeline is the blocker',
        'Must provide concrete 4-week implementation plan or risk losing deal',
        'Alex Rivera promised to send manufacturing case study and 4-week SAP rollout plan',
        'Urgent executive outreach with solutions architect',
        'Repeated objection on SAP timeline. Competitor risk flagged. Requires immediate follow-up.'
      ).lastInsertRowid
    );

    insertFact.run(vertexInt1, vertexId, 'objection', '8-week SAP ERP implementation timeline is too slow for plant schedule', 0);
    insertFact.run(vertexInt2, vertexId, 'objection', 'Repeated objection: still awaiting 4-week SAP fast-track guarantee; evaluating competitor', 0);
    insertFact.run(vertexInt2, vertexId, 'requirement', 'Requires manufacturing reference customer and 4-week SAP connector plan', 0);

    insertCommitment.run(vertexId, vertexInt2, 'Deliver 4-week SAP fast-track integration plan', 'Provide engineering-verified 4-week SAP rollout plan and manufacturing case study.', 'Alex Rivera', dateDaysAgo(7), 'urgent', 'overdue');
    insertCommitment.run(vertexId, vertexInt2, 'Schedule solutions architect recovery call', 'Executive check-in with Karl Hofmann to address competitor evaluation.', 'Alex Rivera', dateDaysAgo(2), 'high', 'overdue');

    insertDemoMemory.run(vertexId, vertexInt1, 'promise-customer-vertex-innovations', 'objection', 'Karl Hofmann objected to the 8-week SAP ERP integration timeline.');
    insertDemoMemory.run(vertexId, vertexInt2, 'promise-customer-vertex-innovations', 'experience', 'Vertex Innovations raised repeated objections on SAP timeline and warned they are evaluating a competitor.');
    insertMemoryLog.run(vertexId, vertexInt2, 'retain', 'promise-customer-vertex-innovations', 'Retained Vertex repeated SAP timeline objection & competitor risk', 'Demo memory stored locally (Hindsight not connected)', 19);

    // 5. CloudSphere Technologies
    const cloudId = Number(
      insertCustomer.run(
        'CloudSphere Technologies',
        'Cloud Infrastructure',
        'Hannah Brooks',
        'hannah.brooks@cloudsphere.dev',
        '+1 (206) 555-0133',
        'Mid-Market (480 employees)',
        'Alex Rivera',
        'prospect',
        68,
        daysAgo(10),
        daysFromNow(7),
        'promise-customer-cloudsphere-technologies',
        'Evaluating PROMISE for enterprise account management. Decision pending new VP of Sales onboarding.'
      ).lastInsertRowid
    );
    insertContact.run(cloudId, 'Hannah Brooks', 'Head of Revenue Operations', 'hannah.brooks@cloudsphere.dev', '+1 (206) 555-0133', 1);

    const cloudInt1 = Number(
      insertInteraction.run(
        cloudId,
        'meeting',
        daysAgo(10),
        'Hannah Brooks, Alex Rivera',
        'Discovery & CRM Sync Requirements',
        'Hannah walked through their current Salesforce + Slack fragmentation. Reps lose context between renewal calls. She wants bi-directional Salesforce webhook sync and role-based permissions. Budget is $54,000/yr, but final sign-off waits until their new VP of Sales starts next month.',
        'Bi-directional Salesforce sync, role-based access control',
        'Purchasing frozen until new VP of Sales onboards next month',
        'Estimated $54,000/yr budget for 80 seats',
        'Wait for VP of Sales onboarding before formal procurement',
        'Alex Rivera promised to send Salesforce integration architecture diagram',
        'Prepare executive one-pager for incoming VP of Sales',
        'CloudSphere needs Salesforce sync ($54K budget). Decision paused pending new VP of Sales.'
      ).lastInsertRowid
    );

    insertFact.run(cloudInt1, cloudId, 'requirement', 'Bi-directional Salesforce sync and role-based access control', 0);
    insertFact.run(cloudInt1, cloudId, 'decision', 'Formal procurement paused until new VP of Sales onboards next month', 0);

    insertCommitment.run(cloudId, cloudInt1, 'Send Salesforce integration architecture diagram', 'Share webhook & sync topology with Hannah Brooks for technical review.', 'Alex Rivera', daysFromNow(6), 'medium', 'pending');

    insertDemoMemory.run(cloudId, cloudInt1, 'promise-customer-cloudsphere-technologies', 'world_fact', 'CloudSphere Technologies has $54K/yr budget for 80 seats; procurement paused until new VP of Sales starts.');
    insertMemoryLog.run(cloudId, cloudInt1, 'retain', 'promise-customer-cloudsphere-technologies', 'Retained CloudSphere Salesforce sync requirement & VP Sales timeline', 'Demo memory stored locally (Hindsight not connected)', 16);
  });

  runSeed();
  return { seeded: true, message: 'Demo dataset with 5 companies seeded successfully.' };
}
