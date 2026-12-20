import React, { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Cpu,
  Database,
  Download,
  FileText,
  Gauge,
  HardDrive,
  Layers,
  RefreshCw,
  Server,
  ShieldCheck,
} from 'lucide-react';
import { useToast } from '../contexts/ToastContext';
import {
  downloadAdminExport,
  fetchAdminDiagnostics,
  fetchLiveDatabaseTelemetry,
  fetchPerformanceLabData,
  fetchPerformanceReportMarkdown,
} from '../services/api';
import type { AdminDiagnosticsPayload, DatabaseTelemetry, DiagnosticCheck, PerformanceLabData } from '../types/quiz';
import { EmptyState, SkeletonCard } from '../components/SkeletonCard';

function pctDelta(before?: number | null, after?: number | null, lowerIsBetter = true): string {
  if (before == null || after == null || before === 0) return 'Not Executed';
  const raw = lowerIsBetter ? ((before - after) / before) * 100 : ((after - before) / before) * 100;
  return `${raw >= 0 ? '+' : ''}${raw.toFixed(1)}%`;
}

function badgeTone(status: string, ok?: boolean): string {
  if (ok || status === 'Applied' || status === 'Completed') {
    return 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200';
  }
  if (status === 'Pending' || status === 'Not Executed') {
    return 'border-amber-400/35 bg-amber-500/10 text-amber-200';
  }
  if (status === 'Connection Unavailable' || status === 'Unavailable') {
    return 'border-slate-500/35 bg-slate-800/40 text-slate-300';
  }
  return 'border-rose-400/40 bg-rose-500/15 text-rose-200';
}

