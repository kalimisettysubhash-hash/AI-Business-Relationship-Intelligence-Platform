# PROMISE — AI-Powered Business Relationship Intelligence Agent

**Theme:** *AI Agents That Learn Using Hindsight*

PROMISE is a full-stack Business Relationship Intelligence platform that remembers customer interactions, tracks commitments across long sales cycles, learns from historical conversations using **Hindsight** persistent memory, and prepares account teams with grounded AI meeting briefings.

---

## Problem Statement

Customer relationships span meetings, phone calls, emails, and negotiations. Critical details—requirements, pricing discussions, objections, decisions, preferences, and promises—are scattered across channels. Traditional CRMs store static records but fail to connect historical events or learn over time, causing missed follow-ups, repeated questions, and lost deals.

## Solution

PROMISE combines a structured relational database (SQLite) with **Hindsight** (`@vectorize-io/hindsight-client`) persistent memory banks and configurable **Groq** LLM extraction:

1. **Record Interaction** → Saved immediately to SQLite so user input is never lost.
2. **Structured Extraction** → Extracts facts, preferences, requirements, objections, pricing, decisions, and commitments (without inventing missing deadlines).
3. **Hindsight Retention** → Retains key relationship memories into a customer-isolated Hindsight bank (`retain`).
4. **Memory Recall & Reflection** → Recalls historical context across interactions (`recall`) and synthesizes relationship evolution (`reflect`).
5. **Grounded Action** → Powers the 13-section Meeting Briefing Generator, AI Insights, Commitment Tracker, and Floating AI Assistant.

---

## Key Features

- **Overview Dashboard**: Live database-calculated metrics, relationship health chart (Recharts), pending/overdue commitments, recent interactions, AI insights, and quick actions.
- **Customer Management & Profiles**: Full CRUD with search/filter/sort, plus dedicated 10-section customer profiles (timeline, requirements, objections, pricing, decisions, commitments, Hindsight intelligence, briefing launcher).
- **Interaction Management**: Multi-channel logging (`meeting`, `call`, `email`, `negotiation`, `follow_up`, `other`) with honest AI + Hindsight processing status and retry support.
- **Commitment Tracker**: Automatic extraction + manual CRUD, status/priority filtering, overdue highlighting, and explicit `Unspecified` handling for missing due dates.
- **AI Meeting Briefing Generator**: 13-section grounded briefing using Hindsight recall, copy-to-clipboard, and saved briefing history.
- **AI Insights**: Clearly distinguishes **Data-Backed** insights (overdue promises, stale accounts, repeated objections) from **AI Suggestions** (learned preferences).
- **Hindsight Memory Center**: Live connection status, pipeline overview, customer-isolated `Recall` and `Reflect` console, and auditable memory operation logs (`success`, `failed`, `demo`).
- **Floating AI Assistant**: Ask natural-language questions scoped to a customer or portfolio-wide, grounded in SQLite + Hindsight memories.

---

## Technology Stack

- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS v4, Lucide React, Recharts, React Router
- **Backend**: Node.js, Express, TypeScript, Zod
- **Database**: SQLite (`better-sqlite3`)
- **Persistent Memory**: Vectorize Hindsight (`@vectorize-io/hindsight-client`)
- **LLM Integration**: Groq SDK (`groq-sdk`) supporting `openai/gpt-oss-120b`, `qwen/qwen3-32b`, and `llama-3.3-70b-versatile`
- **Testing**: Vitest + Supertest

---

## Folder Structure

```text
├── .env.example
├── package.json
├── README.md
├── DEMO_GUIDE.md
├── server/
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts              # Server entrypoint & DB initialization
│       ├── app.ts                # Express app factory
│       ├── config.ts             # Environment configuration loader
│       ├── db/
│       │   ├── schema.ts         # SQLite schema (tables & indexes)
│       │   ├── database.ts       # Connection & WAL setup
│       │   └── seed.ts           # 5-company realistic demo dataset
│       ├── services/
│       │   ├── hindsightService.ts    # Hindsight Cloud/Local/Demo integration
│       │   ├── llmService.ts          # Groq LLM + Zod validation + Demo fallback
│       │   └── intelligenceService.ts # Overdue sync & data-backed insights
│       ├── routes/
│       │   ├── dashboard.ts
│       │   ├── customers.ts
│       │   ├── interactions.ts
│       │   ├── commitments.ts
│       │   ├── briefings.ts
│       │   ├── insights.ts
│       │   ├── memory.ts
│       │   ├── assistant.ts
│       │   └── settings.ts
│       └── tests/
│           └── api.test.ts       # Automated API & logic tests
└── client/
    ├── package.json
    ├── tsconfig.json
    ├── vite.config.ts
    ├── index.html
    └── src/
        ├── main.tsx
        ├── App.tsx
        ├── index.css
        ├── api/client.ts
        ├── types/index.ts
        ├── components/
        │   ├── Layout.tsx
        │   ├── FloatingAssistant.tsx
        │   └── ui/
        └── pages/
            ├── OverviewPage.tsx
            ├── CustomersPage.tsx
            ├── CustomerDetailPage.tsx
            ├── InteractionsPage.tsx
            ├── CommitmentsPage.tsx
            ├── BriefingsPage.tsx
            ├── InsightsPage.tsx
            ├── MemoryCenterPage.tsx
            └── SettingsPage.tsx
```

