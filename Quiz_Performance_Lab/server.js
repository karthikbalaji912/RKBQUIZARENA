const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT) || 5000;
const HOST = process.env.HOST || '0.0.0.0';

const allowedOrigins = (process.env.CORS_ORIGIN || `http://localhost:${PORT},http://localhost:5173`)
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

function isOriginAllowed(req, origin) {
  if (!origin) return true;
  let parsedOrigin;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    return false;
  }

  // Always allow same-origin browser requests (including crossorigin module scripts & CSS behind reverse proxies like Render)
  const reqHost = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim().toLowerCase();
  if (reqHost && parsedOrigin.host.toLowerCase() === reqHost) {
    return true;
  }

  const renderUrl = (process.env.RENDER_EXTERNAL_URL || '').trim().replace(/\/+$/, '');
  if (renderUrl && parsedOrigin.origin === renderUrl) {
    return true;
  }

  if (allowedOrigins.includes(origin) || allowedOrigins.includes(parsedOrigin.origin)) {
    return true;
  }

  return origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:');
}

app.use(
  cors((req, callback) => {
    const allowed = isOriginAllowed(req, req.headers.origin);
    callback(null, {
      origin: allowed,
      credentials: true,
    });
  })
);
app.use(express.json({ limit: '1mb' }));

const RESULTS_DIR = path.join(__dirname, 'load_testing', 'results');
const REPORTS_DIR = path.join(__dirname, 'reports');
const FRONTEND_DIST = path.join(__dirname, 'frontend', 'dist');

function isSecretSet(val) {
  const clean = (val || '').trim();
  return Boolean(clean && !clean.includes('YOUR_') && !clean.includes('ANON_KEY'));
}

function normalizeDbUrl(raw) {
  let url = (raw || '').trim();
  if (url.startsWith('postgresql:postgresql://')) url = url.slice('postgresql:'.length);
  if (url.startsWith('postgres:postgres://')) url = url.slice('postgres:'.length);
  return url;
}

function getPublicSupabaseEnv() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  const urlOk = isSecretSet(url) && url.startsWith('http');
  const keyOk = isSecretSet(anonKey);
  return {
    supabaseUrl: urlOk ? url : '',
    supabaseAnonKey: keyOk ? anonKey : '',
    configured: urlOk && keyOk,
  };
}

let pgPool = null;
function getPgPool() {
  const dbUrl = normalizeDbUrl(process.env.DATABASE_URL);
  if (!isSecretSet(dbUrl)) return null;
  if (!pgPool) {
    const isLocal = dbUrl.includes('localhost') || dbUrl.includes('127.0.0.1');
    pgPool = new Pool({
      connectionString: dbUrl,
      ssl: isLocal ? false : { rejectUnauthorized: false },
      max: 5,
      idleTimeoutMillis: 15000,
      connectionTimeoutMillis: 8000,
    });
    // Prevent idle Supavisor/TCP disconnects from crashing the Node event loop
    pgPool.on('error', (err) => {
      console.error('[pgPool] Idle client reset:', err?.message || 'connection reset');
    });
  }
  return pgPool;
}

function readJsonSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function readTextSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }
}

function parseCsvSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return [];
    const raw = fs.readFileSync(filePath, 'utf8').trim();
    if (!raw) return [];
    const lines = raw.split(/\r?\n/);
    if (lines.length < 2) return [];
    const headers = lines[0].split(',').map((h) => h.trim());
    return lines
      .slice(1)
      .filter(Boolean)
      .map((line) => {
        const cols = line.split(',');
        const row = {};
        headers.forEach((h, i) => {
          const val = (cols[i] || '').trim();
          const num = Number(val);
          row[h] = val !== '' && !Number.isNaN(num) && h !== 'phase' ? num : val;
        });
        return row;
      });
  } catch {
    return [];
  }
}