export const PerformanceLabPage: React.FC = () => {
  const { notify } = useToast();
  const [diagnostics, setDiagnostics] = useState<AdminDiagnosticsPayload | null>(null);
  const [labData, setLabData] = useState<PerformanceLabData | null>(null);
  const [liveTelemetry, setLiveTelemetry] = useState<DatabaseTelemetry | null>(null);
  const [reportMd, setReportMd] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [diag, lab, liveTel, rep] = await Promise.all([
        fetchAdminDiagnostics().catch(() => null),
        fetchPerformanceLabData().catch(() => null),
        fetchLiveDatabaseTelemetry().catch(() => null),
        fetchPerformanceReportMarkdown().catch(() => ({ filename: '', markdown: '' })),
      ]);
      setDiagnostics(diag);
      setLabData(lab);
      setLiveTelemetry(liveTel || lab?.dbBenchmark?.telemetry || null);
      setReportMd(rep.markdown || '');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    void loadAll();
  }, [loadAll]);

  const handleRefresh = () => {
    setRefreshing(true);
    void loadAll();
  };

  const handleDownload = async (file: string) => {
    try {
      await downloadAdminExport(file);
      notify('Export Downloaded', `Saved ${file} cleanly.`, 'success');
    } catch (err) {
      notify('Export Unavailable', err instanceof Error ? err.message : `Could not export ${file}.`, 'error');
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <SkeletonCard className="h-36" />
        <SkeletonCard className="h-80" />
      </div>
    );
  }

  const beforeRows = labData?.beforeLoadResults || [];
  const afterRows = labData?.afterLoadResults || [];
  const hasMeasuredK6 = Boolean(labData?.hasMeasuredK6);
  const baselineExplain = labData?.dbBenchmark?.baseline;
  const optimizedExplain = labData?.dbBenchmark?.optimized;
  const correctness = labData?.dbBenchmark?.correctness;
  const vuStatus = labData?.vuStagesStatus || [10, 25, 50, 100, 150, 200].map((vus) => ({
    vus,
    baselineStatus: 'Not Executed',
    optimizedStatus: 'Not Executed',
  }));

  const vuLevels = Array.from(new Set([...beforeRows.map((r) => r.vus), ...afterRows.map((r) => r.vus)])).sort(
    (a, b) => a - b
  );
  const mergedChart = vuLevels.map((vus) => {
    const b = beforeRows.find((r) => r.vus === vus);
    const a = afterRows.find((r) => r.vus === vus);
    return {
      vus: `${vus} VUs`,
      baselineAvg: b?.avg_ms ?? null,
      optimizedAvg: a?.avg_ms ?? null,
      baselineP95: b?.p95_ms ?? null,
      optimizedP95: a?.p95_ms ?? null,
      baselineP99: b?.p99_ms ?? null,
      optimizedP99: a?.p99_ms ?? null,
      baselineRps: b?.rps ?? null,
      optimizedRps: a?.rps ?? null,
      baselineErr: b?.error_rate_pct ?? null,
      optimizedErr: a?.error_rate_pct ?? null,
    };
  });

  const dsCounts = liveTelemetry?.dataset_counts;
  const avail = labData?.availableArtifacts || {};

  const statusCards: Array<{ title: string; check?: DiagnosticCheck }> = [
    { title: 'Authentication Ready', check: diagnostics?.authReady },
    { title: 'PostgreSQL Connection', check: diagnostics?.postgresReady },
    { title: 'Migrations (001-004)', check: diagnostics?.migrationsState },
    { title: 'Analytics RPC Ready', check: diagnostics?.analyticsReady },
    { title: 'Benchmark CLI Env', check: diagnostics?.benchmarkEnvReady },
  ];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-orange-400/35 bg-orange-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-orange-300">
            <ShieldCheck className="h-3.5 w-3.5" /> Admin-Only PostgreSQL Performance Engineering Lab
          </span>
          <h1 className="mt-2.5 font-display text-3xl font-bold text-white sm:text-4xl">
            QUIZARENA <span className="text-cyan-400">Database</span> &amp;{' '}
            <span className="text-orange-400">Concurrency</span> Lab
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Authentic measured benchmarks only — strictly distinguishing Applied, Pending, Not Executed, and Unavailable metrics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-white transition hover:border-cyan-400/40"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh Live Checks
          </button>

          <span
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold ${
              hasMeasuredK6
                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
            }`}
          >
            {hasMeasuredK6 ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}
            k6 Suite: {hasMeasuredK6 ? 'Completed' : 'Not Executed'}
          </span>
        </div>
      </div>

      {/* SECTION A — HEALTH MATRIX & DATASET OVERVIEW */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-bold text-cyan-300">A. System Health &amp; Dataset Verification</h2>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {statusCards.map(({ title, check }) => {
            const st = check?.status || 'Unavailable';
            return (
              <div key={title} className={`rounded-2xl border p-3.5 text-xs ${badgeTone(st, check?.ok)}`}>
                <div className="flex items-center justify-between gap-2 font-mono font-bold">
                  <span className="truncate">{title}</span>
                  <span className="shrink-0 rounded bg-black/25 px-1.5 py-0.5 text-[10px] uppercase">{st}</span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed opacity-85">
                  {check?.detail || 'Diagnostics could not be loaded.'}
                </p>
                {title.startsWith('Migrations') && check?.optimizationApplied !== undefined && (
                  <div className="mt-1.5 font-mono text-[10px] text-cyan-200">
                    Optimization 005: {check.optimizationApplied ? 'Applied' : 'Pending (Baseline Phase)'}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="glass-card rounded-2xl p-4">
            <div className="text-xs uppercase text-slate-400">PostgreSQL Health</div>
            <div className="mt-1.5 font-display text-lg font-bold text-white">
              {diagnostics?.healthPayload?.ok ? 'Connected & Verified' : diagnostics?.postgresReady?.status || 'Unavailable'}
            </div>
            <div className="mt-1 text-xs text-slate-400">
              {liveTelemetry?.postgres_version ? liveTelemetry.postgres_version.split(' on ')[0] : 'PostgreSQL via SSL Pooler'}
            </div>
          </div>

          <div className="glass-card rounded-2xl p-4">
            <div className="text-xs uppercase text-slate-400">Database Size &amp; Schema</div>
            <div className="mt-1.5 font-display text-lg font-bold text-cyan-300">
              {liveTelemetry ? liveTelemetry.database_size_pretty : 'Unavailable'}
            </div>
            <div className="mt-1 text-xs text-slate-400">
              {diagnostics?.healthPayload?.tables_count || liveTelemetry?.tables_count || 0} tables in quiz schema
            </div>
          </div>

          <div className="glass-card rounded-2xl p-4">
            <div className="text-xs uppercase text-slate-400">Users &amp; Questions</div>
            <div className="mt-1.5 font-display text-lg font-bold text-white">
              {dsCounts ? `${dsCounts.users.toLocaleString()} / ${dsCounts.questions.toLocaleString()}` : 'Not Executed'}
            </div>
            <div className="mt-1 text-xs text-slate-400">Assessment Target: 10,000 / 50,000</div>
          </div>

          <div className="glass-card rounded-2xl p-4">
            <div className="text-xs uppercase text-slate-400">Attempts &amp; Answers</div>
            <div className="mt-1.5 font-display text-lg font-bold text-orange-300">
              {dsCounts ? `${dsCounts.attempts.toLocaleString()} / ${dsCounts.answers.toLocaleString()}` : 'Not Executed'}
            </div>
            <div className="mt-1 text-xs text-slate-400">Assessment Target: 100,000 / 1,000,000</div>
          </div>
        </div>
      </section>

      {/* SECTION B & C — BASELINE VS OPTIMIZED EXPLAIN SUMMARY */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="glass-card rounded-2xl border-l-4 border-l-orange-500 p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-orange-300">B. Baseline Plan (EXPLAIN ANALYZE)</h2>
            <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
              {baselineExplain ? 'Completed' : 'Not Executed'}
            </span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-white/[0.03] p-3">
              <div className="text-slate-400">Execution Time</div>
              <div className="mt-1 font-mono text-base font-bold text-white">
                {baselineExplain?.execution_time_ms != null ? `${baselineExplain.execution_time_ms} ms` : 'Not Executed'}
              </div>
            </div>
            <div className="rounded-xl bg-white/[0.03] p-3">
              <div className="text-slate-400">Planning Time</div>
              <div className="mt-1 font-mono text-base font-bold text-white">
                {baselineExplain?.planning_time_ms != null ? `${baselineExplain.planning_time_ms} ms` : 'Not Executed'}
              </div>
            </div>
            <div className="rounded-xl bg-white/[0.03] p-3">
              <div className="text-slate-400">Shared Hit / Read Blocks</div>
              <div className="mt-1 font-mono text-sm font-bold text-cyan-300">
                {baselineExplain?.shared_hit_blocks != null
                  ? `${baselineExplain.shared_hit_blocks.toLocaleString()} hit / ${(baselineExplain.shared_read_blocks ?? 0).toLocaleString()} read`
                  : 'Not Executed'}
              </div>
            </div>
            <div className="rounded-xl bg-white/[0.03] p-3">
              <div className="text-slate-400">Temp Blocks (Read / Written)</div>
              <div className="mt-1 font-mono text-sm font-bold text-orange-300">
                {baselineExplain?.temp_read_blocks != null
                  ? `${baselineExplain.temp_read_blocks} / ${baselineExplain.temp_written_blocks ?? 0}`
                  : 'Not Executed'}
              </div>
            </div>
          </div>
        </div>

        <div className="glass-card rounded-2xl border-l-4 border-l-cyan-400 p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-cyan-300">C. Optimized Plan (EXPLAIN ANALYZE)</h2>
            <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
              {optimizedExplain ? 'Completed' : 'Not Executed'}
            </span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-white/[0.03] p-3">
              <div className="text-slate-400">Execution Time</div>
              <div className="mt-1 font-mono text-base font-bold text-emerald-300">
                {optimizedExplain?.execution_time_ms != null ? `${optimizedExplain.execution_time_ms} ms` : 'Not Executed'}
              </div>
            </div>
            <div className="rounded-xl bg-white/[0.03] p-3">
              <div className="text-slate-400">Planning Time</div>
              <div className="mt-1 font-mono text-base font-bold text-white">
                {optimizedExplain?.planning_time_ms != null ? `${optimizedExplain.planning_time_ms} ms` : 'Not Executed'}
              </div>
            </div>
            <div className="rounded-xl bg-white/[0.03] p-3">
              <div className="text-slate-400">Shared Hit / Read Blocks</div>
              <div className="mt-1 font-mono text-sm font-bold text-cyan-300">
                {optimizedExplain?.shared_hit_blocks != null
                  ? `${optimizedExplain.shared_hit_blocks.toLocaleString()} hit / ${(optimizedExplain.shared_read_blocks ?? 0).toLocaleString()} read`
                  : 'Not Executed'}
              </div>
            </div>
            <div className="rounded-xl bg-white/[0.03] p-3">
              <div className="text-slate-400">Quiz Index Footprint</div>
              <div className="mt-1 font-mono text-sm font-bold text-purple-300">
                {liveTelemetry ? liveTelemetry.quiz_indexes_size_pretty : 'Unavailable'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION D — CONCURRENCY LAB */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-cyan-300">
            D. Concurrency Lab (10, 25, 50, 100, 150, 200 VUs)
          </h2>
          <div className="flex flex-wrap gap-2">
            {vuStatus.map((s) => (
              <span
                key={s.vus}
                className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] ${
                  s.optimizedStatus === 'Completed'
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                    : s.baselineStatus === 'Completed'
                    ? 'border-orange-400/40 bg-orange-500/15 text-orange-200'
                    : 'border-white/10 bg-white/5 text-slate-400'
                }`}
              >
                {s.vus} VUs: {s.optimizedStatus === 'Completed' ? 'Completed' : s.baselineStatus === 'Completed' ? 'Baseline Done' : 'Not Executed'}
              </span>
            ))}
          </div>
        </div>

        {mergedChart.length === 0 ? (
          <EmptyState
            icon={<Activity className="h-6 w-6" />}
            title="Concurrency Benchmarks: Not Executed"
            description="No k6 benchmark CSV files are present yet. Once baseline and optimized k6 runs complete, real latency, throughput, and error rate charts render automatically."
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="glass-card rounded-2xl p-6">
              <h3 className="mb-3 font-display text-base font-bold text-white">P95 Latency Comparison (ms)</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={mergedChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="vus" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} />
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: 'rgba(255,255,255,0.1)' }} />
                    <Legend />
                    <Bar dataKey="baselineP95" name="Baseline P95 (ms)" fill="#F97316" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="optimizedP95" name="Optimized P95 (ms)" fill="#00F5FF" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card rounded-2xl p-6">
              <h3 className="mb-3 font-display text-base font-bold text-white">Throughput (Requests / sec)</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={mergedChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="vus" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} />
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: 'rgba(255,255,255,0.1)' }} />
                    <Legend />
                    <Line type="monotone" dataKey="baselineRps" name="Baseline RPS" stroke="#F97316" strokeWidth={2.5} />
                    <Line type="monotone" dataKey="optimizedRps" name="Optimized RPS" stroke="#00F5FF" strokeWidth={2.5} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card rounded-2xl p-6 lg:col-span-2">
              <h3 className="mb-3 font-display text-base font-bold text-white">Error Rate (%) Under Concurrency</h3>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={mergedChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="vus" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} />
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: 'rgba(255,255,255,0.1)' }} />
                    <Legend />
                    <Line type="monotone" dataKey="baselineErr" name="Baseline Error %" stroke="#EF4444" strokeWidth={2} />
                    <Line type="monotone" dataKey="optimizedErr" name="Optimized Error %" stroke="#10B981" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* SECTION E — BEFORE VS AFTER SUMMARY */}
      <section className="glass-card overflow-x-auto rounded-2xl p-6">
        <h2 className="mb-4 font-display text-lg font-bold text-orange-300">
          E. Before vs After Quantitative Comparison
        </h2>
        <div className="mb-5 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <div className="text-xs text-slate-400">SQL Execution Speedup</div>
            <div className="mt-1 font-display text-2xl font-bold text-cyan-300">
              {pctDelta(baselineExplain?.execution_time_ms, optimizedExplain?.execution_time_ms, true)}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <div className="text-xs text-slate-400">100-VU P95 Latency Reduction</div>
            <div className="mt-1 font-display text-2xl font-bold text-emerald-300">
              {pctDelta(
                beforeRows.find((r) => r.vus === 100)?.p95_ms,
                afterRows.find((r) => r.vus === 100)?.p95_ms,
                true
              )}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <div className="text-xs text-slate-400">100-VU Throughput Change</div>
            <div className="mt-1 font-display text-2xl font-bold text-orange-300">
              {pctDelta(
                beforeRows.find((r) => r.vus === 100)?.rps,
                afterRows.find((r) => r.vus === 100)?.rps,
                false
              )}
            </div>
          </div>
        </div>

        {labData?.comparisonResults && labData.comparisonResults.length > 0 && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-slate-400">
              <tr>
                <th className="py-2">VUs</th>
                <th className="py-2 text-right">Before Avg</th>
                <th className="py-2 text-right">After Avg</th>
                <th className="py-2 text-right">Before P95</th>
                <th className="py-2 text-right">After P95</th>
                <th className="py-2 text-right">Before P99</th>
                <th className="py-2 text-right">After P99</th>
                <th className="py-2 text-right">P95 Gain</th>
                <th className="py-2 text-right">Before RPS</th>
                <th className="py-2 text-right">After RPS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {labData.comparisonResults.map((row) => (
                <tr key={row.vus}>
                  <td className="py-2 font-mono font-bold text-white">{row.vus}</td>
                  <td className="py-2 text-right text-slate-300">{row.before_avg_ms} ms</td>
                  <td className="py-2 text-right text-cyan-300">{row.after_avg_ms} ms</td>
                  <td className="py-2 text-right text-orange-300">{row.before_p95_ms} ms</td>
                  <td className="py-2 text-right text-emerald-300">{row.after_p95_ms} ms</td>
                  <td className="py-2 text-right text-slate-300">{row.before_p99_ms} ms</td>
                  <td className="py-2 text-right text-cyan-200">{row.after_p99_ms} ms</td>
                  <td className="py-2 text-right font-bold text-emerald-300">{row.p95_improvement_pct}%</td>
                  <td className="py-2 text-right text-slate-300">{row.before_rps}</td>
                  <td className="py-2 text-right text-cyan-300">{row.after_rps}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* SECTION F — RESOURCE & DATABASE MONITORING */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-bold text-cyan-300">F. Resource &amp; Database Monitoring</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              label: 'PostgreSQL CPU Utilization',
              value:
                liveTelemetry?.host_metrics?.cpu_utilization ||
                'Not available through the current monitoring interface.',
              icon: Cpu,
            },
            {
              label: 'Host Memory Usage',
              value:
                liveTelemetry?.host_metrics?.memory_usage ||
                'Not available through the current monitoring interface.',
              icon: Server,
            },
            {
              label: 'Physical Disk I/O',
              value:
                liveTelemetry?.host_metrics?.disk_reads_iops ||
                'Not available through the current monitoring interface.',
              icon: HardDrive,
            },
            {
              label: 'Database Connections',
              value: liveTelemetry?.connections
                ? `${liveTelemetry.connections.active} active / ${liveTelemetry.connections.idle} idle (${liveTelemetry.connections.total} of ${liveTelemetry.connections.max_connections} max)`
                : 'Unavailable',
              icon: Layers,
            },
            {
              label: 'Buffer Cache Hit Ratio',
              value: liveTelemetry?.cache_hit_ratio != null ? `${liveTelemetry.cache_hit_ratio}%` : 'Unavailable',
              icon: Gauge,
            },
            {
              label: 'Total DB & Quiz Indexes Size',
              value: liveTelemetry
                ? `${liveTelemetry.database_size_pretty} total (${liveTelemetry.quiz_indexes_size_pretty} quiz indexes)`
                : 'Unavailable',
              icon: Database,
            },
          ].map((m) => {
            const Icon = m.icon;
            return (
              <div key={m.label} className="glass-card rounded-2xl p-4">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase text-slate-400">
                  <Icon className="h-4 w-4 text-orange-400" /> {m.label}
                </div>
                <div className="mt-2 text-sm font-semibold text-white">{m.value}</div>
              </div>
            );
          })}
        </div>

        {liveTelemetry && (
          <div className="glass-card overflow-x-auto rounded-2xl p-6">
            <h3 className="mb-3 font-display text-base font-bold text-white">
              Live Table &amp; Index Scan Statistics (`pg_stat_user_tables`)
            </h3>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-slate-400">
                <tr>
                  <th className="py-2">Table</th>
                  <th className="py-2 text-right">Est. Rows</th>
                  <th className="py-2 text-right">Seq Scans</th>
                  <th className="py-2 text-right">Idx Scans</th>
                  <th className="py-2 text-right">Total Size</th>
                  <th className="py-2 text-right">Index Size</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {liveTelemetry.tables.map((t) => (
                  <tr key={t.table_name}>
                    <td className="py-2 font-mono font-semibold text-white">{t.table_name}</td>
                    <td className="py-2 text-right text-slate-300">{t.estimated_rows.toLocaleString()}</td>
                    <td className="py-2 text-right text-orange-300">{t.seq_scan.toLocaleString()}</td>
                    <td className="py-2 text-right text-cyan-300">{t.idx_scan.toLocaleString()}</td>
                    <td className="py-2 text-right font-mono text-slate-200">{t.total_size}</td>
                    <td className="py-2 text-right font-mono text-purple-300">{t.index_size}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* SECTION G — TECHNICAL EVIDENCE & EXPORTS */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-bold text-cyan-300">G. Technical Evidence &amp; Exports</h2>

        <div className="glass-card space-y-4 rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-300">
              <strong>Correctness Check:</strong>{' '}
              {correctness
                ? `${correctness.exact_matches}/${correctness.sample_users_checked} users matched (Mismatches: ${correctness.mismatches}, Zero-attempt match: ${String(correctness.zero_attempt_user_matches)})`
                : 'Not Executed'}
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                { key: 'beforeCsv', file: 'before_results.csv', label: 'before_results.csv' },
                { key: 'afterCsv', file: 'after_results.csv', label: 'after_results.csv' },
                { key: 'comparisonCsv', file: 'comparison_results.csv', label: 'comparison_results.csv' },
                { key: 'baselineExplain', file: 'baseline_explain.txt', label: 'baseline_explain.txt' },
                { key: 'optimizedExplain', file: 'optimized_explain.txt', label: 'optimized_explain.txt' },
                { key: 'correctnessJson', file: 'correctness_results.json', label: 'correctness_results.json' },
              ].map((art) => (
                <button
                  key={art.file}
                  type="button"
                  disabled={!avail[art.key]}
                  onClick={() => void handleDownload(art.file)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                    avail[art.key]
                      ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                      : 'cursor-not-allowed border-white/10 bg-white/5 text-slate-500'
                  }`}
                >
                  <Download className="h-3 w-3" /> {art.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <h3 className="mb-2 font-mono text-xs font-bold text-orange-300">Baseline EXPLAIN (ANALYZE, BUFFERS, WAL)</h3>
              <pre className="max-h-72 overflow-auto rounded-xl bg-black/45 p-3 font-mono text-[11px] text-slate-300">
                {baselineExplain?.text_plan || 'Not Executed — capture baseline EXPLAIN ANALYZE before optimization.'}
              </pre>
            </div>
            <div>
              <h3 className="mb-2 font-mono text-xs font-bold text-cyan-300">Optimized EXPLAIN (ANALYZE, BUFFERS, WAL)</h3>
              <pre className="max-h-72 overflow-auto rounded-xl bg-black/45 p-3 font-mono text-[11px] text-slate-300">
                {optimizedExplain?.text_plan || 'Not Executed — run after applying optimization migration 005.'}
              </pre>
            </div>
          </div>
        </div>

        {reportMd && (
          <div className="glass-card rounded-2xl p-6">
            <h3 className="mb-3 flex items-center gap-2 font-display text-base font-bold text-white">
              <FileText className="h-4 w-4 text-cyan-300" /> Technical Assessment Report (`reports/performance_report.md`)
            </h3>
            <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-xl bg-black/40 p-4 font-mono text-xs text-slate-300">
              {reportMd}
            </pre>
          </div>
        )}
      </section>
    </div>
  );
};
