# Architecture

Rajasva Mitra is a **modular monolith**: one Next.js application containing the UI,
server actions, domain logic and data access, backed by PostgreSQL. There are no
microservices, queues or extra runtimes — every moving part can be explained and
deployed as a single Vercel project plus a Supabase database and storage bucket.

```mermaid
flowchart LR
  subgraph Browser
    UI[React UI<br/>Hindi · English · Marathi]
  end
  subgraph Next.js on Vercel
    P[proxy.ts<br/>locale + session redirect]
    RSC[Server components<br/>pages]
    SA[Server actions<br/>features/*/actions.ts]
    RH[Route handlers<br/>/api/documents · certificate]
    subgraph Domain
      WF[Workflow state machine<br/>lib/workflow]
      PERM[Permissions<br/>lib/auth/permissions]
      INC[Income assessment<br/>lib/income]
      SVC[Services<br/>services/*]
      AI[AI engines<br/>lib/ai: gemini · demo]
    end
  end
  DB[(PostgreSQL<br/>Supabase)]
  ST[(Private storage<br/>Supabase bucket)]
  GEM[[Google Gemini API]]

  UI --> P --> RSC
  UI --> SA
  UI --> RH
  RSC --> SVC
  SA --> SVC
  RH --> SVC
  SVC --> WF & PERM & INC
  SVC --> AI
  SVC --> DB
  SVC --> ST
  AI -. live mode only .-> GEM
```

## Layers

| Layer                          | Location                                           | Responsibility                                                                           |
| ------------------------------ | -------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Presentation                   | `src/app/[locale]/…`, `src/components/…`           | Pages (server components) and interactive client components. No business rules.          |
| Server entry points            | `src/features/*/actions.ts`, `src/app/api/*`       | Authenticate, validate input with Zod, call a service, map errors to translatable codes. |
| Authentication & authorisation | `src/lib/auth/*`                                   | Sessions, password hashing, role permissions, record-level visibility.                   |
| Application services           | `src/services/*`                                   | Use cases: transitions, checks, uploads, AI tasks, analytics. Own the transactions.      |
| Workflow engine                | `src/lib/workflow/*`                               | Pure state machine, checklists, deadlines, prioritisation.                               |
| Data access                    | `src/lib/db.ts`, `prisma/schema.prisma`            | Prisma 7 client with the `pg` driver adapter.                                            |
| AI provider abstraction        | `src/lib/ai/*`                                     | `AIEngine` interface; `GeminiEngine` (live) and `DemoEngine` (deterministic).            |
| Document management            | `src/lib/storage/*`, `src/lib/validation/files.ts` | Private storage drivers, upload validation.                                              |
| Audit logging                  | `src/services/audit.ts` + DB triggers              | Append-only `WorkflowEvent` written in the same transaction as every change.             |
| Internationalisation           | `src/i18n/*`, `src/messages/*.json`                | next-intl routing and message catalogues.                                                |

Pure modules (`lib/workflow`, `lib/income`, `lib/auth/permissions`, `lib/ai/schemas`)
have no I/O, so they are shared by the server (enforcement) and the UI (showing
allowed actions) and are unit-tested in isolation.

## Workflow state machine

```mermaid
stateDiagram-v2
  [*] --> RECEIVED: clerk registers
  RECEIVED --> DOCUMENT_VERIFICATION: START_VERIFICATION (clerk)
  DOCUMENT_VERIFICATION --> SECONDARY_REVIEW: FORWARD (clerk, checklist complete)
  DOCUMENT_VERIFICATION --> RETURNED: RETURN (clerk, reason)
  SECONDARY_REVIEW --> FINAL_REVIEW: FORWARD (Awwal Karkun, checklist complete)
  SECONDARY_REVIEW --> RETURNED: RETURN (Awwal Karkun, reason)
  FINAL_REVIEW --> APPROVED: APPROVE (Nayab Tahsildar, checklist + explicit confirmation)
  FINAL_REVIEW --> REJECTED: REJECT (Nayab Tahsildar, reason)
  FINAL_REVIEW --> RETURNED: RETURN (Nayab Tahsildar, reason)
  RETURNED --> DOCUMENT_VERIFICATION: RESUBMIT (clerk records corrections)
  APPROVED --> [*]
  REJECTED --> [*]
```

All transitions live in one table (`TRANSITIONS` in `src/lib/workflow/machine.ts`).
`validateTransition()` checks, in order: transition exists → role allowed → actor is
the assigned officer → reason present → checklist complete → explicit confirmation.
Administrators appear in no transition.

### How a transition executes (`performTransition`)