function extractK6Stages(summaryJson, phase, stageWindowSec = 80) {
  if (!summaryJson || !summaryJson.metrics) return [];
  const metrics = summaryJson.metrics;
  const rows = [];
  for (const vus of [10, 25, 50, 100, 150, 200]) {
    const durKey = `http_req_duration{vu_level:${vus}}`;
    const failKey = `http_req_failed{vu_level:${vus}}`;
    if (!metrics[durKey] || !metrics[durKey].values) continue;
    const dur = metrics[durKey].values;
    const fail = (metrics[failKey] && metrics[failKey].values) || {};
    const total = Number(dur.count || 0) || Number(fail.passes || 0) + Number(fail.fails || 0);
    const failed = Number(fail.fails || 0);
    rows.push({
      phase,
      vus,
      total_requests: total,
      successful_requests: Math.max(0, total - failed),
      failed_requests: failed,
      error_rate_pct: total > 0 ? Number(((failed / total) * 100).toFixed(3)) : 0,
      rps: stageWindowSec > 0 ? Number((total / stageWindowSec).toFixed(2)) : 0,
      avg_ms: Number((dur.avg || 0).toFixed(2)),
      med_ms: Number((dur.med || 0).toFixed(2)),
      p90_ms: Number((dur['p(90)'] || 0).toFixed(2)),
      p95_ms: Number((dur['p(95)'] || 0).toFixed(2)),
      p99_ms: Number((dur['p(99)'] || 0).toFixed(2)),
      max_ms: Number((dur.max || 0).toFixed(2)),
    });
  }
  return rows;
}

// Verify admin user JWT cleanly via Supabase without exposing secrets
async function requireAdminMiddleware(req, res, next) {
  const pub = getPublicSupabaseEnv();
  if (!pub.configured) {
    return res.status(503).json({ error: 'Authentication service unavailable' });
  }
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Administrator authentication required' });
  }
  try {
    const profileRes = await fetch(`${pub.supabaseUrl}/rest/v1/rpc/get_my_profile`, {
      method: 'POST',
      headers: {
        apikey: pub.supabaseAnonKey,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: '{}',
    });
    if (!profileRes.ok) {
      return res.status(401).json({ error: 'Invalid or expired session' });
    }
    const profile = await profileRes.json();
    if (!profile || profile.role !== 'admin') {
      return res.status(403).json({ error: 'Administrator privileges required' });
    }
    req.adminUser = profile;
    return next();
  } catch {
    return res.status(500).json({ error: 'Unable to verify administrator session' });
  }
}

