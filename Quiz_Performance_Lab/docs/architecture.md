# QUIZARENA — System Architecture

## 1. Overview
QUIZARENA combines a competitive multi-mode quiz web platform with an empirically reproducible Supabase PostgreSQL Performance & Optimization Lab.

- **Frontend (`frontend/`)**: React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, Lucide React, Recharts, `@supabase/supabase-js`.
- **Web & Telemetry Server (`server.js`)**: Express server on port `5000` serving the built SPA (`frontend/dist`), safe runtime public configuration (`/api/public-config`), Supabase health verification (`/api/supabase-status`), and measured k6 / EXPLAIN artifact readers (`/api/performance/lab-data`, `/api/performance/report`).
- **Database (`database/`)**: PostgreSQL (`quiz` schema + `public` views/RPCs) enforcing Row Level Security (`RLS`), server-side answer grading (`submit_quiz_answer`), role-based admin isolation (`quiz.is_admin()`), and dual baseline vs optimized analytical RPCs.
- **Load & Benchmark Suite (`scripts/`, `load_testing/`)**: Python 3 bulk `COPY` dataset generator (`10k users / 25 subjects / 250 chapters / 50 categories / 50k questions / 100k attempts / 1M answers`), PostgreSQL `EXPLAIN (ANALYZE, BUFFERS, WAL, VERBOSE, SETTINGS)` runner, and staged k6 scripts (`10, 25, 50, 100` VUs + optional `150/200` VUs).

## 2. Security Boundaries
- `SUPABASE_SERVICE_ROLE_KEY` and `DATABASE_URL` are strictly confined to server/CLI scripts and `.env` (never exposed to browser bundles or `/api/public-config`).
- `quiz.questions.correct_option` is readable **only** by admins via RLS (`questions_admin_only`). Students fetch sanitized questions via `public.start_quiz_attempt` and grade answers via `public.submit_quiz_answer`.
- Student profile updates are guarded by `quiz.guard_app_user_update()` trigger preventing self-promotion to `admin`.
