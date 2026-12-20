const { spawn } = require('child_process');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

const serverProc = spawn(process.execPath, [path.join(rootDir, 'server.js')], {
  cwd: rootDir,
  stdio: 'inherit',
});

const viteProc = spawn(npmCmd, ['--prefix', 'frontend', 'run', 'dev'], {
  cwd: rootDir,
  stdio: 'inherit',
  shell: isWin,
});

function shutdown(code = 0) {
  if (!serverProc.killed) serverProc.kill();
  if (!viteProc.killed) viteProc.kill();
  process.exit(code);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
serverProc.on('exit', (code) => {
  if (code && code !== 0) shutdown(code);
});
viteProc.on('exit', (code) => {
  if (code && code !== 0) shutdown(code);
});
