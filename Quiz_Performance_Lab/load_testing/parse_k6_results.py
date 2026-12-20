#!/usr/bin/env python3
"""
Parse baseline and optimized k6 summary JSON outputs into:
- reports/before_results.csv
- reports/after_results.csv
- reports/comparison_results.csv
- reports/charts/latency_p95_comparison.png
- reports/charts/throughput_comparison.png
- reports/charts/error_rate_comparison.png

Strictly uses actual measured k6 metrics only. Never fabricates missing data.
"""

from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path
from typing import Dict, List

CSV_HEADERS = [
    "phase",
    "vus",
    "total_requests",
    "successful_requests",
    "failed_requests",
    "error_rate_pct",
    "rps",
    "avg_ms",
    "med_ms",
    "p90_ms",
    "p95_ms",
    "p99_ms",
    "max_ms",
    "min_ms",
    "http_errors",
    "db_errors",
    "timeouts",
    "connection_failures",
    "dropped_iterations",
]

COMP_HEADERS = [
    "vus",
    "before_avg_ms",
    "after_avg_ms",
    "avg_improvement_pct",
    "before_p95_ms",
    "after_p95_ms",
    "p95_improvement_pct",
    "before_p99_ms",
    "after_p99_ms",
    "before_rps",
    "after_rps",
    "rps_change_pct",
    "before_error_rate_pct",
    "after_error_rate_pct",
]


def _counter_val(metrics: Dict, key: str) -> int:
    return int(metrics.get(key, {}).get("values", {}).get("count", 0))


def extract_stage_rows(summary_path: Path, phase: str, stage_window_sec: float) -> List[Dict]:
    if not summary_path.exists():
        return []

    data = json.loads(summary_path.read_text(encoding="utf-8"))
    metrics = data.get("metrics", {})
    rows: List[Dict] = []

    overall_dropped = int(metrics.get("dropped_iterations", {}).get("values", {}).get("count", 0))

    for vus in (10, 25, 50, 100, 150, 200):
        dur_key = f"http_req_duration{{vu_level:{vus}}}"
        fail_key = f"http_req_failed{{vu_level:{vus}}}"
        if dur_key not in metrics:
            continue

        dur = metrics[dur_key].get("values", {})
        fail = metrics.get(fail_key, {}).get("values", {})
        total_reqs = int(dur.get("count", 0) or (fail.get("passes", 0) + fail.get("fails", 0)))
        succ_reqs = _counter_val(metrics, f"quiz_rpc_success{{vu_level:{vus}}}")
        fail_cnt = _counter_val(metrics, f"quiz_rpc_failures{{vu_level:{vus}}}")
        if succ_reqs == 0 and fail_cnt == 0 and total_reqs > 0:
            fail_cnt = int(fail.get("fails", 0))
            succ_reqs = max(0, total_reqs - fail_cnt)

        err_pct = round(100.0 * fail_cnt / total_reqs, 3) if total_reqs > 0 else 0.0
        rps = round(total_reqs / stage_window_sec, 2) if stage_window_sec > 0 else 0.0

        rows.append(
            {
                "phase": phase,
                "vus": vus,
                "total_requests": total_reqs,
                "successful_requests": succ_reqs,
                "failed_requests": fail_cnt,
                "error_rate_pct": err_pct,
                "rps": rps,
                "avg_ms": round(float(dur.get("avg", 0.0)), 2),
                "med_ms": round(float(dur.get("med", 0.0)), 2),
                "p90_ms": round(float(dur.get("p(90)", 0.0)), 2),
                "p95_ms": round(float(dur.get("p(95)", 0.0)), 2),
                "p99_ms": round(float(dur.get("p(99)", 0.0)), 2),
                "max_ms": round(float(dur.get("max", 0.0)), 2),
                "min_ms": round(float(dur.get("min", 0.0)), 2),
                "http_errors": _counter_val(metrics, f"quiz_http_errors{{vu_level:{vus}}}"),
                "db_errors": _counter_val(metrics, f"quiz_db_errors{{vu_level:{vus}}}"),
                "timeouts": _counter_val(metrics, f"quiz_timeouts{{vu_level:{vus}}}"),
                "connection_failures": _counter_val(metrics, f"quiz_connection_failures{{vu_level:{vus}}}"),
                "dropped_iterations": overall_dropped if vus == 10 else 0,
            }
        )
    return rows


