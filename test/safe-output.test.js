import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { scanContent, scanPath } from '../src/index.js';

const CLI = fileURLToPath(new URL('../bin/cli.js', import.meta.url));
// Joined from parts so secret scanners do not flag this file.
const AWS = 'AK' + 'IA' + 'QWERTYUIOPASDFGH';
const STRIPE = 'sk_' + 'live_' + 'FAKE'.repeat(25);

function project(t, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'env-leak-guard-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(dir, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
  return dir;
}

function cli(...args) {
  const r = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout + r.stderr };
}

test('the CLI never prints a detected secret', (t) => {
  const r = cli(project(t, { 'a.js': `const k = "${AWS}";` }));
  assert.equal(r.code, 1);
  assert.match(r.out, /AKIA\.\.\.DFGH/);
  assert.ok(!r.out.includes(AWS), r.out);
});

test('preview masks every secret on the line and keeps the rest', () => {
  const findings = scanContent(`  aws("${AWS}"); db("postgres://app:hunter2pass@db.example.com:5432/shop");`);
  assert.equal(findings.length, 2);
  for (const f of findings) {
    assert.equal(f.preview, 'aws("AKIA...DFGH"); db("postgres:****@db.example.com:5432/shop");');
  }
});

test('preview hides the tail of a token longer than its rule matches', () => {
  const [f] = scanContent(`const s = '${STRIPE}';`);
  assert.equal(f.preview, "const s = 'sk_live_...KEFA';");
});

test('preview hides private key material that follows the header on one line', () => {
  const [f] = scanContent('KEY="-----BEGIN PRIVATE KEY-----\\nMIIEvSECRETBODY\\n-----END PRIVATE KEY-----"');
  assert.ok(!f.preview.includes('SECRETBODY'), f.preview);
  assert.equal(f.preview, 'KEY="-----BEGIN PRIVATE KEY----- [REDACTED]');
});

test('a path that does not exist is an error, not a clean scan', async (t) => {
  const missing = path.join(project(t, {}), 'dsit');
  await assert.rejects(scanPath(missing), /Path not found: .*dsit/);
  const r = cli(missing);
  assert.equal(r.code, 2);
  assert.match(r.out, /Path not found/);
  assert.doesNotMatch(r.out, /Clean scan/);
});

test('files over the size limit are reported as skipped', async (t) => {
  const dir = project(t, { 'big.js': 'x'.repeat(2 * 1024 * 1024 + 1), 'ok.js': 'let a;' });
  const skipped = [];
  assert.deepEqual(await scanPath(dir, { onSkip: (s) => skipped.push(s) }), []);
  assert.deepEqual(skipped, [{ file: path.join(dir, 'big.js'), reason: 'too-large' }]);
  const r = cli(dir);
  assert.equal(r.code, 0);
  assert.match(r.out, /Not scanned \(too large\): .*big\.js/);
});

test('.next/cache is ignored but other cache folders are scanned', async (t) => {
  const line = `const k = "${AWS}";`;
  const dir = project(t, { '.next/cache/a.js': line, 'cache/b.js': line, '.next/static/c.js': line });
  const files = (await scanPath(dir)).map((f) => path.relative(dir, f.file).replaceAll('\\', '/')).sort();
  assert.deepEqual(files, ['.next/static/c.js', 'cache/b.js']);
});
