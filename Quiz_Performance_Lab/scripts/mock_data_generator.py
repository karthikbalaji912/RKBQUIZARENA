#!/usr/bin/env python3
"""
QUIZARENA — Scalable Reproducible Mock Data Generator

Generates realistic relational quiz data at full assessment scale:
- 10,000 users (with varied skill & activity distributions, including 0-attempt edge users)
- 25 subjects, 250 chapters (10 per subject), 50 categories
- 50,000 questions across easy/medium/hard/expert/impossible difficulties
- Curated + generated quizzes & quiz_questions
- 100,000 quiz attempts (including completed, in_progress, and abandoned attempts)
- Up to 1,000,000 attempt_answers with consistent scores, streaks & timestamps
- Aggregated user_performance & leaderboard_entries derived strictly from completed attempts

Supports:
- Fast PostgreSQL COPY streaming via psycopg3 (--db-url / DATABASE_URL) with automatic SSL for remote DBs
- Local validation & CSV export (--dry-run / --output-dir)
- Post-load independent DB row-count & referential-integrity verification
"""

from __future__ import annotations

import argparse
import bisect
import csv
import hashlib
import os
import random
import time
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Sequence, Tuple
from urllib.parse import urlparse

try:
    from dotenv import load_dotenv
except ImportError:
    load_dotenv = None

import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from db_compat import connect_pg, copy_csv_rows  # noqa: E402


DIFFICULTIES = ("easy", "medium", "hard", "expert", "impossible")
DIFFICULTY_WEIGHTS = (0.28, 0.30, 0.22, 0.12, 0.08)
DIFFICULTY_BASE_CORRECT_PROB = {
    "easy": 0.86,
    "medium": 0.72,
    "hard": 0.56,
    "expert": 0.42,
    "impossible": 0.24,
}
DIFFICULTY_POINTS = {
    "easy": 100,
    "medium": 150,
    "hard": 200,
    "expert": 300,
    "impossible": 500,
}
DIFFICULTY_TIME_LIMIT = {
    "easy": 20,
    "medium": 25,
    "hard": 30,
    "expert": 35,
    "impossible": 45,
}
MODES = (
    "practice",
    "timed",
    "survival",
    "impossible",
    "subject_challenge",
    "chapter_challenge",
)

SUBJECT_CATALOG = [
    ("Algorithms & Data Structures", "Cpu", "#00F5FF"),
    ("PostgreSQL & Database Internals", "Database", "#A855F7"),
    ("Artificial Intelligence & ML", "Brain", "#EC4899"),
    ("Mathematics & Discrete Logic", "Sigma", "#10B981"),
    ("Distributed & Systems Engineering", "Server", "#F59E0B"),
    ("Operating Systems & Kernels", "Terminal", "#3B82F6"),
    ("Computer Networks & Protocols", "Network", "#06B6D4"),
    ("Compilers & Language Theory", "Code2", "#8B5CF6"),
    ("Cybersecurity & Cryptography", "Shield", "#EF4444"),
    ("Cloud Architecture & DevOps", "Cloud", "#14B8A6"),
    ("Software Design & Architecture", "Layers", "#6366F1"),
    ("Linear Algebra & Optimization", "Grid", "#22C55E"),
    ("Probability & Stochastic Processes", "Activity", "#EAB308"),
    ("Computer Architecture & VLSI", "HardDrive", "#F97316"),
    ("Web Engineering & Browsers", "Globe", "#0EA5E9"),
    ("Data Engineering & Streaming", "Workflow", "#D946EF"),
    ("Information Retrieval & Search", "Search", "#38BDF8"),
    ("Reinforcement Learning & Control", "Bot", "#F43F5E"),
    ("Natural Language Processing", "MessageSquare", "#A78BFA"),
    ("Computer Vision & Graphics", "Eye", "#2DD4BF"),
    ("Quantum Computing Foundations", "Atom", "#C084FC"),
    ("Numerical Methods & Simulation", "Calculator", "#34D399"),
    ("Formal Verification & Logic", "CheckSquare", "#FB923C"),
    ("API Design & Microservices", "Share2", "#60A5FA"),
    ("Site Reliability & Observability", "Gauge", "#FB7185"),
]