async function probeAllDiagnostics() {
  const pub = getPublicSupabaseEnv();
  const pool = getPgPool();

  let authReady = { status: 'Pending', ok: false, detail: 'Supabase authentication not configured' };
  let postgresReady = { status: 'Connection Unavailable', ok: false, detail: 'DATABASE_URL not configured' };
  let migrationsState = { status: 'Connection Unavailable', ok: false, detail: 'PostgreSQL connection unavailable' };
  let analyticsReady = { status: 'Pending', ok: false, detail: 'Analytics RPC not verified yet' };
  let restViewOk = false;
  let healthPayload = null;

  // 1. Check Supabase Auth & REST API
  if (pub.configured) {
    const headers = {
      apikey: pub.supabaseAnonKey,
      Authorization: `Bearer ${pub.supabaseAnonKey}`,
      'Content-Type': 'application/json',
    };
    try {
      const [authRes, viewRes, healthRpcRes, telRpcRes] = await Promise.all([
        fetch(`${pub.supabaseUrl}/auth/v1/health`, { headers: { apikey: pub.supabaseAnonKey } }),
        fetch(`${pub.supabaseUrl}/rest/v1/v_subjects?select=id&limit=1`, { headers }),
        fetch(`${pub.supabaseUrl}/rest/v1/rpc/check_database_health`, { method: 'POST', headers, body: '{}' }),
        fetch(`${pub.supabaseUrl}/rest/v1/rpc/get_database_telemetry`, { method: 'POST', headers, body: '{}' }),
      ]);

      authReady = authRes.ok
        ? { status: 'Applied', ok: true, detail: 'Supabase Auth health endpoint responded 200 OK.' }
        : { status: 'Verification Failed', ok: false, detail: `Auth endpoint returned HTTP ${authRes.status}.` };

      restViewOk = viewRes.ok;
      if (healthRpcRes.ok) {
        healthPayload = await healthRpcRes.json();
      }
      analyticsReady = telRpcRes.ok
        ? { status: 'Applied', ok: true, detail: 'Database telemetry and performance RPCs are active.' }
        : { status: 'Pending', ok: false, detail: `Telemetry RPC returned HTTP ${telRpcRes.status}.` };
    } catch {
      authReady = { status: 'Connection Unavailable', ok: false, detail: 'Unable to reach Supabase HTTPS endpoint.' };
    }
  }

  // 2. Independently verify live PostgreSQL connectivity & exact migrations state via DATABASE_URL
  if (pool) {
    try {
      const pgRes = await pool.query(`
        SELECT
          current_database() AS db_name,
          (SELECT count(*)::int FROM information_schema.tables WHERE table_schema = 'quiz' AND table_type = 'BASE TABLE') AS quiz_tables,
          (SELECT count(*)::int FROM information_schema.views WHERE table_schema = 'public' AND table_name IN ('v_subjects','v_chapters','v_categories','v_quizzes','v_leaderboard')) AS public_views,
          (SELECT count(*)::int FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
           WHERE n.nspname = 'public' AND p.proname IN ('check_database_health','get_database_telemetry','get_user_quiz_performance','start_quiz_attempt','submit_quiz_answer','complete_quiz_attempt')) AS core_rpcs,
          (SELECT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'quiz' AND indexname = 'idx_quiz_attempts_user_completed')) AS optimization_applied
      `);
      const row = pgRes.rows[0];
      postgresReady = {
        status: 'Applied',
        ok: true,
        detail: `Direct PostgreSQL connection succeeded (database: ${row.db_name}).`,
      };

      const schemaComplete = row.quiz_tables >= 11 && row.public_views === 5 && row.core_rpcs === 6;
      if (schemaComplete && restViewOk) {
        migrationsState = {
          status: 'Applied',
          ok: true,
          detail: `Verified ${row.quiz_tables} quiz tables, ${row.public_views} public views, and ${row.core_rpcs} core RPCs (optimization migration 005: ${row.optimization_applied ? 'Applied' : 'Pending baseline capture'}).`,
          optimizationApplied: Boolean(row.optimization_applied),
        };
      } else if (schemaComplete && !restViewOk) {
        migrationsState = {
          status: 'Verification Failed',
          ok: false,
          detail: `Tables exist (${row.quiz_tables}) in PostgreSQL, but REST catalog view returned non-200 (check grants/RLS or PostgREST schema reload).`,
          optimizationApplied: Boolean(row.optimization_applied),
        };
      } else {
        migrationsState = {
          status: 'Pending',
          ok: false,
          detail: `Partial schema detected (${row.quiz_tables} tables, ${row.public_views} views, ${row.core_rpcs} RPCs). Run migrations 001–004.`,
          optimizationApplied: Boolean(row.optimization_applied),
        };
      }
    } catch {
      postgresReady = {
        status: 'Verification Failed',
        ok: false,
        detail: 'PostgreSQL connection via DATABASE_URL failed.',
      };
      migrationsState = {
        status: 'Connection Unavailable',
        ok: false,
        detail: 'Cannot inspect schema because PostgreSQL connection failed.',
      };
    }
  } else if (healthPayload?.ok && restViewOk) {
    postgresReady = {
      status: 'Applied',
      ok: true,
      detail: 'Database reachable via Supabase API (set DATABASE_URL for direct CLI benchmarking).',
    };
    migrationsState = {
      status: 'Applied',
      ok: true,
      detail: `Verified ${healthPayload.tables_count} tables via database health RPC.`,
    };
  }

  const benchmarkEnvReady = {
    status: postgresReady.ok && migrationsState.ok && analyticsReady.ok ? 'Applied' : 'Pending',
    ok: postgresReady.ok && migrationsState.ok && analyticsReady.ok,
    detail:
      postgresReady.ok && migrationsState.ok && analyticsReady.ok
        ? 'Direct PostgreSQL and benchmark RPCs are ready.'
        : 'Requires active DATABASE_URL and applied migrations 001–004.',
  };

  return {
    authReady,
    postgresReady,
    migrationsState,
    analyticsReady,
    benchmarkEnvReady,
    healthPayload,
  };
}

async function buildHealthSnapshot() {
  const pub = getPublicSupabaseEnv();
  const pool = getPgPool();
  let dbPing = false;
  if (pool) {
    try {
      await pool.query('SELECT 1');
      dbPing = true;
    } catch {
      dbPing = false;
    }
  }
  const indexExists = fs.existsSync(path.join(FRONTEND_DIST, 'index.html'));
  let assetsCount = 0;
  try {
    const assetsDir = path.join(FRONTEND_DIST, 'assets');
    if (fs.existsSync(assetsDir)) {
      assetsCount = fs.readdirSync(assetsDir).length;
    }
  } catch {
    assetsCount = 0;
  }
  return {
    status: 'ok',
    service: 'quiz-arena',
    port: PORT,
    uptimeSeconds: Math.round(process.uptime()),
    authConfigured: pub.configured,
    databaseConnected: dbPing,
    frontendBuilt: indexExists,
    assetsCount,
    timestamp: new Date().toISOString(),
  };
}

