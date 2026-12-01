# Rajasva Mitra — राजस्व मित्र

**सरल प्रक्रिया, तेज़ निर्णय · Simplified workflows, faster decisions.**

A multilingual, AI-assisted workflow application for processing **Income Certificate
(आय प्रमाणपत्र / उत्पन्नाचा दाखला)** applications in a Maharashtra Tehsil office
(Mumbai Suburban). Hindi is the default interface language, with English and Marathi.

**Live demo:** <https://rajasva-mitra.vercel.app> — sign in with any demo account
listed on the login page (see [Demo login credentials](#21-demo-login-credentials)).

> **Prototype disclaimer.** This is an independent demonstration prototype inspired by
> Maharashtra's published service workflow. It is **not** an official government
> application, is not endorsed by any government body, is not connected to any
> government system, and cannot issue valid certificates. All citizen data and
> documents are fictional. Sample certificates are watermarked
> "DEMO — NOT A VALID GOVERNMENT DOCUMENT".

---

## Contents

1. [Project overview](#1-project-overview)
2. [Problem statement](#2-problem-statement)
3. [Target users](#3-target-users)
4. [Government workflow research](#4-government-workflow-research)
5. [Limitations of the manual process](#5-limitations-of-the-manual-process)
6. [Proposed solution](#6-proposed-solution)
7. [Screenshots](#7-screenshots)
8. [Workflow diagram](#8-workflow-diagram)
9. [Features](#9-features)
10. [AI assistance at each stage](#10-ai-assistance-at-each-stage)
11. [Human decision-making safeguards](#11-human-decision-making-safeguards)
12. [Technology stack](#12-technology-stack)
13. [System architecture](#13-system-architecture)
14. [Database design](#14-database-design)
15. [Security and privacy](#15-security-and-privacy)
16. [Impact measurement methodology](#16-impact-measurement-methodology)
17. [Local installation](#17-local-installation)
18. [Environment variables](#18-environment-variables)
19. [Database migrations](#19-database-migrations)
20. [Seed data](#20-seed-data)
21. [Demo login credentials](#21-demo-login-credentials)
22. [Testing](#22-testing)
23. [Deployment](#23-deployment)
24. [Technical decisions and trade-offs](#24-technical-decisions-and-trade-offs)
25. [Known limitations](#25-known-limitations)
26. [Future improvements](#26-future-improvements)
27. [Official research references](#27-official-research-references)
28. [Prototype disclaimer](#28-prototype-disclaimer)

---

## 1. Project overview

Rajasva Mitra gives each officer in the Income Certificate chain — **Tehsil Clerk →
Awwal Karkun → Nayab Tahsildar** — a single workspace showing what needs attention
first, the evidence, a stage-specific checklist, an income ledger, AI suggestions
and a complete audit trail. Officers take every decision; the AI only reads,
compares, explains and drafts.

## 2. Problem statement

Income certificates are among the most requested revenue services (scholarships,
EWS admissions, medical and housing schemes). The notified service timeline is
**15 days**, yet officers work through portal queues, paper files and manual
cross-checking of salary slips, bills and declarations. Delays and inconsistent
checks lead to missed deadlines, repeated returns and appeals.

## 3. Target users

| Role                | Designation                                              | Main job in the app                                                                                                |
| ------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `CLERK`             | Tehsil Clerk (तहसील लिपिक)                               | Register applications, verify documents, record income evidence, forward or return, record corrected resubmissions |
| `REVIEWER`          | Awwal Karkun (अव्वल कारकून)                                | Review the clerk's findings and income evidence, forward or return                                                 |
| `APPROVING_OFFICER` | Nayab Tahsildar (नायब तहसीलदार) — the designated officer | Approve, reject or return                                                                                          |
| `ADMIN`             | Office administrator                                     | Manage users and assignments, oversight; **no** decision authority                                                 |

## 4. Government workflow research

The official Aaple Sarkar checklist for the Income Certificate (Revenue Department)
was downloaded and read. Verified: **₹20 fee**, **15-day** timeline, **Nayab
Tahsildar** as designated officer (appeals: Tahsildar, then Sub-Divisional Officer),
the identity/address/self-declaration document checklist, and the department
workflow in which the **Tehsil Clerk, Awwal Karkun and Nayab Tahsildar** each verify
the application and may raise a **rectification request** to the applicant before
the Nayab Tahsildar issues a digitally signed certificate.

Everything that could not be verified (calendar vs. working days, clock handling
during corrections, rejection procedure, tolerance for income differences) is listed
as an explicit assumption in **[docs/research.md](docs/research.md)**.

## 5. Limitations of the manual process

- No single prioritised view — urgent and overdue cases are found by scrolling.
- Officers re-read every document to extract the same name, address and income.
- Income from multiple documents is added up by hand; duplicates and wrong years slip through.
- Remarks for returns are written from scratch and are often vague, causing repeat returns.
- The trail of who decided what, and why, is scattered across files and portal logs.

## 6. Proposed solution

- **Transparent prioritisation** by deadline and stage only (never by personal characteristics).
- A **strict three-stage state machine** with checklists, mandatory reasons and server-side enforcement.
- **AI that removes repetitive reading and typing** at each stage, with every output validated, labelled and auditable.
- **Deterministic income assessment** in backend code (integer paise, de-duplication, period checks).
- An **append-only audit trail** for every change, enforced by the database.
- **Hindi-first** UI with English and Marathi, designed for office desktops and phones.

## 7. Screenshots

All screenshots are of this application with the seeded fictional data.

|                                                                                                                    |                                                                                               |
| ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| ![Login (Hindi)](docs/screenshots/01-login-hindi.png) Login with demo accounts (Hindi default)                     | ![Dashboard (Hindi)](docs/screenshots/02-dashboard-hindi.png) Clerk dashboard in Hindi        |
| ![Dashboard (English)](docs/screenshots/03-dashboard-english.png) Prioritised queue and statistics                 | ![Applications](docs/screenshots/04-applications.png) Searchable, filterable application list |
| ![Workspace](docs/screenshots/05-application-workspace.png) Application workspace with AI document analysis        | ![Checklist](docs/screenshots/06-verification-checklist.png) Stage checklist and documents    |
| ![Income review](docs/screenshots/07-income-review.png) Income ledger (₹2,40,000 declared vs ₹2,76,000 documented) | ![Final review](docs/screenshots/08-final-review-summary.png) Final review with case summary  |
| ![Audit timeline](docs/screenshots/09-audit-timeline.png) Append-only activity history                             | ![Analytics](docs/screenshots/10-analytics.png) Reports and analytics                         |
| ![Marathi](docs/screenshots/11-dashboard-marathi.png) Marathi interface                                            | ![Mobile](docs/screenshots/13-mobile-application-hindi.png) Mobile workspace (Hindi)          |

### Interface redesign (before / after)

The frontend was redesigned on 1 December 2026 without changing the database schema, workflow
rules, permissions, API contracts or AI behaviour. Screenshots of the previous interface,
captured from the same seeded data just before the redesign, are kept in
[`docs/screenshots/before/`](docs/screenshots/before/).

| Before                                                                    | After                                                             |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| ![Dashboard before](docs/screenshots/before/03-dashboard-english.png)     | ![Dashboard after](docs/screenshots/03-dashboard-english.png)     |
| ![Workspace before](docs/screenshots/before/05-application-workspace.png) | ![Workspace after](docs/screenshots/05-application-workspace.png) |
| ![Login before](docs/screenshots/before/01-login-hindi.png)               | ![Login after](docs/screenshots/01-login-hindi.png)               |

**Design system** (`src/app/globals.css`, `src/components/common/*`):

- **Colour:** navy `#142D4E` for primary actions, blue `#2563EB` for links, focus and active navigation, a `#F6F8FB` background with white cards and `#E4E7EC` borders. Green, amber and red are reserved for workflow state (approved, at risk, overdue) and always appear with an icon and a text label.
- **Type:** Geist for Latin text and Noto Sans Devanagari for Hindi and Marathi. Devanagari text gets taller line height and no letter-spacing, so matras and conjuncts are not clipped or broken.
- **Shape:** 8px controls, 12px cards, subtle borders, restrained shadows, 150–200 ms transitions. All motion is disabled under `prefers-reduced-motion`.
- **Shell:** a white sidebar (248px, collapsible to an icon rail, remembered per browser) with Workspace / Management / Preferences groups, breadcrumbs, a compact demo banner, and a slide-out menu below 1024px.
- **Accessibility:** a visible focus ring everywhere, 44px touch targets on touch screens, labelled controls, `aria-current` on navigation, and status shown as icon plus text, never colour alone.
- **AI versus officer:** AI output sits in tinted cards tagged "AI-generated" (or "Demo mode"), while officer-recorded checks carry an "Officer-verified" tag.

## 8. Workflow diagram

```mermaid
flowchart TD
  A([Application received<br/>आवेदन प्राप्त हुआ]) -->|Clerk starts verification| B[Document verification<br/>दस्तावेज़ सत्यापन<br/>Tehsil Clerk]
  B -->|checklist complete → forward| C[Secondary review<br/>आवेदन की समीक्षा<br/>Awwal Karkun]
  C -->|checklist complete → forward| D[Final decision<br/>अंतिम निर्णय<br/>Nayab Tahsildar]
  D -->|approve + explicit confirmation| E([Approved · स्वीकृत])
  D -->|reject + reason| F([Rejected · अस्वीकृत])
  B -->|return + reason| R[Returned for correction<br/>सुधार हेतु वापस]
  C -->|return + reason| R
  D -->|return + reason| R
  R -->|corrected resubmission recorded by clerk| B
```

## 9. Features

- **Authentication** with database sessions, role-based access and record-level visibility.
- **Dashboard** (डैशबोर्ड): total, pending, urgent, overdue, approved, rejected and returned counts; personal queue sorted by priority; "needs attention first"; upcoming deadlines; awaiting corrections; recent activity; 30-day processing stats; an explanation of the priority rules.
- **All applications / My tasks**: server-side search, filters (status, priority, officer, locality, date range), sorting and pagination; table on desktop, cards on mobile.
- **Application workspace**: header with time remaining and "why this priority", visual stepper with who/when, applicant details, document workspace (PDF/image preview, download, verification status, remarks, versioned replacement uploads), stage checklist (verified / needs clarification / missing / not applicable + notes), income ledger, AI assistant, action panel showing only permitted actions, and full activity history.
- **Approve / reject / return** with mandatory reasons and explicit approval confirmation; **correction and resubmission** with recorded field-level corrections.
- **Audit history** page across all visible applications.
- **Analytics** computed live from the database, plus clearly labelled proposed pilot targets.
- **Administration**: user list, create users, activate/deactivate, reassign within a role.
- **Watermarked demo certificate** for approved applications.
- **Localization**: Hindi (default), English, Marathi; Indian number formatting (₹2,40,000); preference saved to the profile.

## 10. AI assistance at each stage

| Stage                 | Assistance (Hindi label)                | Output                                                                                                                                                                                                                                                                                                     |
| --------------------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Document verification | **दस्तावेज़ विश्लेषण** — Document analysis   | Per document: type, readability, name, address, income, period, source, year, issuer, dates, missing/unreadable sections. Findings with type, severity, explanation, document, page, evidence and a suggested manual check. Income evidence can be added to the ledger with one click (officer-confirmed). |
| Secondary review      | **आय संबंधी समीक्षा** — Income review      | The backend's deterministic calculation (declared vs supported vs difference) plus an explanation, observations (duplicates, period, ambiguity), clarification questions and verification steps.                                                                                                           |
| Final decision        | **आवेदन का सारांश** — Application summary | Summary, completed checks, outstanding issues with severity, key evidence and questions. **No recommendation.**                                                                                                                                                                                            |
| Any action            | **टिप्पणी तैयार करें** — Draft remarks      | Editable draft for return / reject / approve / forward, inserted into the reason field for the officer to edit.                                                                                                                                                                                            |

**Modes** (`AI_MODE`):

- `live` — Google Gemini via the official `@google/genai` SDK, structured JSON output (`responseJsonSchema`) validated with Zod; model configurable (`GEMINI_MODEL`, default `gemini-2.5-flash`).
- `demo` — the default when no key is configured. A **deterministic, rule-based simulation** that reads the text layer of the (fictional) PDFs. Every result is labelled "Demo mode · rule-based simulation (not AI)" and stored with provider `demo`. It is never presented as live AI.
- `disabled` — no assistance; the workflow works fully.

## 11. Human decision-making safeguards

- The AI **cannot change workflow state**: AI services only write `AIAnalysis` rows and audit events; state changes only happen in `performTransition`, which requires an authorised human.
- Output schemas contain **no field** for approval, rejection, eligibility or authenticity; extra fields are stripped by Zod.
- Prompts forbid recommendations, eligibility or legal determinations and authenticity/fraud claims.
- Income arithmetic is **backend code**, never the model.
- AI-suggested income entries are only added when an officer clicks, are marked as AI-suggested and can be removed (soft, audited).
- Approval needs a completed checklist **and** an explicit "this decision is mine, not the AI's" confirmation.
- The disclaimer is shown on every AI panel and decision dialog: _"AI द्वारा दिए गए सुझाव केवल सहायता के लिए हैं। अंतिम निर्णय अधिकृत अधिकारी द्वारा लिया जाएगा।"_
- Every AI request, result, failure and piece of officer feedback is in the audit trail.

## 12. Technology stack

| Area               | Choice                                                                                        |
| ------------------ | --------------------------------------------------------------------------------------------- |
| Framework          | Next.js 16 (App Router, server components, server actions), React 19, TypeScript (strict)     |
| UI                 | Tailwind CSS 4, shadcn/ui (Radix), Lucide icons, Recharts, Geist + Noto Sans Devanagari       |
| Forms & validation | React Hook Form, Zod 4 (shared client/server schemas)                                         |
| i18n               | next-intl 4 (Hindi default, English, Marathi)                                                 |
| Database           | PostgreSQL 17 (local Docker) / Supabase PostgreSQL; Prisma ORM 7 with the `pg` driver adapter |
| Storage            | Local disk (development) / Supabase private bucket (production)                               |
| AI                 | Google Gemini via `@google/genai`; deterministic demo engine                                  |
| Auth               | Custom database sessions (opaque token, HMAC-SHA256 hash), bcrypt                             |
| Documents          | pdf-lib (demo documents and certificate), unpdf (demo-mode text extraction)                   |
| Testing            | Vitest, React Testing Library, Playwright                                                     |
| Quality            | ESLint, Prettier, GitHub Actions                                                              |

## 13. System architecture

A modular monolith with a clear split between presentation, server entry points,
authorisation, application services, the pure workflow engine, data access, the AI
provider abstraction, document storage, audit logging and i18n. Diagrams and details:
**[docs/architecture.md](docs/architecture.md)**.

```
src/
├── app/[locale]/        pages: login, dashboard, tasks, applications, history, analytics, settings
├── app/api/             document streaming, demo certificate
├── components/          ui (shadcn), layout, applications, workflow, documents, income, ai, analytics, admin
├── features/            server actions (auth, applications, admin)
├── services/            use cases: workflow, stage-work, applications, ai, analytics, history, users, access, audit
├── lib/
│   ├── workflow/        state machine, checklists, deadlines, priority (pure)
│   ├── auth/            sessions, passwords, permissions
│   ├── ai/              engines (gemini, demo), schemas, prompts
│   ├── storage/         local + Supabase drivers
│   ├── validation/      Zod schemas, upload validation
│   ├── pdf/             demo documents, demo certificate
│   └── income.ts        deterministic income assessment
├── i18n/                next-intl routing/request config
└── messages/            hi.json · en.json · mr.json
prisma/                  schema, migrations, seed
tests/                   unit · integration · e2e
docs/                    research, architecture, progress, screenshots
```

## 14. Database design

Models: `User`, `Session`, `AuthAttempt`, `Application`, `Document`,
`VerificationCheck`, `IncomeEntry`, `WorkflowEvent`, `AIAnalysis`, `Decision`
(see `prisma/schema.prisma`, ER diagram in `docs/architecture.md`).

- Integer **paise** for all money, with DB `CHECK` constraints.
- `Application.version` for optimistic concurrency; row locks for serialisation.
- `Decision.applicationId` is **unique** → one final decision per application.
- `WorkflowEvent` and `Decision` are **append-only** (DB trigger blocks `UPDATE`/`DELETE`).
- Indexes for queues (`status, deadlineAt`), assignments, localities, audit lookups and AI caching.
- Documents are versioned (`replacesId`, `isCurrent`); earlier versions are kept.

## 15. Security and privacy

- **Passwords**: bcrypt (cost 12); timing-equalised checks for unknown accounts.
- **Sessions**: 256-bit opaque token in an `httpOnly`, `SameSite=Lax`, `Secure` (production) cookie; only an HMAC is stored; 10-hour lifetime; deactivating a user ends their sessions.
- **Authorisation on the server** in every page, server action and route handler — hidden buttons are only a convenience. Record-level scoping is applied to every list and count query; inaccessible records return "not found" (no existence leak).
- **Rate limiting** (database-backed): 5 failed logins per account and 20 per IP per 15 minutes; AI requests per officer per minute.
- **Input validation** with Zod on every server entry point; Prisma parameterised queries (no SQL injection); React escaping (no stored XSS; no `dangerouslySetInnerHTML`).
- **Uploads**: magic-byte type detection (PDF/PNG/JPEG only), 5 MB limit, sanitised file names, random storage keys.
- **Private documents**: never public; served only after an access check — via a **60-second signed URL** (Supabase) or streamed with `nosniff` and `no-store` (local).
- **Supabase Data API locked down**: the migration `20261201120000_lock_down_data_api` enables row-level security on every table (no policies) and revokes the `anon`/`authenticated` roles' privileges. The publishable key therefore cannot read or write application data through Supabase's REST API; this was checked against the deployed database (HTTP 401 for `User`, `Session`, `Application`, `Document`). The app connects as the table owner from the server only.
- **CSRF**: Next.js server actions are POST-only with origin checks; session cookie is `SameSite=Lax`.
- **Headers**: `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`; `poweredByHeader` off.
- **Environment** validated at startup; secrets never logged; AI errors logged as codes only.
- **Data minimisation for AI**: only the fields needed for a task are sent (name, address, locality, PIN, occupation, purpose, household size, income year, declared income, documents). Mobile number, guardian name and internal IDs are never sent; documents are referred to as `D1`, `D2`….
- **Synthetic data only**: no real Aadhaar/PAN/phone/bank data; identity cards use `DEMO-ID` numbers; contact numbers are fictional and masked in the UI.
- **No destructive public endpoints**: demo reset is a local CLI script that refuses production and non-local databases.

## 16. Impact measurement methodology

The analytics page calculates, from live data: total received, pending by stage,
average and median processing time, overdue rate, approvals/rejections, returned
rate, time per stage, decisions after deadline, AI usage rate, AI failures, officer
feedback on AI results, share of income entries pre-filled from AI suggestions, and
decision traceability.

**Proposed pilot targets — not achieved results:**

| Metric                            | Proposed pilot target    | How it would be measured                                                                          |
| --------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------- |
| Document review time              | 50% reduction            | Time from `VERIFICATION_STARTED` to first `FORWARDED`/`RETURNED` per application                  |
| Overall processing time           | 30% reduction            | `submittedAt` → `completedAt` (median and p90)                                                    |
| Overdue applications              | 40% reduction            | Share of decisions after `deadlineAt`                                                             |
| Manual data entry                 | 60% reduction            | Share of income entries with `origin = AI_SUGGESTED`; keystroke/field counts in a usability study |
| Decision traceability             | 100% of decisions logged | Decisions with matching `APPROVED`/`REJECTED` events (shown live)                                 |
| Unauthorized workflow transitions | Zero                     | Enforced by the state machine; monitored via rejected server actions                              |

**Baseline comparison.** A real pilot would run in one Tehsil office for 8–12 weeks:
measure 4 weeks of baseline with the same workflow and AI disabled (`AI_MODE=disabled`),
then alternate officers/weeks with AI enabled, comparing _equivalent_ applications
(same document mix and income sources). The analytics page's "with vs. without AI"
figure is observational demo data only and is labelled as such.

**Quality guardrails** so speed does not cost accuracy: return rate and repeat-return
rate, appeal rate and appeals upheld, a blind second review of a random 5% sample of
decisions, AI finding precision from officer feedback ("incorrect" rate), and the AI
failure rate.

## 17. Local installation

Prerequisites: Node.js ≥ 20.19 (developed on Node 24), npm, Docker.

```bash
git clone <repository-url> rajasva-mitra && cd rajasva-mitra
cp .env.example .env              # then set AUTH_SECRET (see below)
npm install                       # also runs `prisma generate`
npm run db:up                     # PostgreSQL 17 on localhost:54329 (+ test databases)
npm run db:deploy                 # apply migrations
npm run db:seed                   # demo users + 32 fictional applications
npm run dev                       # http://localhost:3000 → /hi/login
```

Generate a secret with `openssl rand -base64 48` (or `node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"`).

## 18. Environment variables

| Variable                                    | Required                       | Description                                                                     |
| ------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------- |
| `DATABASE_URL`                              | yes                            | Runtime connection. On Supabase use the **transaction pooler** URL (port 6543). |
| `DIRECT_URL`                                | yes for migrations             | Session/direct connection used by the Prisma CLI (port 5432 on Supabase).       |
| `AUTH_SECRET`                               | yes                            | ≥ 32 random characters; keys the session and IP hashes.                         |
| `APP_URL`                                   | no                             | Public base URL.                                                                |
| `AI_MODE`                                   | no                             | `demo` (default), `live` or `disabled`.                                         |
| `GEMINI_API_KEY`                            | when `AI_MODE=live`            | Server-side only; never exposed to the browser.                                 |
| `GEMINI_MODEL`                              | no                             | Default `gemini-2.5-flash`.                                                     |
| `AI_TIMEOUT_MS`                             | no                             | Default 45000.                                                                  |
| `AI_RATE_LIMIT_PER_MINUTE`                  | no                             | Per officer, default 10.                                                        |
| `STORAGE_DRIVER`                            | no                             | `local` (default) or `supabase`.                                                |
| `LOCAL_STORAGE_DIR`                         | no                             | Default `.data/uploads`.                                                        |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | when `STORAGE_DRIVER=supabase` | Server-side only.                                                               |
| `SUPABASE_STORAGE_BUCKET`                   | no                             | Default `application-documents` (created **private** by the seed).              |
| `DEMO_MODE`                                 | no                             | `true` shows the demo accounts on the login page.                               |
| `TEST_DATABASE_URL`, `E2E_DATABASE_URL`     | tests only                     | Databases ending in `_test` / `_e2e`; tests refuse anything else.               |
| `SEED_ALLOW_REMOTE`                         | no                             | Must be `true` to seed a non-local database (the seed wipes data).              |

## 19. Database migrations

```bash
npm run db:migrate     # development: create/apply migrations (prisma migrate dev)
npm run db:deploy      # CI/production: apply committed migrations (prisma migrate deploy)
```

Migrations are committed in `prisma/migrations`, including the append-only audit
triggers and money `CHECK` constraints. The Prisma CLI reads `prisma.config.ts`, which
prefers `DIRECT_URL`.

## 20. Seed data

`npm run db:seed` (or `npm run db:reset` to migrate + reseed) creates 5 demo officers
and **32 fictional applications** across every state, each with generated, watermarked
PDF documents and a realistic history:

| Scenario                                             | Applicant (status)                                                                |
| ---------------------------------------------------- | --------------------------------------------------------------------------------- |
| Complete application, ready to verify                | Vijay More (document verification)                                                |
| Missing income document                              | Anjali Gupta (received)                                                           |
| Income discrepancy ₹2,40,000 vs ₹2,76,000            | Kavita Shinde (verification), Arjun Yadav (secondary review)                      |
| Unreadable scanned document                          | Santosh Kamble (verification)                                                     |
| Address mismatch                                     | Fatima Ansari (verification)                                                      |
| Instructions hidden in a document (prompt injection) | Rekha Pawar (verification)                                                        |
| AI service unavailable earlier                       | Ganesh Chavan (verification)                                                      |
| Urgent / overdue                                     | Mohammed Irfan Shaikh, Meena Iyer (urgent); Prakash Naik, Nitin Gaikwad (overdue) |
| Duplicate evidence (salary certificate + Form 16)    | Rahul Mishra (secondary review)                                                   |
| Ready for decision                                   | Pooja Salunkhe, Imran Qureshi, Baburao Sawant (final review)                      |
| Corrected and resubmitted                            | Swati Bhosale (final review), Tukaram Jagtap (approved)                           |
| Returned, awaiting correction                        | Dinesh Rane, Neha Kulkarni, Asha Mhatre                                           |
| Approved / rejected                                  | 5 approved, 2 rejected (one with evidence for the wrong year)                     |

`npm run db:reset` is local-only; there is no HTTP reset endpoint.

## 21. Demo login credentials

All accounts use the password **`Demo@12345`** (fictional demo accounts; the login
page offers one-click buttons that fill them in).

| Role                  | E-mail                      | Name            |
| --------------------- | --------------------------- | --------------- |
| Tehsil Clerk          | `clerk@rajasva.example`     | Priya Sawant    |
| Tehsil Clerk (second) | `clerk2@rajasva.example`    | Rahul Pawar     |
| Awwal Karkun          | `karkun@rajasva.example`    | Sunita Deshmukh |
| Nayab Tahsildar       | `tahsildar@rajasva.example` | Anil Kulkarni   |
| Administrator         | `admin@rajasva.example`     | Meera Joshi     |

Suggested walkthrough: as the **clerk**, open _Vijay More_, run Document analysis,
verify the checklist and forward; as the **Awwal Karkun**, add the salary to the
income ledger, run Income review and forward; as the **Nayab Tahsildar**, run the
Application summary and approve (with confirmation); then view the history.

## 22. Testing

```bash
npm run lint && npm run typecheck
npm run test:unit          # pure logic + i18n + components (Vitest, jsdom)
npm run test:integration   # services against PostgreSQL (TEST_DATABASE_URL)
npm run test:e2e           # Playwright: builds, starts the app, reseeds E2E_DATABASE_URL
```

| Suite                  | Scope                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit (68 tests)        | state machine transitions and guards, role permissions, checklists, 15-day IST deadline, priority rules and DB-window consistency, income calculation (duplicates, periods, tolerance, the ₹36,000 example), Zod validation, upload validation, AI schema validation and response clamping, demo extraction and injection detection, translation key/placeholder parity, Indian currency formatting, accessible badges                                                                                                                                                                                                |
| Integration (36 tests) | intake and reference numbers, full approval path with audit events, checklist gating, rejection, approval confirmation, return → resubmission with corrections and deadline restart, unauthorised approvals (reviewer/clerk/admin), assignment checks, record scoping, reassignment, stale-version conflicts, simultaneous conflicting actions, append-only audit and decisions, login success/failure/rate limit/disabled, uploads (type, size, versions, roles), AI analysis, caching, provider outage, disabled AI, stage/role restrictions, income review, draft remarks, AI rate limit, income ledger, analytics |
| End-to-end (13 tests)  | the 12 required scenarios (clerk verification, AI request, forwarding, secondary review, approval, history, return, resubmission, blocked approval, Hindi/English/Marathi switching, mobile, AI unavailable) plus the unauthenticated redirect                                                                                                                                                                                                                                                                                                                                                                        |

All three suites were run locally on 1 December 2026 and passed (68 unit, 36
integration, 13 end-to-end on desktop Chrome and a Pixel 7 profile). CI runs the
same commands on every push (`.github/workflows/ci.yml`).

## 23. Deployment

Target: **Vercel** (app) + **Supabase** (PostgreSQL and a private Storage bucket).
The live demo runs at <https://rajasva-mitra.vercel.app> (Vercel functions in
`bom1` Mumbai, next to a Supabase database in `ap-south-1`). Pushes to `main` deploy
automatically through Vercel's GitHub integration.

Checked on the live deployment on 1 December 2026: the root URL redirects to the Hindi
login, and the login page renders in Hindi, English and Marathi without console
errors. Protected pages redirect to login without a valid session. Documents and
certificates return `401` without a session, including with a forged session cookie.
The security headers are present. Supabase's REST API refuses the publishable key
(`401`), and the document bucket is private. Signed-in flows were verified by the
automated end-to-end suite against a local production build.

1. **Supabase**: create a project. From _Connect_, copy the transaction-pooler
   connection string (port 6543) for `DATABASE_URL` and the session/direct string
   (port 5432) for `DIRECT_URL`. Copy the project URL and the **service role** key
   (server-side only).
2. **Migrate** from your machine: `DIRECT_URL=… npx prisma migrate deploy`.
3. **Seed the demo** (wipes that database — use a dedicated demo project):
   `SEED_ALLOW_REMOTE=true STORAGE_DRIVER=supabase SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… DATABASE_URL=… DIRECT_URL=… npm run db:seed`.
   The seed creates the `application-documents` bucket as **private** and uploads the demo PDFs.
4. **Vercel**: import the repository (framework preset: Next.js; build command
   `npm run build`, which runs `prisma generate`). Set the environment variables from
   section 18 with `STORAGE_DRIVER=supabase`, a fresh `AUTH_SECRET`, and either
   `AI_MODE=demo` or `AI_MODE=live` with `GEMINI_API_KEY`.
5. Verify: login with each demo role, open a document (it should redirect to a
   short-lived signed URL), and check `/hi/login` loads in Hindi.

Local disk storage is not suitable for Vercel (read-only, ephemeral filesystem) —
always use `STORAGE_DRIVER=supabase` there.

## 24. Technical decisions and trade-offs

- **Modular monolith over services**: the domain is one workflow; a single deployable keeps transactions simple and the system explainable.
- **Custom DB sessions instead of Auth.js**: Auth.js v5 is still in beta; sessions need only email/password and server-side revocation, which ~150 lines of audited code provide (HMAC'd tokens, revocation on deactivation).
- **Pure state machine + DB transaction**: one table of transitions shared by the UI and server; `SELECT … FOR UPDATE` + version column give both serialisation and stale-screen detection.
- **Deterministic income maths**: integer paise in code; the model only explains numbers it is given.
- **Officer-confirmed income ledger**: AI extraction pre-fills; humans confirm — measurable reduction in data entry without letting the model write facts.
- **Database rate limiting** instead of Redis: correct across serverless instances with no extra infrastructure; acceptable at office scale.
- **Demo engine**: lets reviewers without an API key experience the full flow, while being labelled so it can never be mistaken for AI.
- **Cache Components disabled**: all data is per-user; dynamic rendering is simpler and correct.
- **Server-side pagination with GET forms**: shareable URLs, minimal client JS, works without JavaScript.
- **Prisma 7 stable (7.10)** rather than the 8.0 release candidate published as `latest`.
- Trade-off: analytics run SQL aggregates on request — fine for one office; a larger deployment would add materialised views.

## 25. Known limitations

- No citizen portal, government integrations, payments, OTP or digital signatures.
- Demo mode reads only the text layer of PDFs; images are not read without live AI.
- The live Gemini engine was checked **manually** on 1 December 2026 with `gemini-2.5-flash` on the Gemini API free tier. All four tasks returned valid structured results on seeded applications, including the prompt-injection scenario (reported as a HIGH finding, not obeyed) and the unreadable scan. `gemini-3.8-flash` returned HTTP 503 ("high demand") throughout that session, so it has not been verified. Automated tests and CI use the demo engine only; they never call Gemini.
- The free tier allows only a few requests per minute per model. Under load, officers will see the "assistant could not complete this request" message and continue manually, as designed.
- Hindi/Marathi translations were written for this prototype and should be reviewed by native-speaking revenue staff.
- Tehsil/taluka jurisdiction, Talathi reports and certificate validity rules are not modelled (see `docs/research.md`).
- No email/SMS notifications; no offline mode.

## 26. Future improvements

- Integration with Aaple Sarkar/MAITRI for intake and applicant resubmission.
- Talathi field-report stage where required; jurisdiction-based assignment.
- In-app notifications and SLA escalation to the Tahsildar.
- Voice-dictated remarks in Marathi/Hindi.
- OCR for scanned images in demo mode; on-premise model option.
- Pilot instrumentation (task timing, quality sampling) as described in section 16.

## 27. Official research references

- Aaple Sarkar — Fees, Procedure and Document Checklist for Income Certificate in Maharashtra (Revenue Department): <https://aaplesarkar.mahaonline.gov.in/pdf/Fees%2C%20Procedure%2C%20Checklist_Income%20Certificate.pdf>
- Aaple Sarkar — Income Certificate service details (ServiceId 1251): <https://aaplesarkar.mahaonline.gov.in/en/Login/Certificate_Documents?ServiceId=1251>
- Aaple Sarkar portal: <https://aaplesarkar.mahaonline.gov.in/>

Details, assumptions and open questions: [docs/research.md](docs/research.md).

## 28. Prototype disclaimer

Rajasva Mitra is a demonstration prototype built for a hiring assignment. It is not
an official application of the Government of Maharashtra or any government body, is
not affiliated with or endorsed by them, and does not connect to any government
system. It does not issue legally valid certificates. All names, addresses, phone
numbers, employers, amounts and documents are fictional; any resemblance to real
persons is coincidental. Demo documents and certificates are watermarked
"DEMO — NOT A VALID GOVERNMENT DOCUMENT".