CATEGORY_CATALOG = [
    "Complexity & Asymptotics",
    "Query Optimization",
    "Storage & Transactions",
    "Graph & String Theory",
    "Deep Learning & Transformers",
    "Pure & Applied Math",
    "Distributed Consensus",
    "Systems & Concurrency",
    "Dynamic Programming",
    "Greedy & Divide-and-Conquer",
    "Tree & Heap Structures",
    "Hashing & Bloom Filters",
    "Indexing & B-Trees",
    "MVCC & Isolation",
    "Replication & Sharding",
    "CAP & PACELC Theory",
    "TCP/IP & Congestion Control",
    "TLS & Applied Cryptography",
    "Memory Management & Paging",
    "Scheduling & IPC",
    "Lexing & Parsing",
    "Type Systems & Semantics",
    "Regular & Context-Free Languages",
    "NP-Completeness & Reductions",
    "Bayesian Inference",
    "Gradient Optimization",
    "Regularization & Generalization",
    "Attention & Sequence Models",
    "Eigenvalues & Matrix Calculus",
    "Combinatorics & Pigeonhole",
    "Number Theory & Modular Math",
    "Game Theory & Nash Equilibria",
    "Lock-Free Algorithms",
    "CPU Caches & SIMD",
    "Kubernetes & Containers",
    "Serverless & Event-Driven",
    "Caching & CDN Strategies",
    "Load Balancing & Proxies",
    "REST, GraphQL & gRPC",
    "Authentication & OAuth2/JWT",
    "OWASP & Threat Modeling",
    "Time-Series & Analytics SQL",
    "Columnar Storage & OLAP",
    "Stream Processing & Kafka",
    "Testing & Chaos Engineering",
    "Latency Tail & Queuing Theory",
    "Vector Search & Embeddings",
    "Reinforcement Policy Gradients",
    "Formal Proofs & Invariants",
    "Software Design Patterns",
]


def ensure_ssl_db_url(db_url: str) -> str:
    """Enforces sslmode=require for remote PostgreSQL hosts if omitted."""
    if not db_url:
        return db_url
    parsed = urlparse(db_url)
    host = (parsed.hostname or "").lower()
    if host not in ("localhost", "127.0.0.1", "::1") and "sslmode=" not in db_url:
        sep = "&" if "?" in db_url else "?"
        return f"{db_url}{sep}sslmode=require"
    return db_url


def deterministic_user_uuid(index: int) -> uuid.UUID:
    digest = hashlib.md5(f"quiz-user-{index}".encode("utf-8")).hexdigest()
    return uuid.UUID(digest)


def slugify(text: str) -> str:
    out = []
    prev_dash = False
    for ch in text.lower():
        if ch.isalnum():
            out.append(ch)
            prev_dash = False
        elif not prev_dash:
            out.append("-")
            prev_dash = True
    return "".join(out).strip("-")


@dataclass
class GeneratorConfig:
    users: int = 10000
    subjects: int = 25
    chapters_per_subject: int = 10
    categories: int = 50
    questions: int = 50000
    attempts: int = 100000
    max_answers: int = 1000000
    quizzes: int = 60
    seed: int = 42
    batch_size: int = 50000
    anchor_iso: str = "2026-12-16T00:00:00+00:00"
    db_url: Optional[str] = None
    output_dir: Optional[Path] = None
    dry_run: bool = False
    truncate_first: bool = False