---

## Installation & Setup

### 1. Install Dependencies

```bash
npm run install:all
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` in the project root:

```bash
cp .env.example .env
```

Edit `.env` to configure optional live credentials:

- **Groq LLM**:
  ```env
  GROQ_API_KEY=your_groq_api_key_here
  GROQ_MODEL=openai/gpt-oss-120b
  ```
- **Hindsight Cloud**:
  ```env
  HINDSIGHT_MODE=cloud
  HINDSIGHT_API_URL=https://api.hindsight.vectorize.io
  HINDSIGHT_API_KEY=your_hindsight_api_key_here
  ```
- **Local / Open-Source Hindsight** (e.g., Docker running on port 8888):
  ```env
  HINDSIGHT_MODE=local
  HINDSIGHT_API_URL=http://localhost:8888
  ```

> **Note:** If `GROQ_API_KEY` or `HINDSIGHT_API_KEY` are left blank, PROMISE runs in **clearly labelled Demo Mode** using deterministic extraction and a local SQLite demo memory table (`demo_memories`). It never misrepresents demo memory as live Hindsight persistence.

### 3. Database Initialization

SQLite (`server/data/promise.db`) is automatically created, migrated (`SCHEMA_SQL`), and seeded with 5 realistic fictional companies on first startup. You can reset the demo dataset anytime from **Settings → Reset Demo Data**.

### Render Free storage limitation

The Render Free web service uses an ephemeral filesystem. SupportMind AI creates and initializes its SQLite database at startup when the file is absent, then seeds the five sample customers only when the customer table is empty. Startup does not reset an existing database. However, SQLite data on Render Free can be lost when the service restarts, spins down, or redeploys; this service has no persistent disk. Do not treat customer records, interactions, or SQLite-to-Hindsight bank mappings as durable on this plan. Hindsight Cloud memories are stored remotely and are not erased when SQLite is lost, but a missing customer record or bank mapping can prevent the application from finding those memories. The Render configuration enables an explicit startup warning for this limitation.

### 4. Start the Application

**Development mode (hot-reloading API + Vite frontend):**
```bash
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:3001`

**Production mode:**
```bash
npm run build
npm start
```
Serves both API and built static frontend at `http://localhost:3001`.

### 5. Run Tests & Typechecks

```bash
npm run typecheck
npm test
npm run build
```

---

## How Hindsight Is Used

- **Bank Isolation**: Each customer has a dedicated `hindsight_bank_id` (e.g., `promise-customer-acme-technologies`) so memories never leak between unrelated customers.
- **Retain**: `POST /api/interactions` calls `client.retain(bankId, content, { context, metadata })` and records the real outcome (`retained`, `failed`, or `demo`) in `memory_logs`.
- **Recall**: Opening a customer profile, generating a meeting briefing, querying the Memory Center, or asking the Floating AI Assistant invokes `client.recall(bankId, query)`.
- **Reflect**: Customer Intelligence and the Memory Center's Reflect button invoke `client.reflect(bankId, query)` to synthesize patterns across historical interactions.

---

## Known Limitations

- **Shared workspace data**: Authentication distinguishes administrator and member roles, and technical settings and memory tools require an administrator. Both roles currently use the same SQLite customer workspace; there is no per-user ownership or tenant isolation. Do not provide accounts to separate businesses or users who must not see one another's records.
- **Session and rate-limit storage**: Browser sessions and request counters are held in the server process. Sessions expire after eight hours. Deployments with multiple server instances need shared session and rate-limit storage before scaling horizontally.
- **Google sign-in**: Google OAuth is not implemented. The sign-in page keeps the option disabled; client credentials alone are not sufficient without a provider callback and verified account mapping.
- **Password recovery**: The token-based recovery flow is optional and sends through Resend. Configure `PROMISE_ADMIN_EMAIL` and/or `PROMISE_MEMBER_EMAIL`, `RESEND_API_KEY`, `SUPPORTMIND_FROM_EMAIL` (a verified Resend sender), and an HTTPS `SUPPORTMIND_PUBLIC_URL`. Tokens are single-use, expire in 30 minutes, and are stored hashed. Until configured, users must contact their workspace administrator.
- **Demo reset**: Administrator reset is refused while any non-demo customer record exists.
- **Demo Mode Fallback**: Without `GROQ_API_KEY` and `HINDSIGHT_API_KEY`, extraction and memory recall use local deterministic rules and SQLite `demo_memories` rather than live LLM reasoning or Hindsight's TEMPR engine.

The public marketing site is served at `/`; sign-in and password recovery are at `/sign-in`, `/forgot-password`, and `/reset-password`. The authenticated workspace is served under `/app`. Technical settings and Memory Center APIs are administrator-only. Customer records remain shared by all authenticated workspace accounts as described above.
