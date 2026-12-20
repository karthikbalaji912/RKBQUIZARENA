# QUIZARENA — Setup & Reproducibility Guide

## 1. Prerequisites
- Node.js v20+ (`npm`)
- Python 3.10+ (`pip install -r scripts/requirements.txt`)
- Dedicated disposable Supabase project (or PostgreSQL 15+)
- Grafana k6 (`winget install k6 --source winget` on Windows) for concurrency load testing

## 2. Environment Configuration
1. Copy `.env.example` to `.env` inside `Quiz_Performance_Lab/` (and/or `QUIZARENA_FINAL/`).
2. Populate:
   - `SUPABASE_URL` & `SUPABASE_ANON_KEY` (and matching `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`)
   - `DATABASE_URL` (PostgreSQL URI with password; SSL is automatically enforced for remote hosts)
     - **Important Network Note:** If `db.<ref>.supabase.co:5432` resolves to IPv6-only on your network and TCP port 5432 fails, use your Supabase **Session Pooler** connection string from *Project Settings -> Database -> Connection String -> Session pooler* (`postgresql://postgres.<ref>:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:5432/postgres?sslmode=require`).
   - `SUPABASE_SERVICE_ROLE_KEY` & `SUPABASE_BEARER_TOKEN` (used ONLY in local terminal scripts/k6, never frontend!)
   - `TEST_USER_IDS` (comma-separated UUIDs from seeded users)

## 3. Apply Baseline Schema & Generate Mock Data
```powershell
python scripts/run_db_benchmark.py --mode apply-schema
python scripts/mock_data_generator.py --seed 42
```

## 4. Provision Multi-User Auth Tokens for k6 (Optional / Recommended)
```powershell
python scripts/create_test_users.py --count 5
```

## 5. Start the Web Application (`http://localhost:5000`)
```powershell
npm install
npm --prefix frontend install
npm run build
npm start
```

## 6. Run Baseline -> Optimization -> Verification Assessment
```powershell
# 1. Baseline EXPLAIN ANALYZE
python scripts/run_db_benchmark.py --mode baseline

# 2. Baseline k6 load test (10, 25, 50, 100, 150, 200 VUs)
k6 run -e PHASE=baseline load_testing/k6_baseline.js

# 3. Apply optimized indexes & RPC + capture optimized EXPLAIN ANALYZE
python scripts/run_db_benchmark.py --mode optimized

# 4. Optimized k6 load test (identical parameters)
k6 run -e PHASE=optimized load_testing/k6_optimized.js

# 5. Verify baseline vs optimized JSON equivalence & capture resource telemetry
python scripts/run_db_benchmark.py --mode correctness
python scripts/run_db_benchmark.py --mode telemetry
python load_testing/parse_k6_results.py

# 6. Build clean submission folder & ZIP (without secrets or node_modules)
python scripts/package_submission.py
```