// Render & platform health check registered before static & SPA fallback
app.get('/healthz', async (_req, res) => {
  const health = await buildHealthSnapshot();
  res.status(200).json(health);
});

// Public minimal health endpoint (no internal infra details or secrets)
app.get('/api/health', async (_req, res) => {
  const health = await buildHealthSnapshot();
  res.status(200).json(health);
});

// Safe runtime public config (only public URL + publishable/anon key)
app.get('/api/public-config', (_req, res) => {
  res.json(getPublicSupabaseEnv());
});

// Admin-only detailed Supabase & PostgreSQL verification endpoints
app.get('/api/supabase-status', requireAdminMiddleware, async (_req, res) => {
  const diag = await probeAllDiagnostics();
  res.json(diag);
});

app.get('/api/db-health', requireAdminMiddleware, async (_req, res) => {
  const diag = await probeAllDiagnostics();
  res.json({
    ok: diag.postgresReady.ok && diag.migrationsState.ok,
    ...diag,
  });
});

app.get('/api/performance/lab-data', requireAdminMiddleware, (_req, res) => {
  const dbBench = readJsonSafe(path.join(RESULTS_DIR, 'db_benchmark.json'));
  const baselineSummary = readJsonSafe(path.join(RESULTS_DIR, 'baseline_summary.json'));
  const optimizedSummary = readJsonSafe(path.join(RESULTS_DIR, 'optimized_summary.json'));
  const correctnessFile = readJsonSafe(path.join(REPORTS_DIR, 'correctness_results.json'));
  const resourceFile = readJsonSafe(path.join(REPORTS_DIR, 'resource_metrics.json'));
  const baselineExplainTxt = readTextSafe(path.join(REPORTS_DIR, 'baseline_explain.txt'));
  const optimizedExplainTxt = readTextSafe(path.join(REPORTS_DIR, 'optimized_explain.txt'));

  let beforeCsv = parseCsvSafe(path.join(REPORTS_DIR, 'before_results.csv'));
  let afterCsv = parseCsvSafe(path.join(REPORTS_DIR, 'after_results.csv'));
  const compCsv = parseCsvSafe(path.join(REPORTS_DIR, 'comparison_results.csv'));

  if (beforeCsv.length === 0 && baselineSummary) {
    beforeCsv = extractK6Stages(baselineSummary, 'baseline');
  }
  if (afterCsv.length === 0 && optimizedSummary) {
    afterCsv = extractK6Stages(optimizedSummary, 'optimized');
  }

  const vuStagesStatus = [10, 25, 50, 100, 150, 200].map((vus) => {
    const b = beforeCsv.find((r) => r.vus === vus);
    const a = afterCsv.find((r) => r.vus === vus);
    return {
      vus,
      baselineStatus: b ? 'Completed' : 'Not Executed',
      optimizedStatus: a ? 'Completed' : 'Not Executed',
    };
  });

  const hasMeasuredK6 = beforeCsv.length > 0 || afterCsv.length > 0;
  const hasMeasuredExplain = Boolean(
    (dbBench && (dbBench.baseline || dbBench.optimized)) || baselineExplainTxt || optimizedExplainTxt
  );

  res.json({
    hasMeasuredK6,
    hasMeasuredExplain,
    beforeLoadResults: beforeCsv,
    afterLoadResults: afterCsv,
    comparisonResults: compCsv,
    vuStagesStatus,
    dbBenchmark: dbBench
      ? {
          ...dbBench,
          correctness: dbBench.correctness || correctnessFile,
          telemetry: dbBench.telemetry || resourceFile,
        }
      : correctnessFile || resourceFile || baselineExplainTxt || optimizedExplainTxt
      ? {
          baseline: baselineExplainTxt ? { text_plan: baselineExplainTxt } : undefined,
          optimized: optimizedExplainTxt ? { text_plan: optimizedExplainTxt } : undefined,
          correctness: correctnessFile || undefined,
          telemetry: resourceFile || undefined,
        }
      : null,
    availableArtifacts: {
      baselineSummary: Boolean(baselineSummary),
      optimizedSummary: Boolean(optimizedSummary),
      dbBenchmark: Boolean(dbBench),
      beforeCsv: beforeCsv.length > 0,
      afterCsv: afterCsv.length > 0,
      comparisonCsv: compCsv.length > 0,
      baselineExplain: Boolean(baselineExplainTxt || dbBench?.baseline),
      optimizedExplain: Boolean(optimizedExplainTxt || dbBench?.optimized),
      correctnessJson: Boolean(correctnessFile || dbBench?.correctness),
      resourceMetricsJson: Boolean(resourceFile || dbBench?.telemetry),
    },
  });
});

