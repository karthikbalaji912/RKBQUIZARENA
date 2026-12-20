// Backwards-compatible wrapper preserving starter script entrypoint.
// Runs per-stage tagged concurrency test and writes to load_testing/results/latest_summary.json.
export { options, default } from './k6_baseline.js';

export function handleSummary(data) {
  const phase = (__ENV.PHASE || 'latest').toLowerCase();
  return {
    [`load_testing/results/${phase}_summary.json`]: JSON.stringify(data, null, 2),
  };
}
