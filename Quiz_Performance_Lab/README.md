# QUIZARENA — Supabase Quiz Platform & Database Performance Lab

**Engineered by:** **Karthik Balaji R** (`AI & Data Science Engineer`)  
**Portfolio:** https://karthikbalaji.netlify.app/  
**LinkedIn:** https://www.linkedin.com/in/karthik-balaji-r-405b84378/  
**Confidentiality:** Private internship assessment for **SmaranAI.in**. Do not publish source code, schemas, datasets, or results publicly.

---

QUIZARENA is a competitive multi-mode quiz web application and PostgreSQL performance engineering laboratory built with React, TypeScript, Vite, Tailwind CSS, Framer Motion, Recharts, Express, Supabase PostgreSQL, Python, and k6.

## Quick Start (Web App)
Run inside `Quiz_Performance_Lab/`:
```powershell
npm install
npm --prefix frontend install
npm run build
npm start
```
Then open `http://localhost:5000`.

## Project Structure
- `frontend/` — React + TypeScript + Vite SPA (Landing, Auth, Dashboard, Discover, Gameplay with Easy–IMPOSSIBLE tiers, Live Leaderboard, Realtime Multiplayer, Analytics, Subjects/Chapters Explorer, Admin Dashboard, and 7-Section Database Performance Lab)
- `server.js` — Express server on port `5000` serving `frontend/dist`, safe public Supabase config, `/api/db-health`, `/api/supabase-status`, `/api/performance/lab-data`, and whitelisted CSV/JSON exports
- `database/migrations/` — Ordered PostgreSQL migrations (`001`–`005`) covering 11 core tables, live rooms, RLS, server-side grading RPCs, baseline analytics, and optimized covering-index analytics
- `database/schema.sql`, `seed.sql`, `baseline_queries.sql`, `optimized_queries.sql`, `indexes.sql`, `correctness_checks.sql` — Canonical SQL entrypoints (legacy `00_`–`07_` scripts preserved and aligned)
- `scripts/mock_data_generator.py` — Scalable reproducible `COPY`-based generator (10,000 users, 25 subjects, 250 chapters, 50 categories, 50,000 questions, 100,000 attempts including completed/incomplete/abandoned statuses, 1,000,000 answers)
- `scripts/create_test_users.py` — Multi-user Supabase test account token provisioner for k6 concurrency tests
- `scripts/run_db_benchmark.py` — Executes live `EXPLAIN (ANALYZE, BUFFERS, WAL, VERBOSE, SETTINGS)`, catalog telemetry, and correctness equivalence checks
- `scripts/package_submission.py` — Builds clean `QUIZARENA_FINAL/` & `QUIZARENA_FINAL_SUBMISSION.zip` excluding `node_modules`, `__pycache__`, `.env`, and secrets
- `load_testing/` — Staged k6 tests (`k6_baseline.js`, `k6_optimized.js`, `parse_k6_results.py`) supporting `10, 25, 50, 100, 150, 200` VUs
- `reports/` — Technical performance report & measured before/after/comparison artifacts
- `docs/` — Architecture, database design, and setup documentation

See [`docs/setup_guide.md`](docs/setup_guide.md) for complete Supabase migration, 1M-row generation, and k6 execution steps.
