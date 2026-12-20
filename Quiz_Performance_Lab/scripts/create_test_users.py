#!/usr/bin/env python3
"""
QUIZARENA — Multi-User Test Token Provisioner for k6 Concurrency Testing

Creates or signs in dedicated test accounts in Supabase Auth so k6 virtual users
execute authenticated analytics RPC queries across multiple distinct user identities.
Optionally seeds realistic quiz_attempts & attempt_answers for test accounts with 0 attempts
via PostgreSQL (DATABASE_URL) so k6 VUs stress real ~200-answer user workloads.
"""

from __future__ import annotations

import argparse
import json
import os
import random
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Dict, List

import requests

try:
    from dotenv import load_dotenv
except ImportError:
    load_dotenv = None

sys.path.insert(0, str(Path(__file__).resolve().parent))
from db_compat import connect_pg, copy_csv_rows  # noqa: E402


def provision_account(url: str, anon_key: str, service_key: str, email: str, password: str, idx: int) -> Dict[str, str]:
    display_name = f"LoadTestUser{idx}"
    if service_key and "YOUR_" not in service_key:
        requests.post(
            f"{url}/auth/v1/admin/users",
            headers={
                "apikey": service_key,
                "Authorization": f"Bearer {service_key}",
                "Content-Type": "application/json",
            },
            json={
                "email": email,
                "password": password,
                "email_confirm": True,
                "user_metadata": {"display_name": display_name},
            },
            timeout=15,
        )

    login_res = requests.post(
        f"{url}/auth/v1/token?grant_type=password",
        headers={"apikey": anon_key, "Content-Type": "application/json"},
        json={"email": email, "password": password},
        timeout=15,
    )

    if not login_res.ok:
        signup_res = requests.post(
            f"{url}/auth/v1/signup",
            headers={"apikey": anon_key, "Content-Type": "application/json"},
            json={
                "email": email,
                "password": password,
                "data": {"display_name": display_name},
            },
            timeout=15,
        )
        if signup_res.ok:
            s_data = signup_res.json()
            if s_data.get("access_token") and s_data.get("user", {}).get("id"):
                return {
                    "user_id": s_data["user"]["id"],
                    "email": email,
                    "access_token": s_data["access_token"],
                }
            login_res = requests.post(
                f"{url}/auth/v1/token?grant_type=password",
                headers={"apikey": anon_key, "Content-Type": "application/json"},
                json={"email": email, "password": password},
                timeout=15,
            )

    if not login_res.ok:
        raise RuntimeError(
            f"Failed signing in {email}: HTTP {login_res.status_code} - {login_res.text}. "
            "Set SUPABASE_SERVICE_ROLE_KEY in .env (recommended) or disable Email Confirmation in Supabase Auth settings."
        )

    data = login_res.json()
    return {
        "user_id": data["user"]["id"],
        "email": email,
        "access_token": data["access_token"],
    }


