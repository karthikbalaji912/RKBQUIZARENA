#!/usr/bin/env node
/**
 * Safe non-recursive dependency installer for Quiz_Performance_Lab and frontend/.
 * Clears inherited npm lifecycle/prefix env vars so nested installs never recurse,
 * and preserves devDependencies (typescript, vite, @types/*) even when NODE_ENV=production.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

if (process.env.QUIZARENA_SUBINSTALL === '1') {
  process.exit(0);
}

const args = new Set(process.argv.slice(2));
const frontendOnly = args.has('--frontend-only');
const ensureFrontend = args.has('--ensure-frontend');

const labRoot = path.resolve(__dirname, '..');
const frontendRoot = path.join(labRoot, 'frontend');
const tscBin = path.join(
  frontendRoot,
  'node_modules',
  '.bin',
  process.platform === 'win32' ? 'tsc.cmd' : 'tsc'
);

if (ensureFrontend && fs.existsSync(tscBin)) {
  process.exit(0);
}

function cleanEnv() {
  const env = { ...process.env };
  for (const k of Object.keys(env)) {
    const low = k.toLowerCase();
    if (low.startsWith('npm_') || low === 'init_cwd' || low === 'node_env') {
      delete env[k];
    }
  }
  env.QUIZARENA_SUBINSTALL = '1';
  env.NPM_CONFIG_PRODUCTION = 'false';
  return env;
}

function runNpmInstall(targetDir, label) {
  console.log(`[quiz-arena] Installing ${label} dependencies in ${targetDir}...`);
  const isWin = process.platform === 'win32';
  const result = isWin
    ? spawnSync('cmd.exe', ['/d', '/s', '/c', 'npm', 'install', '--include=dev', '--no-audit', '--no-fund'], {
        cwd: targetDir,
        env: cleanEnv(),
        stdio: 'inherit',
      })
    : spawnSync('npm', ['install', '--include=dev', '--no-audit', '--no-fund'], {
        cwd: targetDir,
        env: cleanEnv(),
        stdio: 'inherit',
      });
  if (result.error) {
    console.error(`[quiz-arena] Failed to launch npm in ${label}:`, result.error.message);
    process.exit(1);
  }
  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
}

if (!frontendOnly && !ensureFrontend) {
  runNpmInstall(labRoot, 'backend/root');
}

if (fs.existsSync(path.join(frontendRoot, 'package.json'))) {
  runNpmInstall(frontendRoot, 'frontend');
}
