-- QUIZARENA — Canonical Complete Database Schema
-- Combines Migrations 001 (11 Core Tables + Live Rooms), 002 (RLS, Auth Sync & Secure Views),
-- and 003 (Gameplay, Grading, Admin & Telemetry RPCs).
-- Note: For incremental deployment, apply files in database/migrations/ in order.

\ir migrations/001_initial_schema.sql
\ir migrations/002_rls_and_security.sql
\ir migrations/003_quiz_gameplay_rpcs.sql
