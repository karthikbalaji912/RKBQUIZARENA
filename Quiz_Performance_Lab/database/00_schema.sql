-- Preserved & Fixed Entrypoint: Schema + RLS + Gameplay RPCs
-- Combines migrations/001_initial_schema.sql, 002_rls_and_security.sql, and 003_quiz_gameplay_rpcs.sql.
-- Note: Safe & non-destructive (removed unconditional DROP SCHEMA CASCADE from starter).
-- To run directly in Supabase SQL Editor, paste migrations 001 -> 002 -> 003 in order, or run via psql:
\ir migrations/001_initial_schema.sql
\ir migrations/002_rls_and_security.sql
\ir migrations/003_quiz_gameplay_rpcs.sql
