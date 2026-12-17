// Runs the whole browser suite against the web app build (dist/site/, served on 127.0.0.1 with its service worker)
// instead of the single file: the same tests, the other output. Cross-platform stand-in for HP_SITE=1 node --test ….
import { spawnSync } from 'node:child_process';
const r = spawnSync(process.execPath, ['--test', '--test-concurrency=1', 'tests/build/**/*.test.js'], { stdio: 'inherit', env: { ...process.env, HP_SITE: '1' } });
process.exit(r.status ?? 1);
