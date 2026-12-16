# PROMISE — 60-Second Hackathon Demo Guide

This guide walks through the 9-step demonstration proving how PROMISE learns across customer interactions using Hindsight persistent memory.

---

## Pre-Demo Check
1. Start the app with `npm run dev` (or `npm run build; npm start`).
2. Open `http://localhost:5173` (dev) or `http://localhost:3001` (prod).
3. Verify the sidebar status pill shows **Hindsight Memory** and **LLM Engine** status accurately (`cloud`/`local` if configured, or `Demo Mode` if running offline).

---

## 9-Step Demo Walkthrough

1. **Open an Existing Customer Profile**
   - Go to **Customers** → click **Acme Technologies**.
   - Point out the historical **Requirements** (`SSO/SAML`, `SOC2 Type II`, `EU-Central data residency`), **Objections** (`$145,000` cap pushback), **Pricing**, and **Overdue Commitment** (`Deliver EU-Central DPA addendum`).

2. **Record an Interaction Containing Requirement, Objection & Promise**
   - Click **Record Interaction** (top right of Acme's profile).
   - Select **Meeting**, Subject: `Legal Redline & Security Sign-Off`, Notes:
     `Elena confirmed legal approved the MSA draft, but security requires annual penetration test summaries. She objected to a 30-day payment term and asked for Net-45. Alex Rivera promised to send the penetration test summary and Net-45 addendum.`
   - Fill **Requirements** (`Annual penetration test summary`), **Objections** (`Requested Net-45 instead of Net-30 payment terms`), and **Promises** (`Send penetration test summary and Net-45 addendum`).
   - Click **Submit & Retain Memory**.

3. **Show Structured Information Extraction**
   - Point out the immediate processing banner showing AI extraction status and the newly created commitment linked to the interaction (with `Due: Unspecified` since no date was given).

4. **Show Genuine Hindsight Retention Status**
   - Open **Memory Center** from the left sidebar.
   - Show the **Recent Memory Operation Logs** table displaying the `RETAIN` operation for `Acme Technologies`, its bank ID, latency, and honest status (`success` if connected to Hindsight, or `demo` if running in Demo Mode).

5. **Record a Later Interaction in the Customer Journey**
   - Return to **Interactions** → record a short follow-up email for Acme Technologies confirming `Net-45 payment terms approved by finance`.

6. **Ask PROMISE About the Earlier Conversation**
   - Click **Ask PROMISE AI** (bottom-right floating assistant).
   - Scope to **Acme Technologies** and ask:
     `What did Acme Technologies request and object to across our meetings?`

7. **Show Hindsight Recalling Older Information**
   - Show the assistant response referencing both the earlier `SOC2 Type II` / `$115K cap` / `EU-Central` history AND the newly retained `Net-45` / `penetration test` details, with source badges.

8. **Generate a Grounded Meeting Briefing**
   - Go to **Meeting Briefings**, select **Acme Technologies**, enter objective `Finalize MSA signature`, and click **Generate Briefing**.
   - Show all 13 grounded sections combining historical interactions, open/overdue commitments, preferences, and risks.

9. **Show Updated Commitment & Next-Best Action**
   - Go to **Commitments** (or **AI Insights**), mark the overdue `Deliver EU-Central DPA addendum` commitment as **Completed**, and show how the **Overview** metrics and **AI Insights** update immediately.
