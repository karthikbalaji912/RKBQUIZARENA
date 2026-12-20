# QUIZARENA — Supabase PostgreSQL Performance & Optimization Report

**Prepared by:** Karthik Balaji R — AI & Data Science Engineer  
**Portfolio:** https://karthikbalaji.netlify.app/ | **LinkedIn:** https://www.linkedin.com/in/karthik-balaji-r-405b84378/  
**Assessment:** SmaranAI.in Supabase DB Performance & Optimization Assessment (Confidential)

> **Execution Status:** Schema, baseline/optimized SQL, Python 1M-row generator (`--dry-run` verified), frontend production build, and staged `k6` scripts (`10, 25, 50, 100, 150, 200` VUs) are implemented. Live Supabase `EXPLAIN ANALYZE` and `k6` concurrency measurements below remain **Not Executed** until real Supabase `.env` credentials are configured and live benchmarks run. No numbers are fabricated.

---

## 1. Database Architecture & Table Relationships
- Schema `quiz` implements 11 normalized tables (`app_users`, `subjects`, `chapters`, `categories`, `questions`, `quizzes`, `quiz_questions`, `quiz_attempts`, `attempt_answers`, `user_performance`, `leaderboard_entries`) plus synchronized multiplayer tables (`live_rooms`, `live_room_participants`).
- Referential integrity is enforced via primary keys, foreign keys, check constraints (5 difficulty tiers `easy | medium | hard | expert | impossible`, option bounds `1..4`), and unique constraints (`(attempt_id, question_id)`).
- Row Level Security (`RLS`) restricts `quiz.questions.correct_option` to admins (`quiz.is_admin()`), while gameplay RPCs (`start_quiz_attempt`, `submit_quiz_answer`, `complete_quiz_attempt`) validate and score answers server-side.

## 2. Dataset Volume (Verified Locally via `scripts/mock_data_generator.py --dry-run --seed 42`)
- `app_users`: 10,000
- `subjects`: 25
- `chapters`: 250 (10 per subject)
- `categories`: 50
- `questions`: 50,000
- `quiz_attempts`: 100,000 (including completed, `in_progress`, and `abandoned` edge-case statuses)
- `attempt_answers`: up to 1,000,000 (0 score/correctness mismatches verified)

## 3. Baseline Query & Expected Bottlenecks
- Baseline implementation: `database/migrations/004_baseline_analytics.sql` & `database/baseline_queries.sql`.
- Retrieves user metadata, total/completed/incomplete attempts, accuracy, average score, subject-wise ranking (`DENSE_RANK`), chapter-wise, category-wise, difficulty-wise breakdowns, recent attempts, and recent question logs.
- **Measured Baseline EXPLAIN ANALYZE:** `Not executed` (run `python scripts/run_db_benchmark.py --mode baseline`).

## 4. Optimization Strategy & Optimized Query
- Targeted workload indexes (`database/indexes.sql`):
  - `idx_quiz_attempts_user_completed` on `(user_id, completed_at desc nulls last, id desc) include (...)`
  - `idx_attempt_answers_attempt_answered` on `(attempt_id, answered_at desc, id desc) include (...)`
  - `idx_chapters_subject_cover`, `idx_questions_chapter_category`, `idx_quiz_questions_quiz_order`, `idx_leaderboard_mode_score`
- Optimized RPC (`database/migrations/005_optimized_indexes_and_analytics.sql`): materializes `user_attempts` and enriched `user_answers` once per query invocation, eliminating repeated scans and repeated dimension joins.
- **Measured Optimized EXPLAIN ANALYZE:** `Not executed` (run `python scripts/run_db_benchmark.py --mode optimized`).

## 5. Concurrent Load-Test Results (k6: 10, 25, 50, 100, 150, 200 VUs)
- Test scripts: `load_testing/k6_baseline.js` and `load_testing/k6_optimized.js` (staged ramp-up, 60s sustained load, ramp-down).
- **Measured Before/After Load Results:** `Not executed` — see `reports/before_results.csv`, `reports/after_results.csv`, and `reports/comparison_results.csv` once executed.

## 6. Resource Utilization & Correctness Verification
- **Host CPU / Memory / Physical Disk I/O:** `Not available through the current monitoring interface.` (PostgreSQL buffer cache hits/reads, temp files, connections, and catalog sizes are collected by `public.get_database_telemetry()` into `reports/resource_metrics.json`).
- **Correctness Verification:** `Not executed against live DB yet` (run `python scripts/run_db_benchmark.py --mode correctness` to validate primary user, zero-attempt users, incomplete-attempt users, and a 50-user cohort into `reports/correctness_results.json`).
