# Supabase Quiz Database — Performance Assessment

**Candidate:** [Name]  
**Date:** [Date]  
**Supabase plan/region:** [Exact configuration]  
**Test runner machine:** [CPU/RAM/OS]  
**Dataset:** [Actual row counts]

## 1. Executive summary
[State only verified findings.]

## 2. Dataset and table sizes
| Table | Actual rows | Total size |
|---|---:|---:|
| app_users | | |
| subjects | | |
| chapters | | |
| categories | | |
| questions | | |
| quiz_attempts | | |
| attempt_answers | | |

## 3. Baseline query plan
- Execution time:
- Shared hit/read blocks:
- Most expensive plan node:
- Rows scanned:
- Evidence: attach EXPLAIN ANALYZE output.

## 4. Optimizations
| Change | Rationale | Measured impact |
|---|---|---|
| Composite user/completed index | Filter user attempts efficiently | |
| attempt_answers(attempt_id) index | Accelerate attempt-to-answer join | |
| Question/chapter/category indexes | Support dimension joins | |
| Materialized per-user answer CTE | Reuse the selected answer set in aggregates | |

## 5. Before/after load results
| VUs | Before avg ms | Before p95 ms | Before req/s | Before errors | After avg ms | After p95 ms | After req/s | After errors |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 10 | | | | | | | | |
| 25 | | | | | | | | |
| 50 | | | | | | | | |
| 100 | | | | | | | | |

## 6. Resource utilization
| Metric | Before | After | Evidence source |
|---|---:|---:|---|
| CPU | | | Supabase monitoring |
| Memory | | | If exposed by plan |
| Disk I/O | | | If exposed by plan |
| Database size | | | PostgreSQL catalog |
| Index size | | | PostgreSQL catalog |
| Errors/timeouts | | | k6 |

If a metric is not available, write “Not exposed by this plan/tooling”. Never estimate or fabricate it.

## 7. Correctness
- Baseline vs optimized JSON equality:
- Sample users checked:
- Edge cases checked:
- Differences, if any:

## 8. Conclusion and limitations
[Report actual measured outcomes and trade-offs.]

## 9. Reproduction
[Exact SQL order, k6 command, test duration, environment and configuration.]
