# Progress log

Last updated: 1 December 2026.

## Completed

| Phase                   | Work                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0 — Research & planning | Read the official Aaple Sarkar checklist PDF and service page; recorded verified facts, assumptions and gaps in `docs/research.md`; chose stack versions (Next 16.4, Prisma 7.10 stable, next-intl 4, Zod 4, `@google/genai` 3)                                                                                                                                                                                                                                                                                                                                                                                                    |
| 1 — Foundation          | Next.js App Router + strict TS, Tailwind 4 + shadcn/ui, Prisma schema & migrations (append-only triggers, money checks), Docker Postgres, DB sessions, permissions, next-intl (hi/en/mr), app shell                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 2 — Core workflow       | State machine, checklists, deadlines, transparent priority, intake, list/search/filter/paginate, detail workspace, documents (upload/versions/preview/private storage), income ledger, returns & resubmission, audit timeline & history page, admin users & reassignment, analytics                                                                                                                                                                                                                                                                                                                                                |
| 3 — AI                  | Provider abstraction, Gemini engine (structured output + Zod), deterministic demo engine, 4 stage tasks, caching, rate limit, timeouts/retries, failure handling, officer feedback, prompt-injection defences; live Gemini run verified manually (see README §25)                                                                                                                                                                                                                                                                                                                                                                  |
| 4 — Quality             | 74 unit, 36 integration, 13 end-to-end tests passing locally; ESLint, Prettier, `tsc` clean; manual browser checks in Hindi/English/Marathi and mobile                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 5 — Delivery            | README, architecture & research docs, screenshots, CI workflow, `.env.example`, seed & local reset scripts                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 6 — UI/UX redesign      | New design system (tokens, Geist + Noto Sans Devanagari, 8/12px radii), white collapsible sidebar with grouped navigation, breadcrumbs, compact demo banner; dashboard rebuilt as a command centre (KPIs, workflow pipeline, work queue, needs-attention, activity, outcomes); case-management list with filter chips and stage progress; case workspace with section tabs, stepper, document tiles, officer-verified tags and an AI evidence review panel; split-screen login; grouped analytics; day-grouped audit history. No schema, workflow, permission, API or AI-behaviour changes; two read-only dashboard queries added. |

## Decisions

- Redesign keeps every section of the case workspace on one page with tab-styled anchor navigation (instead of hiding content behind tabs), so actions, checklist and AI review stay usable without JavaScript and in the existing end-to-end flows.
- Hindi and Marathi keep the originally mandated label for the dashboard (डैशबोर्ड / डॅशबोर्ड); the English label is "Overview".
- Login form now posts and keeps “Sign in” disabled until hydration: a native GET submit before hydration could have put credentials in the URL.

- Custom database sessions rather than Auth.js (v5 still beta).
- Prisma 7.10 (stable) rather than the 8.0 RC tagged `latest`.
- Cache Components disabled — all pages are per-user dynamic data.
- Priority levels map to exact deadline windows so UI and DB filters agree (escalation rule dropped for transparency).
- Marathi numbers use en-IN grouping (ICU's `mr-IN` groups as 240,000).
- Default Gemini model `gemini-3.1-flash-lite` (was `gemini-2.5-flash`, which hit free-tier quota and HTTP 503 during demos); configurable via `GEMINI_MODEL`. `gemini-3.8-flash` was the original default but returned HTTP 503 ("high demand") on every call during live verification, so the demo uses the model that responded reliably.
- Gemini model fallback: on 503 / 429 / 404 or a stalled call (20 s), the next model in `GEMINI_FALLBACK_MODELS` is tried within the same overall timeout; the model that answered is stored. Verified live: income review fell back from `gemini-3.1-flash-lite` to `gemini-3.5-flash-lite`.
- Gemini client pinned to the `v1beta` API: structured JSON output is refused on `v1` for some models.
- The response schema sent to Gemini carries structure, types and enums only; length/count limits made the document-analysis schema unservable ("too many states"). Limits are enforced server-side by clamping, then strict Zod validation.
- Language preference: saved in the `NEXT_LOCALE` cookie and on the user profile; browser `Accept-Language` is ignored so Hindi stays the default.

## Deployment

- Repository: <https://github.com/Iqram09/rajasva-mitra> (CI green on `main`).
- Live demo: <https://rajasva-mitra.vercel.app> — Vercel (`bom1`) + Supabase PostgreSQL and private Storage (`ap-south-1`), seeded with the 32 demo applications.
- Supabase Data API locked down by migration `20261201120000_lock_down_data_api` (RLS on all tables, `anon`/`authenticated` revoked); verified with the publishable key.

## Remaining / blocked

| Item                                        | Status                                   |
| ------------------------------------------- | ---------------------------------------- |
| Licence                                     | Awaiting the owner's choice (none added) |
| Native-speaker review of Hindi/Marathi copy | Recommended before any pilot             |