1. `SELECT … FOR UPDATE` locks the application row (serialises concurrent writers).
2. The submitted `expectedVersion` must equal the row's `version` → otherwise `CONFLICT` (stale screen).
3. Rules are validated with the current checklist state read inside the transaction.
4. The next assignee is chosen deterministically (least-loaded active officer of the next role; returns go back to the verifying clerk).
5. `UPDATE … WHERE id = ? AND version = ?` increments the version (optimistic concurrency).
6. Approve/reject writes a `Decision` row (unique per application — a second decision is impossible).
7. A `WorkflowEvent` is appended. All of the above commit or roll back together.

## Data model

```mermaid
erDiagram
  User ||--o{ Session : has
  User ||--o{ Application : "assigned"
  Application ||--o{ Document : has
  Application ||--o{ VerificationCheck : has
  Application ||--o{ IncomeEntry : has
  Application ||--o{ WorkflowEvent : "audit trail"
  Application ||--o{ AIAnalysis : has
  Application ||--o| Decision : "final decision"
  Document ||--o| Document : "replaces (versions)"
  Document ||--o{ IncomeEntry : evidences
```

Key decisions:

- **Money** is stored as integer **paise** (`Int`), with DB `CHECK` constraints and a ₹1 crore cap — no floating point.
- **`WorkflowEvent` and `Decision` are append-only**: a PL/pgSQL trigger rejects `UPDATE`/`DELETE` (`prisma/migrations/*`).
- **`IncomeEntry`** is the officer-confirmed income ledger. AI may _suggest_ entries (`origin = AI_SUGGESTED`), but only an officer can add them; removal is soft and audited.
- **`AuthAttempt`** backs database rate limiting, which works across serverless instances (no Redis needed).
- **Sessions** store only an HMAC of the cookie token.
- `Application.version` is the optimistic-concurrency token.

## AI design

```mermaid
sequenceDiagram
  participant O as Officer
  participant A as Server action
  participant S as services/ai.ts
  participant E as AIEngine (Gemini | Demo)
  participant DB as PostgreSQL
  O->>A: run task (e.g. INCOME_REVIEW)
  A->>S: runAITask(actor, task, locale)
  S->>DB: check stage officer, stage task, rate limit
  S->>DB: fingerprint lookup (cache)
  S->>S: deterministic income assessment (backend code)
  S->>E: minimal facts + documents (as data)
  E-->>S: JSON validated by Zod (no decision fields)
  S->>DB: store AIAnalysis + WorkflowEvent (status unchanged)
  S-->>O: result rendered as suggestions with disclaimer
```

| Stage                            | Task                | What the AI does                                                                                                                                            | What it never does                                  |
| -------------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Document verification (clerk)    | `DOCUMENT_ANALYSIS` | Extracts names, addresses, income, period, dates; flags mismatches, missing or unreadable content, with document/page/evidence and a suggested manual check | Authenticate documents, detect fraud conclusively   |
| Secondary review (Awwal Karkun)  | `INCOME_REVIEW`     | Explains the backend-computed difference, duplicates, period mismatches; proposes clarification questions                                                   | Perform the arithmetic                              |
| Final decision (Nayab Tahsildar) | `CASE_SUMMARY`      | Summarises completed checks, open issues, key evidence, questions                                                                                           | Recommend approval/rejection, determine eligibility |
| Any stage                        | `DRAFT_REMARKS`     | Drafts editable remarks for return/reject/approve/forward                                                                                                   | Submit anything                                     |

Reliability: hard timeout (`AI_TIMEOUT_MS`), one bounded retry for 429/5xx/malformed
output, per-officer DB rate limit, 15 MB inline payload cap (5 MB per file), cache by
input fingerprint (task + model + locale + document hashes + relevant fields),
classified error codes, and the workflow never depends on AI.

Prompt-injection defence: documents are passed as inline data after an explicit
"untrusted data" marker; the system instruction forbids following instructions in
documents and asks for them to be reported; outputs must match a strict schema;
document references are mapped server-side and unknown references are dropped;
results are rendered as plain text (React escaping, no HTML).

## Rendering choices

- Cache Components (Next 16) are **disabled**: every page shows per-officer, per-request data behind authentication, so there is nothing safely shareable to cache.
- Pages are server components; client JavaScript is limited to interactive panels.
- Lists use server-side filtering, sorting and pagination via URL search params (plain GET forms that also work without JavaScript).

## Security summary

See README → _Security and privacy_ for the full list. In short: server-side
authorisation on every action/page/route, record-level scoping in every query,
Zod validation, magic-byte upload validation, private storage with 60-second signed
URLs, HMAC'd session tokens in `httpOnly` cookies, DB-backed rate limiting, Next.js
server-action origin checks (CSRF), append-only audit tables, secret-free logging.