app.get('/api/performance/report', requireAdminMiddleware, (_req, res) => {
  const reportPath = path.join(REPORTS_DIR, 'performance_report.md');
  const templatePath = path.join(REPORTS_DIR, 'performance_report_template.md');
  const target = fs.existsSync(reportPath) ? reportPath : templatePath;
  if (!fs.existsSync(target)) {
    return res.status(404).json({ error: 'Performance report not found' });
  }
  return res.json({
    filename: path.basename(target),
    markdown: fs.readFileSync(target, 'utf8'),
  });
});

const EXPORT_WHITELIST = {
  'before_results.csv': path.join(REPORTS_DIR, 'before_results.csv'),
  'after_results.csv': path.join(REPORTS_DIR, 'after_results.csv'),
  'comparison_results.csv': path.join(REPORTS_DIR, 'comparison_results.csv'),
  'baseline_explain.txt': path.join(REPORTS_DIR, 'baseline_explain.txt'),
  'optimized_explain.txt': path.join(REPORTS_DIR, 'optimized_explain.txt'),
  'correctness_results.json': path.join(REPORTS_DIR, 'correctness_results.json'),
  'resource_metrics.json': path.join(REPORTS_DIR, 'resource_metrics.json'),
  'db_benchmark.json': path.join(RESULTS_DIR, 'db_benchmark.json'),
};

app.get('/api/performance/export/:filename', requireAdminMiddleware, (req, res) => {
  const filePath = EXPORT_WHITELIST[req.params.filename];
  if (!filePath) {
    return res.status(404).json({ error: 'Unknown export artifact requested' });
  }
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: `${req.params.filename} has not been generated yet` });
  }
  return res.download(filePath, req.params.filename);
});

app.use(
  express.static(FRONTEND_DIST, {
    index: false,
    etag: true,
    lastModified: true,
    setHeaders(res, filePath) {
      if (filePath.includes(`${path.sep}assets${path.sep}`)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    },
  })
);

// Never return index.html for missing static assets (prevents CSS/JS MIME errors)
app.use('/assets', (_req, res) => {
  res.status(404).type('text/plain').send('Asset not found');
});

app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: `API route not found: ${req.method} ${req.path}` });
  }
  if (/\.(?:js|mjs|css|map|png|jpe?g|svg|ico|webp|woff2?|json)$/i.test(req.path)) {
    return res.status(404).type('text/plain').send('Static file not found');
  }
  const indexFile = path.join(FRONTEND_DIST, 'index.html');
  if (!fs.existsSync(indexFile)) {
    return res.status(503).send(
      '<h1>QUIZARENA Frontend Not Built Yet</h1><p>Run <code>npm run build</code> and restart <code>npm start</code>.</p>'
    );
  }
  return res.sendFile(indexFile);
});

app.use((err, req, res, _next) => {
  console.error('[server error]', err?.message || err);
  if (res.headersSent) return;
  if (req.path.startsWith('/api/') || req.path === '/healthz') {
    return res.status(500).json({ error: 'Internal server error' });
  }
  return res.status(500).type('text/plain').send('Internal server error');
});

app.listen(PORT, HOST, () => {
  const pub = getPublicSupabaseEnv();
  const dbReady = isSecretSet(process.env.DATABASE_URL);
  console.log(`QUIZARENA (quiz-arena) running at http://${HOST}:${PORT}`);
  console.log(
    `Health -> Auth: ${pub.configured ? 'Configured' : 'Not Configured'} | Benchmark DB: ${dbReady ? 'Configured' : 'Not Configured'}`
  );
});