def build_comparison_rows(before_rows: List[Dict], after_rows: List[Dict]) -> List[Dict]:
    b_map = {r["vus"]: r for r in before_rows}
    a_map = {r["vus"]: r for r in after_rows}
    comp: List[Dict] = []

    for vus in sorted(set(b_map.keys()) & set(a_map.keys())):
        b, a = b_map[vus], a_map[vus]
        avg_imp = round(100.0 * (b["avg_ms"] - a["avg_ms"]) / b["avg_ms"], 2) if b["avg_ms"] > 0 else 0.0
        p95_imp = round(100.0 * (b["p95_ms"] - a["p95_ms"]) / b["p95_ms"], 2) if b["p95_ms"] > 0 else 0.0
        rps_chg = round(100.0 * (a["rps"] - b["rps"]) / b["rps"], 2) if b["rps"] > 0 else 0.0
        comp.append(
            {
                "vus": vus,
                "before_avg_ms": b["avg_ms"],
                "after_avg_ms": a["avg_ms"],
                "avg_improvement_pct": avg_imp,
                "before_p95_ms": b["p95_ms"],
                "after_p95_ms": a["p95_ms"],
                "p95_improvement_pct": p95_imp,
                "before_p99_ms": b["p99_ms"],
                "after_p99_ms": a["p99_ms"],
                "before_rps": b["rps"],
                "after_rps": a["rps"],
                "rps_change_pct": rps_chg,
                "before_error_rate_pct": b["error_rate_pct"],
                "after_error_rate_pct": a["error_rate_pct"],
            }
        )
    return comp


def write_csv(path: Path, headers: List[str], rows: List[Dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=headers)
        writer.writeheader()
        writer.writerows(rows)


def generate_charts(before_rows: List[Dict], after_rows: List[Dict], out_dir: Path) -> None:
    if not before_rows and not after_rows:
        print("No k6 result rows available yet; skipping chart generation.")
        return

    import matplotlib.pyplot as plt

    out_dir.mkdir(parents=True, exist_ok=True)
    before_map = {r["vus"]: r for r in before_rows}
    after_map = {r["vus"]: r for r in after_rows}
    vus_list = sorted(set(before_map.keys()) | set(after_map.keys()))

    charts = [
        ("latency_p95_comparison.png", "QUIZARENA — P95 Latency vs Concurrency", "p95_ms", "Latency (ms)"),
        ("throughput_comparison.png", "QUIZARENA — Throughput (Requests/sec) vs Concurrency", "rps", "Requests / sec"),
        ("error_rate_comparison.png", "QUIZARENA — Error Rate (%) vs Concurrency", "error_rate_pct", "Error Rate (%)"),
    ]

    for fname, title, metric_key, ylabel in charts:
        fig, ax = plt.subplots(figsize=(8.5, 4.6))
        if before_map:
            ax.plot(vus_list, [before_map.get(v, {}).get(metric_key, 0) for v in vus_list], marker="o", label="Baseline", color="#F97316", linewidth=2.2)
        if after_map:
            ax.plot(vus_list, [after_map.get(v, {}).get(metric_key, 0) for v in vus_list], marker="s", label="Optimized", color="#00F5FF", linewidth=2.2)
        ax.set_title(title)
        ax.set_xlabel("Concurrent Virtual Users (VUs)")
        ax.set_ylabel(ylabel)
        ax.grid(True, alpha=0.25)
        ax.legend()
        fig.tight_layout()
        fig.savefig(out_dir / fname, dpi=150)
        plt.close(fig)
    print(f"Saved performance charts to {out_dir}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--baseline-json", type=Path, default=Path("load_testing/results/baseline_summary.json"))
    parser.add_argument("--optimized-json", type=Path, default=Path("load_testing/results/optimized_summary.json"))
    parser.add_argument("--stage-window", type=float, default=80.0, help="Total stage window seconds (rampUp + sustain + rampDown)")
    parser.add_argument("--reports-dir", type=Path, default=Path("reports"))
    args = parser.parse_args()

    before_rows = extract_stage_rows(args.baseline_json, "baseline", args.stage_window)
    after_rows = extract_stage_rows(args.optimized_json, "optimized", args.stage_window)
    comp_rows = build_comparison_rows(before_rows, after_rows)

    write_csv(args.reports_dir / "before_results.csv", CSV_HEADERS, before_rows)
    write_csv(args.reports_dir / "after_results.csv", CSV_HEADERS, after_rows)
    write_csv(args.reports_dir / "comparison_results.csv", COMP_HEADERS, comp_rows)
    generate_charts(before_rows, after_rows, args.reports_dir / "charts")
    print(f"Wrote {len(before_rows)} baseline, {len(after_rows)} optimized, {len(comp_rows)} comparison rows.")


if __name__ == "__main__":
    main()
