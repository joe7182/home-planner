// docs/to-verify.md and docs/assumptions.md are generated from the registry and the data tables; they must be current
// (standing rule: keep the verify list generated and current every phase). Fix: `node scripts/list-verify.mjs`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT } from '../helpers.js';

test('generated docs are current', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hp-docs-'));
  try {
    execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'list-verify.mjs')], { env: { ...process.env, HP_DOCS_OUT: dir } });
    for (const f of ['to-verify.md', 'assumptions.md']) {
      assert.equal(fs.readFileSync(path.join(dir, f), 'utf8'), fs.readFileSync(path.join(ROOT, 'docs', f), 'utf8'), `docs/${f} is out of date: run node scripts/list-verify.mjs`);
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