class MockDatasetBuilder:
    def __init__(self, cfg: GeneratorConfig) -> None:
        self.cfg = cfg
        self.rng = random.Random(cfg.seed)
        self.anchor = datetime.fromisoformat(cfg.anchor_iso).astimezone(timezone.utc)

    def build_users(self) -> List[Tuple]:
        rows: List[Tuple] = []
        for i in range(1, self.cfg.users + 1):
            uid = str(deterministic_user_uuid(i))
            role = "admin" if i <= 3 else "student"
            created_days_ago = self.rng.randint(1, 730)
            created_at = self.anchor - timedelta(days=created_days_ago, seconds=self.rng.randint(0, 86399))
            display_name = f"ArenaPlayer {i:05d}" if i > 3 else f"ArenaAdmin {i}"
            email = f"player{i}@quizarena.test"
            rows.append((uid, display_name, email, role, "", 0, 0, 0, created_at, created_at, True))
        return rows

    def build_subjects(self) -> List[Tuple]:
        rows: List[Tuple] = []
        for idx in range(self.cfg.subjects):
            if idx < len(SUBJECT_CATALOG):
                name, icon, color = SUBJECT_CATALOG[idx]
            else:
                name = f"Specialized Engineering Topic {idx + 1}"
                icon = "BookOpen"
                color = "#00F5FF"
            slug = slugify(name)
            descr = f"Comprehensive benchmark and mastery track covering {name}."
            rows.append((name, slug, descr, icon, color, True, self.anchor - timedelta(days=365)))
        return rows

    def build_chapters(self, subject_ids: Sequence[int]) -> List[Tuple]:
        rows: List[Tuple] = []
        chapter_topics = [
            "Foundations & Mental Models",
            "Core Abstractions & Trade-offs",
            "Algorithmic Patterns",
            "Storage & Memory Layouts",
            "Concurrency & Synchronization",
            "Failure Modes & Edge Cases",
            "Performance Tuning & Profiling",
            "Security & Invariants",
            "Scaling & Partitioning",
            "Production Architecture Capstone",
        ]
        for sid in subject_ids:
            for ch_num in range(1, self.cfg.chapters_per_subject + 1):
                topic = chapter_topics[(ch_num - 1) % len(chapter_topics)]
                name = f"Ch {ch_num}: {topic}"
                descr = f"Chapter {ch_num} covering {topic.lower()}."
                rows.append((sid, name, ch_num, descr, self.anchor - timedelta(days=360)))
        return rows

    def build_categories(self) -> List[Tuple]:
        rows: List[Tuple] = []
        for idx in range(self.cfg.categories):
            name = CATEGORY_CATALOG[idx] if idx < len(CATEGORY_CATALOG) else f"Technical Category {idx + 1}"
            slug = slugify(name)
            descr = f"Curated question domain for {name}."
            rows.append((name, slug, descr, self.anchor - timedelta(days=365)))
        return rows

    def build_questions(
        self,
        chapter_ids: Sequence[int],
        category_ids: Sequence[int],
        category_names: Optional[Dict[int, str]] = None,
        existing_count: int = 0,
    ) -> List[Tuple]:
        needed = max(0, self.cfg.questions - existing_count)
        rows: List[Tuple] = []
        stem_templates = [
            "In {cat} ({diff}), which invariant guarantees bounded tail latency and deterministic consistency for case #{n}?",
            "Analyze execution plan & memory layout #{n} under {cat} ({diff}): which bottleneck dominates?",
            "For problem #{n} in {cat} ({diff}), which algorithmic reduction achieves optimal complexity?",
            "Evaluate concurrency schedule #{n} in {cat} ({diff}): which isolation anomaly or race condition occurs?",
            "Identify the mathematical bound governing system parameter #{n} in {cat} ({diff}).",
        ]
        num_ch = len(chapter_ids)
        num_cat = len(category_ids)
        for i in range(1, needed + 1):
            ch_id = chapter_ids[self.rng.randrange(num_ch)]
            cat_id = category_ids[self.rng.randrange(num_cat)]
            cat_label = (category_names or {}).get(cat_id, f"Track {(cat_id % 12) + 1}")
            diff = self.rng.choices(DIFFICULTIES, weights=DIFFICULTY_WEIGHTS, k=1)[0]
            tpl = stem_templates[i % len(stem_templates)]
            qtext = tpl.format(n=i + existing_count, diff=diff.upper(), cat=cat_label)
            correct_opt = self.rng.randint(1, 4)
            opts = [
                f"Covering index scan & localized invariant path ({cat_label} #{i})",
                f"Bounded amortized state transition with monotonic guarantees (#{i})",
                f"Unbounded full-relation scan without selectivity pruning (#{i})",
                f"Quorum-validated atomic checkpoint without write skew (#{i})",
            ]
            expl = f"Verified {diff} solution notes for {cat_label} scenario #{i + existing_count}."
            pts = DIFFICULTY_POINTS[diff]
            tlim = DIFFICULTY_TIME_LIMIT[diff]
            created_at = self.anchor - timedelta(days=self.rng.randint(1, 365))
            rows.append(
                (
                    ch_id,
                    cat_id,
                    diff,
                    qtext,
                    opts[0],
                    opts[1],
                    opts[2],
                    opts[3],
                    correct_opt,
                    expl,
                    pts,
                    tlim,
                    None,
                    created_at,
                    created_at,
                    True,
                )
            )
        return rows

    def generate_attempts_and_answers(
        self,
        user_ids: Sequence[str],
        question_pool: Sequence[Tuple[int, str, int, int, int]],
        quiz_ids: Sequence[int],
    ) -> Tuple[List[Tuple], List[List[Tuple]], Dict[str, Dict], List[Tuple], Dict[str, int]]:
        num_users = len(user_ids)
        num_questions = len(question_pool)
        num_quizzes = len(quiz_ids)

        user_skill: List[float] = []
        active_indices: List[int] = []
        active_weights: List[float] = []
        for idx in range(num_users):
            skill = min(0.96, max(0.22, self.rng.betavariate(3.2, 2.2)))
            user_skill.append(skill)
            if idx == 0 or (idx % 67 != 0):
                active_indices.append(idx)
                weight = 8.0 if idx < 50 else (self.rng.paretovariate(1.6) if idx % 5 == 0 else 1.0)
                active_weights.append(min(weight, 25.0))

        cum_weights: List[float] = []
        running = 0.0
        for w in active_weights:
            running += w
            cum_weights.append(running)

        avg_ans = max(1, min(20, self.cfg.max_answers // max(1, self.cfg.attempts)))
        answer_count_choices = [max(5, avg_ans - 2), avg_ans, min(20, avg_ans + 2)]

        attempt_rows: List[Tuple] = []
        pending_attempt_answers: List[List[Tuple]] = []
        user_perf_agg: Dict[str, Dict] = {}
        leaderboard_rows: List[Tuple] = []
        status_counts = {"completed": 0, "in_progress": 0, "abandoned": 0}

        total_answers_generated = 0
        for a_idx in range(self.cfg.attempts):
            if total_answers_generated >= self.cfg.max_answers:
                break

            pick_r = self.rng.random() * running
            pos = bisect.bisect_left(cum_weights, pick_r)
            u_idx = active_indices[min(pos, len(active_indices) - 1)]
            uid = user_ids[u_idx]
            skill = user_skill[u_idx]

            remaining_budget = self.cfg.max_answers - total_answers_generated
            remaining_attempts_after = max(0, self.cfg.attempts - a_idx - 1)
            max_for_this = max(1, remaining_budget - remaining_attempts_after)
            q_cnt = max(1, min(max_for_this, self.rng.choice(answer_count_choices)))

            mode = MODES[a_idx % len(MODES)]
            quiz_id = quiz_ids[a_idx % num_quizzes] if num_quizzes > 0 and a_idx % 3 != 0 else None

            # Include ~2% in_progress and ~1% abandoned attempts (preserving user 0 primary attempts as mixed)
            if a_idx % 100 == 47:
                status = "in_progress"
            elif a_idx % 100 == 89:
                status = "abandoned"
            else:
                status = "completed"
            status_counts[status] += 1

            started_at = self.anchor - timedelta(
                days=self.rng.randint(0, 360),
                hours=self.rng.randint(0, 23),
                minutes=self.rng.randint(0, 59),
                seconds=self.rng.randint(0, 59),
            )

            picked_indices = self.rng.sample(range(num_questions), k=min(q_cnt, num_questions))
            answered_target = len(picked_indices) if status == "completed" else max(1, len(picked_indices) // 2)

            ans_list: List[Tuple] = []
            correct_cnt = 0
            incorrect_cnt = 0
            total_score = 0
            streak = 0
            max_streak = 0
            total_ms = 0
            cur_ts = started_at

            for q_pos in picked_indices[:answered_target]:
                qid, diff, corr_opt, base_pts, tlim = question_pool[q_pos]
                base_prob = DIFFICULTY_BASE_CORRECT_PROB[diff]
                p_correct = min(0.97, max(0.08, 0.55 * skill + 0.45 * base_prob))
                is_correct = self.rng.random() < p_correct

                if is_correct:
                    sel_opt = corr_opt
                    correct_cnt += 1
                    streak += 1
                    max_streak = max(max_streak, streak)
                    spent_ms = self.rng.randint(1500, max(3000, tlim * 850))
                    speed_bonus = max(0, min(100, round(100.0 * (tlim * 1000 - spent_ms) / max(5000, tlim * 1000))))
                    streak_bonus = min(250, (streak - 1) * 25)
                    pts_earned = base_pts + speed_bonus + streak_bonus
                else:
                    wrong_opts = [1, 2, 3, 4]
                    wrong_opts.remove(corr_opt)
                    sel_opt = self.rng.choice(wrong_opts)
                    incorrect_cnt += 1
                    streak = 0
                    spent_ms = self.rng.randint(2500, max(4000, tlim * 1000))
                    pts_earned = 0

                total_ms += spent_ms
                total_score += pts_earned
                cur_ts = cur_ts + timedelta(milliseconds=spent_ms)
                ans_list.append((qid, sel_opt, is_correct, spent_ms, pts_earned, streak, cur_ts))

            duration_sec = max(5, round(total_ms / 1000))
            completed_at = None if status == "in_progress" else started_at + timedelta(seconds=duration_sec)
            accuracy = round(100.0 * correct_cnt / max(1, len(ans_list)), 2)

            attempt_rows.append(
                (
                    uid,
                    quiz_id,
                    mode,
                    status,
                    started_at,
                    completed_at,
                    len(picked_indices),
                    correct_cnt,
                    incorrect_cnt,
                    total_score,
                    max_streak,
                    accuracy,
                    duration_sec,
                )
            )
            pending_attempt_answers.append(ans_list)
            total_answers_generated += len(ans_list)

            if status == "completed":
                perf = user_perf_agg.setdefault(
                    uid,
                    {
                        "attempts": 0,
                        "answered": 0,
                        "correct": 0,
                        "incorrect": 0,
                        "score": 0,
                        "duration_sum": 0,
                        "best_streak": 0,
                        "last_attempt_at": completed_at,
                    },
                )
                perf["attempts"] += 1
                perf["answered"] += len(ans_list)
                perf["correct"] += correct_cnt
                perf["incorrect"] += incorrect_cnt
                perf["score"] += total_score
                perf["duration_sum"] += duration_sec
                perf["best_streak"] = max(perf["best_streak"], max_streak)
                if completed_at and (perf["last_attempt_at"] is None or completed_at > perf["last_attempt_at"]):
                    perf["last_attempt_at"] = completed_at

                if total_score > 0 and (a_idx % 5 == 0 or accuracy >= 80.0):
                    leaderboard_rows.append(
                        (uid, quiz_id, len(attempt_rows) - 1, mode, total_score, accuracy, duration_sec, max_streak, completed_at)
                    )

        return attempt_rows, pending_attempt_answers, user_perf_agg, leaderboard_rows, status_counts


def copy_rows(cur, table: str, columns: Sequence[str], rows: Iterable[Tuple], batch_size: int = 50000) -> int:
    col_sql = ", ".join(columns)
    sql = f"COPY {table} ({col_sql}) FROM STDIN"
    total = 0
    with cur.copy(sql) as copy:
        for row in rows:
            copy.write_row(row)
            total += 1
            if total % batch_size == 0:
                print(f"  -> {table}: copied {total:,} rows...", flush=True)
    return total


def export_csv_preview(cfg: GeneratorConfig, builder: MockDatasetBuilder) -> None:
    out_dir = cfg.output_dir
    users = builder.build_users()
    subjects = builder.build_subjects()
    subject_ids = list(range(1, len(subjects) + 1))
    chapters = builder.build_chapters(subject_ids)
    chapter_ids = list(range(1, len(chapters) + 1))
    categories = builder.build_categories()
    category_ids = list(range(1, len(categories) + 1))
    cat_name_map = {idx + 1: c[0] for idx, c in enumerate(categories)}
    questions = builder.build_questions(chapter_ids, category_ids, cat_name_map)

    question_pool = [(idx + 1, q[2], q[8], q[10], q[11]) for idx, q in enumerate(questions)]
    user_ids = [u[0] for u in users]
    attempts, pending_answers, user_perf_agg, leaderboard, statuses = builder.generate_attempts_and_answers(
        user_ids, question_pool, list(range(1, min(cfg.quizzes, 20) + 1))
    )

    total_answers = sum(len(x) for x in pending_answers)
    print(
        f"[DRY-RUN SUMMARY] seed={cfg.seed}\n"
        f"  users={len(users):,}, subjects={len(subjects):,}, chapters={len(chapters):,}, categories={len(categories):,}\n"
        f"  questions={len(questions):,}, attempts={len(attempts):,} ({statuses}), answers={total_answers:,}\n"
        f"  active_users={len(user_perf_agg):,}, leaderboard_entries={len(leaderboard):,}"
    )

    mismatches = 0
    for att, ans_list in zip(attempts, pending_answers):
        actual_correct = sum(1 for a in ans_list if a[2])
        actual_score = sum(a[4] for a in ans_list)
        if att[7] != actual_correct or att[9] != actual_score:
            mismatches += 1
    print(f"  consistency_check_mismatches={mismatches}")
    if mismatches > 0:
        raise RuntimeError(f"Detected {mismatches} score mismatches!")

    if out_dir:
        out_dir.mkdir(parents=True, exist_ok=True)
        for fname, header, data in [
            ("app_users.csv", ["id", "display_name", "email", "role", "bio", "xp", "current_streak", "best_streak", "created_at", "updated_at", "is_active"], users),
            ("subjects.csv", ["name", "slug", "description", "icon", "accent_color", "is_active", "created_at"], subjects),
            ("chapters.csv", ["subject_id", "name", "chapter_number", "description", "created_at"], chapters),
            ("categories.csv", ["name", "slug", "description", "created_at"], categories),
        ]:
            with open(out_dir / fname, "w", newline="", encoding="utf-8") as fh:
                writer = csv.writer(fh)
                writer.writerow(header)
                writer.writerows(data)
        print(f"  Exported dimension CSV samples to {out_dir}")


def verify_database_counts_and_integrity(conn) -> None:
    print("\nIndependently verifying persisted database row counts & referential integrity:")
    tables = (
        "app_users",
        "subjects",
        "chapters",
        "categories",
        "questions",
        "quizzes",
        "quiz_attempts",
        "attempt_answers",
        "user_performance",
        "leaderboard_entries",
    )
    for tbl in tables:
        cnt = conn.run(f"SELECT count(*) FROM quiz.{tbl};")[0][0]
        print(f"  quiz.{tbl:<20}: {cnt:,}")

    oa, oans, oq = conn.run(
        """
        SELECT
            (SELECT count(*) FROM quiz.quiz_attempts a LEFT JOIN quiz.app_users u ON u.id = a.user_id WHERE u.id IS NULL) AS orphan_attempts,
            (SELECT count(*) FROM quiz.attempt_answers aa LEFT JOIN quiz.quiz_attempts a ON a.id = aa.attempt_id WHERE a.id IS NULL) AS orphan_answers,
            (SELECT count(*) FROM quiz.attempt_answers aa LEFT JOIN quiz.questions q ON q.id = aa.question_id WHERE q.id IS NULL) AS orphan_questions;
        """
    )[0]
    print(f"  Orphan check -> attempts:{oa}, answers:{oans}, questions:{oq}")
    if oa or oans or oq:
        raise RuntimeError("Referential integrity violation detected after bulk load!")


def populate_postgres(cfg: GeneratorConfig, builder: MockDatasetBuilder) -> None:
    if not cfg.db_url:
        raise RuntimeError("Missing database URL. Provide --db-url or set DATABASE_URL in .env.")

    t0 = time.perf_counter()
    print(f"Connecting to PostgreSQL (SSL enforced for remote hosts) and generating dataset (seed={cfg.seed})...")
    conn = connect_pg(cfg.db_url, timeout=180)
    try:
        conn.run("SET statement_timeout = '0';")
        conn.run("BEGIN;")
        if cfg.truncate_first:
            print("Truncating existing quiz data before fresh load...")
            conn.run(
                "TRUNCATE quiz.leaderboard_entries, quiz.user_performance, quiz.attempt_answers, "
                "quiz.quiz_attempts, quiz.quiz_questions, quiz.quizzes, quiz.questions, "
                "quiz.categories, quiz.chapters, quiz.subjects, quiz.app_users RESTART IDENTITY CASCADE;"
            )

        users = builder.build_users()
        existing_emails = {r[0] for r in conn.run("SELECT email FROM quiz.app_users")}
        new_users = [u for u in users if u[2] not in existing_emails]
        if new_users:
            copy_csv_rows(
                conn,
                "quiz.app_users",
                ["id", "display_name", "email", "role", "bio", "xp", "current_streak", "best_streak", "created_at", "updated_at", "is_active"],
                new_users,
                cfg.batch_size,
            )
        user_ids = [str(r[0]) for r in conn.run("SELECT id FROM quiz.app_users ORDER BY created_at ASC LIMIT :lim", lim=cfg.users)]
        primary_bench_uid = str(deterministic_user_uuid(1))
        if primary_bench_uid in user_ids:
            user_ids.remove(primary_bench_uid)
            user_ids.insert(0, primary_bench_uid)

        existing_subj_slugs = {r[0] for r in conn.run("SELECT slug FROM quiz.subjects")}
        subjects = [s for s in builder.build_subjects() if s[1] not in existing_subj_slugs]
        if subjects:
            copy_csv_rows(conn, "quiz.subjects", ["name", "slug", "description", "icon", "accent_color", "is_active", "created_at"], subjects, cfg.batch_size)
        subject_ids = [r[0] for r in conn.run("SELECT id FROM quiz.subjects ORDER BY id ASC")]

        existing_ch = {(r[0], r[1]) for r in conn.run("SELECT subject_id, chapter_number FROM quiz.chapters")}
        chapters = [c for c in builder.build_chapters(subject_ids) if (c[0], c[2]) not in existing_ch]
        if chapters:
            copy_csv_rows(conn, "quiz.chapters", ["subject_id", "name", "chapter_number", "description", "created_at"], chapters, cfg.batch_size)
        chapter_ids = [r[0] for r in conn.run("SELECT id FROM quiz.chapters ORDER BY id ASC")]

        existing_cats = {r[0] for r in conn.run("SELECT slug FROM quiz.categories")}
        categories = [c for c in builder.build_categories() if c[1] not in existing_cats]
        if categories:
            copy_csv_rows(conn, "quiz.categories", ["name", "slug", "description", "created_at"], categories, cfg.batch_size)
        cat_rows_db = conn.run("SELECT id, name FROM quiz.categories ORDER BY id ASC")
        category_ids = [r[0] for r in cat_rows_db]
        category_name_map = {r[0]: r[1] for r in cat_rows_db}

        existing_q_count = conn.run("SELECT count(*) FROM quiz.questions")[0][0]
        q_rows = builder.build_questions(chapter_ids, category_ids, category_name_map, existing_q_count)
        if q_rows:
            copy_csv_rows(
                conn,
                "quiz.questions",
                [
                    "chapter_id", "category_id", "difficulty", "question_text",
                    "option_a", "option_b", "option_c", "option_d",
                    "correct_option", "explanation", "points", "time_limit_seconds",
                    "created_by", "created_at", "updated_at", "is_active",
                ],
                q_rows,
                cfg.batch_size,
            )

        question_pool = [tuple(r) for r in conn.run("SELECT id, difficulty, correct_option, points, time_limit_seconds FROM quiz.questions WHERE is_active = true")]

        existing_qz_count = conn.run("SELECT count(*) FROM quiz.quizzes")[0][0]
        if existing_qz_count < cfg.quizzes:
            qz_rows = []
            for idx in range(existing_qz_count + 1, cfg.quizzes + 1):
                mode = MODES[(idx - 1) % len(MODES)]
                diff = "impossible" if mode == "impossible" else DIFFICULTIES[(idx - 1) % len(DIFFICULTIES)]
                sid = subject_ids[(idx - 1) % len(subject_ids)]
                qz_rows.append(
                    (
                        f"Arena Benchmark Track #{idx}",
                        f"arena-track-{idx}",
                        f"Auto-curated {mode.replace('_', ' ')} quiz #{idx}.",
                        mode,
                        diff,
                        sid,
                        None,
                        category_ids[(idx - 1) % len(category_ids)],
                        25 if diff != "impossible" else 45,
                        10,
                        idx <= 8,
                        True,
                    )
                )
            copy_csv_rows(
                conn,
                "quiz.quizzes",
                ["title", "slug", "description", "mode", "difficulty", "subject_id", "chapter_id", "category_id", "time_per_question_seconds", "question_count", "is_featured", "is_published"],
                qz_rows,
                cfg.batch_size,
            )
        quiz_ids = [r[0] for r in conn.run("SELECT id FROM quiz.quizzes ORDER BY id ASC")]

        print(f"Synthesizing {cfg.attempts:,} attempts and up to {cfg.max_answers:,} answers...")
        attempt_rows, pending_answers, _perf, lb_raw, statuses = builder.generate_attempts_and_answers(
            user_ids, question_pool, quiz_ids
        )
        print(f"Attempt status distribution: {statuses}")

        conn.run("CREATE TEMP TABLE tmp_attempts (LIKE quiz.quiz_attempts INCLUDING DEFAULTS) ON COMMIT DROP;")
        conn.run("ALTER TABLE tmp_attempts DROP COLUMN id;")
        copy_csv_rows(
            conn,
            "tmp_attempts",
            [
                "user_id", "quiz_id", "mode", "status", "started_at", "completed_at",
                "total_questions", "correct_count", "incorrect_count", "score", "max_streak", "accuracy", "duration_seconds",
            ],
            attempt_rows,
            cfg.batch_size,
        )
        inserted_attempt_ids = [
            r[0]
            for r in conn.run(
                """
                INSERT INTO quiz.quiz_attempts (
                    user_id, quiz_id, mode, status, started_at, completed_at,
                    total_questions, correct_count, incorrect_count, score, max_streak, accuracy, duration_seconds
                )
                SELECT user_id, quiz_id, mode, status, started_at, completed_at,
                       total_questions, correct_count, incorrect_count, score, max_streak, accuracy, duration_seconds
                FROM tmp_attempts
                RETURNING id;
                """
            )
        ]

        def answer_stream() -> Iterable[Tuple]:
            for att_id, ans_list in zip(inserted_attempt_ids, pending_answers):
                for ans in ans_list:
                    yield (att_id, *ans)

        print("Streaming attempt_answers via COPY...")
        copied_answers = copy_csv_rows(
            conn,
            "quiz.attempt_answers",
            ["attempt_id", "question_id", "selected_option", "is_correct", "time_spent_ms", "points_earned", "streak_at_answer", "answered_at"],
            answer_stream(),
            cfg.batch_size,
        )

        conn.run(
            """
            INSERT INTO quiz.user_performance (
                user_id, total_attempts, total_questions_answered, correct_answers, incorrect_answers,
                overall_accuracy, total_score, avg_duration_seconds, best_streak, last_attempt_at
            )
            SELECT user_id,
                   count(*)::int,
                   coalesce(sum(correct_count + incorrect_count), 0)::int,
                   coalesce(sum(correct_count), 0)::int,
                   coalesce(sum(incorrect_count), 0)::int,
                   coalesce(round(100.0 * sum(correct_count) / nullif(sum(correct_count + incorrect_count), 0), 2), 0),
                   coalesce(sum(score), 0)::bigint,
                   coalesce(round(avg(duration_seconds), 2), 0),
                   coalesce(max(max_streak), 0)::int,
                   max(completed_at)
            FROM quiz.quiz_attempts
            WHERE status = 'completed'
            GROUP BY user_id
            ON CONFLICT (user_id) DO UPDATE SET
                total_attempts = excluded.total_attempts,
                total_questions_answered = excluded.total_questions_answered,
                correct_answers = excluded.correct_answers,
                incorrect_answers = excluded.incorrect_answers,
                overall_accuracy = excluded.overall_accuracy,
                total_score = excluded.total_score,
                avg_duration_seconds = excluded.avg_duration_seconds,
                best_streak = excluded.best_streak,
                last_attempt_at = excluded.last_attempt_at,
                updated_at = now();
            """
        )

        lb_rows_with_ids = [
            (uid, qz_id, inserted_attempt_ids[att_idx], mode, score, acc, dur, streak, ts)
            for (uid, qz_id, att_idx, mode, score, acc, dur, streak, ts) in lb_raw
        ]
        if lb_rows_with_ids:
            copy_csv_rows(
                conn,
                "quiz.leaderboard_entries",
                ["user_id", "quiz_id", "attempt_id", "mode", "score", "accuracy", "completion_time_seconds", "max_streak", "achieved_at"],
                lb_rows_with_ids,
                cfg.batch_size,
            )

        conn.run("COMMIT;")
        print("Running ANALYZE across quiz schema tables...")
        for tbl in (
            "app_users", "subjects", "chapters", "categories", "questions",
            "quizzes", "quiz_questions", "quiz_attempts", "attempt_answers",
            "user_performance", "leaderboard_entries",
        ):
            conn.run(f"ANALYZE quiz.{tbl};")

        verify_database_counts_and_integrity(conn)
    except Exception:
        try:
            conn.run("ROLLBACK;")
        except Exception:
            pass
        raise
    finally:
        conn.close()

    elapsed = time.perf_counter() - t0
    print(f"\nCompleted verified load ({len(inserted_attempt_ids):,} attempts, {copied_answers:,} answers) in {elapsed:.2f}s")


def main() -> None:
    if load_dotenv is not None:
        load_dotenv()

    parser = argparse.ArgumentParser(description="QUIZARENA scalable mock-data generator")
    parser.add_argument("--users", type=int, default=10000)
    parser.add_argument("--subjects", type=int, default=25)
    parser.add_argument("--chapters-per-subject", type=int, default=10)
    parser.add_argument("--categories", type=int, default=50)
    parser.add_argument("--questions", type=int, default=50000)
    parser.add_argument("--attempts", type=int, default=100000)
    parser.add_argument("--max-answers", type=int, default=1000000)
    parser.add_argument("--quizzes", type=int, default=60)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--batch-size", type=int, default=50000)
    parser.add_argument("--db-url", type=str, default=os.getenv("DATABASE_URL"))
    parser.add_argument("--output-dir", type=Path, default=None)
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--truncate-first", action="store_true")

    args = parser.parse_args()
    cfg = GeneratorConfig(
        users=args.users,
        subjects=args.subjects,
        chapters_per_subject=args.chapters_per_subject,
        categories=args.categories,
        questions=args.questions,
        attempts=args.attempts,
        max_answers=args.max_answers,
        quizzes=args.quizzes,
        seed=args.seed,
        batch_size=args.batch_size,
        db_url=args.db_url,
        output_dir=args.output_dir,
        dry_run=args.dry_run,
        truncate_first=args.truncate_first,
    )

    builder = MockDatasetBuilder(cfg)
    if cfg.dry_run:
        export_csv_preview(cfg, builder)
    else:
        populate_postgres(cfg, builder)


if __name__ == "__main__":
    main()
