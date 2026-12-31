import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { scanPath } from '../src/index.js';

const CLI = fileURLToPath(new URL('../bin/cli.js', import.meta.url));
const { version } = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
// Joined from parts so secret scanners do not flag this file.
const LEAK = `const k = "${'AK' + 'IA' + 'QWERTYUIOPASDFGH'}";`;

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

function cli(cwd, ...args) {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8' });
  return { code: r.status, out: r.stdout + r.stderr };
}

test('every path on the command line is scanned', (t) => {
  const dir = project(t, { 'src/a.js': 'let a;', 'dist/b.js': LEAK });
  const r = cli(dir, 'src', 'dist');
  assert.equal(r.code, 1);
  assert.match(r.out, /b\.js:1/);
});

test('a leak in overlapping paths is reported once', (t) => {
  const r = cli(project(t, { 'src/a.js': LEAK }), '.', 'src');
  assert.equal(r.code, 1);
  assert.match(r.out, /FOUND 1 /);
});

test('a missing path is an error, and leaks in the other paths are still shown', (t) => {
  const r = cli(project(t, { 'src/a.js': LEAK }), 'missing', 'src');
  assert.equal(r.code, 2);
  assert.match(r.out, /Path not found: .*missing/);
  assert.match(r.out, /FOUND 1 /);
});

test('--help and --version print and exit with 0', (t) => {
  const dir = project(t, {});
  for (const flag of ['--help', '-h']) {
    const r = cli(dir, flag);
    assert.equal(r.code, 0);
    assert.match(r.out, /Usage: env-leak-guard/);
  }
  for (const flag of ['--version', '-v']) assert.deepEqual(cli(dir, flag), { code: 0, out: `${version}\n` });
});

test('an unknown option is an error', (t) => {
  const r = cli(project(t, {}), '--json');
  assert.equal(r.code, 2);
  assert.match(r.out, /Unknown option: --json/);
});

test('a path that starts with a dash can follow --', (t) => {
  const r = cli(project(t, { '-odd/a.js': LEAK }), '--', '-odd');
  assert.equal(r.code, 1);
});

test('a folder that is ignored inside a project is scanned when it is named', async (t) => {
  const dir = project(t, { 'coverage/a.js': LEAK, 'coverage/node_modules/b.js': LEAK });
  assert.deepEqual(await scanPath(dir), []);
  const files = (await scanPath(path.join(dir, 'coverage'))).map((f) => path.basename(f.file));
  assert.deepEqual(files, ['a.js']);
});
