#!/usr/bin/env python3
"""
QUIZARENA — Reproducible Database Migration, EXPLAIN ANALYZE, Resource Telemetry, & Correctness Runner

Saves measured artifacts into:
- load_testing/results/db_benchmark.json
- reports/baseline_explain.txt
- reports/optimized_explain.txt
- reports/correctness_results.json
- reports/resource_metrics.json
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from pathlib import Path
from typing import Any, Dict

try:
    from dotenv import load_dotenv
except ImportError:
    load_dotenv = None

sys.path.insert(0, str(Path(__file__).resolve().parent))
from db_compat import connect_pg, exec_script  # noqa: E402


ROOT = Path(__file__).resolve().parent.parent
DB_DIR = ROOT / "database"
RESULTS_DIR = ROOT / "load_testing" / "results"
REPORTS_DIR = ROOT / "reports"


def extract_explain_sql(sql_file: Path) -> str:
    text = sql_file.read_text(encoding="utf-8")
    for stmt in text.split(";"):
        clean = "\n".join(line for line in stmt.splitlines() if not line.strip().startswith("--")).strip()
        if clean.upper().startswith("EXPLAIN"):
            return clean
    raise RuntimeError(f"No EXPLAIN statement found in {sql_file}")


def run_explain(conn, sql_text: str) -> Dict[str, Any]:
    idx = sql_text.upper().find("WITH ")
    if idx == -1:
        idx = sql_text.upper().find("SELECT ")
    core_query = sql_text[idx:]

    # Increase statement_timeout cleanly for baseline unindexed full-scan EXPLAIN if needed
    conn.run("SET statement_timeout = '120s';")
    text_rows = conn.run(f"EXPLAIN (ANALYZE, BUFFERS, WAL, VERBOSE, SETTINGS, FORMAT TEXT) {core_query}")
    text_lines = [r[0] for r in text_rows]

    json_rows = conn.run(f"EXPLAIN (ANALYZE, BUFFERS, WAL, VERBOSE, SETTINGS, FORMAT JSON) {core_query}")
    raw_json = json_rows[0][0]
    json_plan = (raw_json if isinstance(raw_json, list) else json.loads(raw_json))[0]
    root_plan = json_plan.get("Plan", {})

    plan_text = "\n".join(text_lines)
    m_exec = re.search(r"Execution Time:\s*([0-9.]+)\s*ms", plan_text)
    m_plan = re.search(r"Planning Time:\s*([0-9.]+)\s*ms", plan_text)
    m_top_buf = re.search(r"actual time=[^\n]+\n[^\n]*\n\s*Buffers:\s*([^\n]+)", plan_text)
    buf_str = m_top_buf.group(1) if m_top_buf else ""

    def _buf(name: str, fallback: Any) -> Any:
        mb = re.search(rf"{name}=([0-9]+)", buf_str)
        return int(mb.group(1)) if mb else fallback

    return {
        "execution_time_ms": float(m_exec.group(1)) if m_exec else json_plan.get("Execution Time"),
        "planning_time_ms": float(m_plan.group(1)) if m_plan else json_plan.get("Planning Time"),
        "warm_execution_time_ms": json_plan.get("Execution Time"),
        "shared_hit_blocks": _buf("shared hit", root_plan.get("Shared Hit Blocks")),
        "shared_read_blocks": _buf("read", root_plan.get("Shared Read Blocks")) if "shared read=" not in buf_str else _buf("shared read", root_plan.get("Shared Read Blocks")),
        "temp_read_blocks": root_plan.get("Temp Read Blocks"),
        "temp_written_blocks": root_plan.get("Temp Written Blocks"),
        "wal_records": root_plan.get("WAL Records"),
        "wal_bytes": root_plan.get("WAL Bytes"),
        "text_plan": plan_text,
        "json_plan": json_plan,
    }


def main() -> None:
    if load_dotenv is not None:
        load_dotenv(ROOT / ".env")

    parser = argparse.ArgumentParser()
    parser.add_argument("--db-url", default=os.getenv("DATABASE_URL"))
    parser.add_argument(
        "--mode",
        choices=["apply-schema", "baseline", "optimized", "correctness", "telemetry", "verify"],
        required=True,
    )
    args = parser.parse_args()

    if not args.db_url:
        raise RuntimeError("DATABASE_URL is not configured in environment or .env")

    RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    out_file = RESULTS_DIR / "db_benchmark.json"
    existing: Dict[str, Any] = json.loads(out_file.read_text(encoding="utf-8")) if out_file.exists() else {}

    conn = connect_pg(args.db_url, timeout=120)
    try:
        if args.mode == "apply-schema":
            for mig in sorted((DB_DIR / "migrations").glob("*.sql")):
                if mig.name.startswith("005"):
                    continue
                print(f"Applying {mig.name}...")
                exec_script(conn, mig.read_text(encoding="utf-8"))
            print("Applying seed.sql (curated subjects, chapters, categories, IMPOSSIBLE questions, quizzes)...")
            exec_script(conn, (DB_DIR / "seed.sql").read_text(encoding="utf-8"))
            exec_script(conn, "NOTIFY pgrst, 'reload schema';")
            print("Migrations 001-004 and seed.sql applied & PostgREST schema reload notified.")
            return

        if args.mode == "verify":
            rows = conn.run(
                """
                select
                    (select count(*) from information_schema.tables where table_schema='quiz' and table_type='BASE TABLE') as quiz_tables,
                    (select count(*) from information_schema.views where table_schema='public' and table_name like 'v_%') as public_views,
                    (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('check_database_health','get_database_telemetry','get_user_quiz_performance','start_quiz_attempt','submit_quiz_answer','complete_quiz_attempt')) as public_rpcs,
                    (select count(*) from pg_policies where schemaname='quiz') as rls_policies,
                    (select count(*) from quiz.subjects) as subjects,
                    (select count(*) from quiz.chapters) as chapters,
                    (select count(*) from quiz.categories) as categories,
                    (select count(*) from quiz.questions) as questions,
                    (select count(*) from quiz.quizzes) as quizzes
                """
            )
            print("Verification counts:", rows[0])
            return

        if args.mode == "baseline":
            sql_text = extract_explain_sql(DB_DIR / "baseline_queries.sql")
            res = run_explain(conn, sql_text)
            existing["baseline"] = res
            (REPORTS_DIR / "baseline_explain.txt").write_text(res["text_plan"], encoding="utf-8")
            print(f"Baseline Execution Time: {res['execution_time_ms']} ms (Planning: {res['planning_time_ms']} ms)")

        elif args.mode == "optimized":
            print("Applying migration 005_optimized_indexes_and_analytics.sql...")
            conn.run("SET statement_timeout = '300s';")
            exec_script(conn, (DB_DIR / "migrations" / "005_optimized_indexes_and_analytics.sql").read_text(encoding="utf-8"))
            exec_script(conn, "NOTIFY pgrst, 'reload schema';")
            sql_text = extract_explain_sql(DB_DIR / "optimized_queries.sql")
            res = run_explain(conn, sql_text)
            existing["optimized"] = res
            (REPORTS_DIR / "optimized_explain.txt").write_text(res["text_plan"], encoding="utf-8")
            print(f"Optimized Execution Time: {res['execution_time_ms']} ms (Planning: {res['planning_time_ms']} ms)")

        elif args.mode == "correctness":
            conn.run("SET statement_timeout = '120s';")
            r1 = conn.run(
                """
                with test_users as (
                    (select id from quiz.app_users order by created_at asc, id asc limit 25)
                    union
                    (select user_id as id from quiz.quiz_attempts group by user_id order by count(*) desc limit 25)
                )
                select count(*),
                       count(*) filter (where quiz.get_user_quiz_performance_baseline(id) = quiz.get_user_quiz_performance_optimized(id)),
                       count(*) filter (where quiz.get_user_quiz_performance_baseline(id) is distinct from quiz.get_user_quiz_performance_optimized(id))
                from test_users;
                """
            )
            total, matched, mismatched = r1[0]

            zero_rows = conn.run(
                """
                select u.id::text
                from quiz.app_users u
                left join quiz.quiz_attempts a on a.user_id = u.id
                where a.id is null
                limit 1;
                """
            )
            zero_uid = zero_rows[0][0] if zero_rows else "00000000-0000-0000-0000-000000000099"
            z_res = conn.run(
                """
                select quiz.get_user_quiz_performance_baseline(:uid::uuid)
                     = quiz.get_user_quiz_performance_optimized(:uid::uuid);
                """,
                uid=zero_uid,
            )
            zero_ok = bool(z_res[0][0])

            inc_res = conn.run(
                """
                with inc_u as (
                    select distinct user_id from quiz.quiz_attempts where status <> 'completed' limit 15
                )
                select count(*),
                       count(*) filter (where quiz.get_user_quiz_performance_baseline(user_id) = quiz.get_user_quiz_performance_optimized(user_id))
                from inc_u;
                """
            )
            inc_total, inc_matched = inc_res[0]

            correctness_payload = {
                "sample_users_checked": total,
                "exact_matches": matched,
                "mismatches": mismatched,
                "zero_attempt_user_id": zero_uid,
                "zero_attempt_user_matches": zero_ok,
                "incomplete_attempt_users_checked": inc_total,
                "incomplete_attempt_users_matched": inc_matched,
                "all_passed": (mismatched == 0 and zero_ok and inc_total == inc_matched),
            }
            existing["correctness"] = correctness_payload
            (REPORTS_DIR / "correctness_results.json").write_text(json.dumps(correctness_payload, indent=2), encoding="utf-8")
            print(json.dumps(correctness_payload, indent=2))

        elif args.mode == "telemetry":
            t_res = conn.run("SELECT public.get_database_telemetry();")
            telemetry = t_res[0][0]
            if isinstance(telemetry, str):
                telemetry = json.loads(telemetry)
            existing["telemetry"] = telemetry
            (REPORTS_DIR / "resource_metrics.json").write_text(json.dumps(telemetry, indent=2), encoding="utf-8")
            print("Captured live PostgreSQL catalog & resource metrics.")
    finally:
        conn.close()

    out_file.write_text(json.dumps(existing, indent=2), encoding="utf-8")
    print(f"Updated {out_file}")


if __name__ == "__main__":
    main()
