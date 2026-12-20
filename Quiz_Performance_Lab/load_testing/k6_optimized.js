// QUIZARENA — k6 Staged Concurrency Test (Optimized Phase)
// Uses identical scenarios, stages, headers, payloads, and thresholds as k6_baseline.js.
export { options, default } from './k6_baseline.js';

export function handleSummary(data) {
  const phase = (__ENV.PHASE || 'optimized').toLowerCase();
  return {
    [`load_testing/results/${phase}_summary.json`]: JSON.stringify(data, null, 2),
  };
}
