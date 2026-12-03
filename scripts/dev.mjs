import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function getLatestMtimeMs(targetPath) {
  if (!fs.existsSync(targetPath)) return 0;
  const stat = fs.statSync(targetPath);
  if (!stat.isDirectory()) return stat.mtimeMs;

  let latest = stat.mtimeMs;
  for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.next') continue;
    const full = path.join(targetPath, entry.name);
    const childMtime = entry.isDirectory() ? getLatestMtimeMs(full) : fs.statSync(full).mtimeMs;
    if (childMtime > latest) latest = childMtime;
  }
  return latest;
}

function isProductionBuildCurrent(rootDir) {
  const buildIdPath = path.join(rootDir, '.next', 'BUILD_ID');
  if (!fs.existsSync(buildIdPath)) return false;

  const buildMtime = fs.statSync(buildIdPath).mtimeMs;
  const srcMtime = Math.max(
    getLatestMtimeMs(path.join(rootDir, 'src')),
    getLatestMtimeMs(path.join(rootDir, 'next.config.ts')),
    getLatestMtimeMs(path.join(rootDir, 'package.json'))
  );
  return buildMtime >= srcMtime;
}

const rootDir = process.cwd();
const nextBin = path.resolve(rootDir, 'node_modules', '.bin', 'next');
const forceDev = process.env.FORCE_NEXT_DEV === '1';

if (!forceDev && !isProductionBuildCurrent(rootDir)) {
  const buildResult = spawnSync(nextBin, ['build', '--webpack'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_ENV: 'production',
    },
  });

  if (buildResult.status !== 0) {
    console.error('[dev.mjs] Production build failed, falling back to next dev.');
  }
}

const useProd = !forceDev && fs.existsSync(path.join(rootDir, '.next', 'BUILD_ID'));
const mode = useProd ? 'start' : 'dev';

const child = spawn(nextBin, [mode, '-p', '3000', '-H', '0.0.0.0'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    NODE_ENV: useProd ? 'production' : process.env.NODE_ENV || 'development',
    PORT: '3000',
  },
});

const forwardSignal = (signal) => {
  if (!child.killed) {
    child.kill(signal);
  }
};

process.on('SIGINT', () => forwardSignal('SIGINT'));
process.on('SIGTERM', () => forwardSignal('SIGTERM'));

child.on('exit', (code) => {
  process.exit(code ?? 0);
});
