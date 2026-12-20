// QUIZARENA — k6 Staged Concurrency Test (Baseline & Shared Engine)
// Runs staged ramp-up -> >=60s sustained load -> ramp-down across 10, 25, 50, 100, 150, 200 VUs.
// Usage:
//   k6 run -e PHASE=baseline -e SUPABASE_URL=... -e SUPABASE_ANON_KEY=... -e SUPABASE_BEARER_TOKEN=... -e TEST_USER_IDS=... load_testing/k6_baseline.js

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Trend } from 'k6/metrics';

const phase = (__ENV.PHASE || 'baseline').toLowerCase();
const baseUrl = __ENV.SUPABASE_URL;
const apiKey = __ENV.SUPABASE_ANON_KEY;

let fileAccounts = [];
try {
  fileAccounts = JSON.parse(open('./results/test_accounts.json'));
} catch (_) {
  fileAccounts = [];
}

const defaultBearer = __ENV.SUPABASE_BEARER_TOKEN || '';
const envTokens = (__ENV.TEST_BEARER_TOKENS || defaultBearer)
  .split(',')
  .map((x) => x.trim())
  .filter(Boolean);
const envUserIds = (__ENV.TEST_USER_IDS || '')
  .split(',')
  .map((x) => x.trim())
  .filter(Boolean);

const bearerTokens =
  envTokens.length > 0 ? envTokens : fileAccounts.map((a) => a.access_token).filter(Boolean);
const userIds =
  envUserIds.length > 0 ? envUserIds : fileAccounts.map((a) => a.user_id).filter(Boolean);

const vuLevels = (__ENV.VU_LEVELS || '10,25,50,100,150,200')
  .split(',')
  .map((n) => parseInt(n.trim(), 10))
  .filter((n) => Number.isFinite(n) && n > 0);

const rampUp = __ENV.RAMP_UP || '10s';
const sustain = __ENV.SUSTAIN_DURATION || '60s';
const rampDown = __ENV.RAMP_DOWN || '10s';
const stageGapSec = parseInt(__ENV.STAGE_GAP_SECONDS || '85', 10);

if (!baseUrl || !apiKey || bearerTokens.length === 0 || userIds.length === 0) {
  throw new Error(
    'Set SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_BEARER_TOKEN (or TEST_BEARER_TOKENS), and TEST_USER_IDS'
  );
}

const rpcSuccess = new Counter('quiz_rpc_success');
const rpcFailures = new Counter('quiz_rpc_failures');
const httpErrors = new Counter('quiz_http_errors');
const dbErrors = new Counter('quiz_db_errors');
const timeouts = new Counter('quiz_timeouts');
const connectionFailures = new Counter('quiz_connection_failures');
const rpcLatency = new Trend('quiz_rpc_latency', true);

const scenarios = {};
const thresholds = {
  http_req_failed: ['rate<0.10'],
  http_req_duration: ['p(95)<5000'],
};

vuLevels.forEach((vus, idx) => {
  scenarios[`vu_${vus}`] = {
    executor: 'ramping-vus',
    startVUs: 0,
    startTime: `${idx * stageGapSec}s`,
    stages: [
      { duration: rampUp, target: vus },
      { duration: sustain, target: vus },
      { duration: rampDown, target: 0 },
    ],
    gracefulRampDown: '5s',
    tags: { vu_level: String(vus), phase },
  };
  thresholds[`http_req_duration{vu_level:${vus}}`] = ['p(95)<10000'];
  thresholds[`http_req_failed{vu_level:${vus}}`] = ['rate<1'];
  thresholds[`quiz_rpc_success{vu_level:${vus}}`] = ['count>=0'];
  thresholds[`quiz_rpc_failures{vu_level:${vus}}`] = ['count>=0'];
  thresholds[`quiz_http_errors{vu_level:${vus}}`] = ['count>=0'];
  thresholds[`quiz_db_errors{vu_level:${vus}}`] = ['count>=0'];
  thresholds[`quiz_timeouts{vu_level:${vus}}`] = ['count>=0'];
  thresholds[`quiz_connection_failures{vu_level:${vus}}`] = ['count>=0'];
});

export const options = {
  scenarios,
  thresholds,
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)', 'count'],
};

export default function () {
  const idx = (__VU + __ITER) % userIds.length;
  const userId = userIds[idx];
  const bearer = bearerTokens[idx % bearerTokens.length];
  const url = `${baseUrl}/rest/v1/rpc/get_user_quiz_performance`;

  const response = http.post(url, JSON.stringify({ p_user_id: userId }), {
    headers: {
      'Content-Type': 'application/json',
      apikey: apiKey,
      Authorization: `Bearer ${bearer}`,
    },
    timeout: '20s',
    tags: { endpoint: 'get_user_quiz_performance', phase },
  });

  rpcLatency.add(response.timings.duration);

  if (response.status === 0) {
    if (response.error_code === 1050) {
      timeouts.add(1);
    } else {
      connectionFailures.add(1);
    }
  } else if (response.status >= 400) {
    httpErrors.add(1);
    if (response.status >= 500 || (response.body && response.body.includes('P0'))) {
      dbErrors.add(1);
    }
  }

  const ok = check(response, {
    'status 200': (r) => r.status === 200,
    'valid analytics JSON': (r) => Boolean(r.body && r.body.includes('"overall"') && r.body.includes('"difficulties"')),
  });

  if (ok) {
    rpcSuccess.add(1);
  } else {
    rpcFailures.add(1);
  }

  sleep(0.2);
}

export function handleSummary(data) {
  return {
    [`load_testing/results/${phase}_summary.json`]: JSON.stringify(data, null, 2),
  };
}