def seed_attempts_for_test_accounts(db_url: str, accounts: List[Dict[str, str]], attempts_per_user: int = 20) -> None:
    if not db_url:
        print("Skipping attempt seeding: DATABASE_URL not set.")
        return

    conn = connect_pg(db_url, timeout=60)
    rng = random.Random(2026)
    anchor = datetime(2026, 12, 16, 12, 0, 0, tzinfo=timezone.utc)
    try:
        conn.run("SET statement_timeout = '60s';")
        q_pool = conn.run("SELECT id, correct_option, points, time_limit_seconds FROM quiz.questions WHERE is_active = true LIMIT 5000")
        qz_ids = [r[0] for r in conn.run("SELECT id FROM quiz.quizzes LIMIT 50")]
        if not q_pool:
            return

        for acc in accounts:
            uid = acc["user_id"]
            existing = conn.run("SELECT count(*) FROM quiz.quiz_attempts WHERE user_id = :u::uuid", u=uid)[0][0]
            if existing >= attempts_per_user:
                continue

            needed = attempts_per_user - existing
            conn.run("BEGIN;")
            for a_i in range(needed):
                picked = rng.sample(q_pool, k=min(10, len(q_pool)))
                correct_cnt = 0
                total_score = 0
                streak = 0
                max_streak = 0
                started = anchor - timedelta(days=rng.randint(1, 60), hours=rng.randint(0, 23))
                ans_rows = []
                for idx, (qid, corr_opt, pts, tlim) in enumerate(picked):
                    is_corr = rng.random() < 0.72
                    if is_corr:
                        sel = corr_opt
                        correct_cnt += 1
                        streak += 1
                        max_streak = max(max_streak, streak)
                        pts_e = pts + 40
                    else:
                        wrong = [x for x in (1, 2, 3, 4) if x != corr_opt]
                        sel = rng.choice(wrong)
                        streak = 0
                        pts_e = 0
                    total_score += pts_e
                    ans_rows.append((qid, sel, is_corr, 4500, pts_e, streak, started + timedelta(seconds=(idx + 1) * 8)))

                att_id = conn.run(
                    """
                    INSERT INTO quiz.quiz_attempts (
                        user_id, quiz_id, mode, status, started_at, completed_at,
                        total_questions, correct_count, incorrect_count, score, max_streak, accuracy, duration_seconds
                    ) VALUES (:uid::uuid, :qid, 'practice', 'completed', :st, :comp, :tq, :cc, :ic, :sc, :ms, :acc, :dur)
                    RETURNING id;
                    """,
                    uid=uid,
                    qid=qz_ids[a_i % len(qz_ids)] if qz_ids else None,
                    st=started,
                    comp=started + timedelta(seconds=85),
                    tq=len(picked),
                    cc=correct_cnt,
                    ic=len(picked) - correct_cnt,
                    sc=total_score,
                    ms=max_streak,
                    acc=round(100.0 * correct_cnt / len(picked), 2),
                    dur=85,
                )[0][0]
                copy_csv_rows(
                    conn,
                    "quiz.attempt_answers",
                    ["attempt_id", "question_id", "selected_option", "is_correct", "time_spent_ms", "points_earned", "streak_at_answer", "answered_at"],
                    [(att_id, *r) for r in ans_rows],
                    batch_size=1000,
                )
            conn.run("COMMIT;")
            print(f"Seeded {needed} benchmark attempts (~{needed * 10} answers) for {acc['email']}")
    finally:
        conn.close()


def main() -> None:
    if load_dotenv is not None:
        load_dotenv()

    parser = argparse.ArgumentParser(description="Create/sign-in k6 test accounts in Supabase Auth")
    parser.add_argument("--count", type=int, default=5)
    parser.add_argument("--password", type=str, default="QuizArenaTest!2026")
    parser.add_argument("--seed-attempts", action="store_true")
    parser.add_argument("--out-file", type=Path, default=Path("load_testing/results/test_accounts.json"))
    args = parser.parse_args()

    url = (os.getenv("SUPABASE_URL") or "").strip().rstrip("/")
    anon_key = (os.getenv("SUPABASE_ANON_KEY") or "").strip()
    service_key = (os.getenv("SUPABASE_SERVICE_ROLE_KEY") or "").strip()
    db_url = (os.getenv("DATABASE_URL") or "").strip()

    if not url or not anon_key or "YOUR_" in url:
        print("ERROR: Set SUPABASE_URL and SUPABASE_ANON_KEY in .env first.", file=sys.stderr)
        sys.exit(1)

    accounts: List[Dict[str, str]] = []
    for i in range(1, args.count + 1):
        email = f"loadtest.user{i}@quizarena.test"
        acc = provision_account(url, anon_key, service_key, email, args.password, i)
        accounts.append(acc)

    if args.seed_attempts:
        seed_attempts_for_test_accounts(db_url, accounts)

    args.out_file.parent.mkdir(parents=True, exist_ok=True)
    args.out_file.write_text(json.dumps(accounts, indent=2), encoding="utf-8")
    print(f"Provisioned {len(accounts)} authenticated test accounts -> {args.out_file}")
    print("Note: Never commit test_accounts.json or include it in the submission ZIP.")


if __name__ == "__main__":
    main()
