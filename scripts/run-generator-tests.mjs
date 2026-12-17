// The automatic plan drawing is switched off in the release (src/app/features.js). Its browser tests still run, here:
// a single-file build with it on, in a temp folder, and the browser suite against it with HP_GENERATOR=1 (tests that
// need it on run; the others run too, on the generator build). Cross-platform stand-in for
//   node build/build.mjs --generator --out <tmp>/home-planner.html && HP_DIST=<that> HP_GENERATOR=1 node --test ….
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hp-gen-')); const out = path.join(dir, 'home-planner.html');
try {
  const b = spawnSync(process.execPath, ['build/build.mjs', '--generator', '--out', out], { stdio: 'inherit' });
  if (b.status !== 0) process.exit(b.status ?? 1);
  const files = process.argv.slice(2); // default: the whole browser suite
  const r = spawnSync(process.execPath, ['--test', '--test-concurrency=1', ...(files.length ? files : ['tests/build/**/*.test.js'])], { stdio: 'inherit', env: { ...process.env, HP_DIST: out, HP_GENERATOR: '1' } });
  process.exitCode = r.status ?? 1;
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
