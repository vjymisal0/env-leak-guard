#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { scanPath } from '../src/index.js';

const HELP = `Usage: env-leak-guard [path ...]

Scans files and folders for exposed secrets. The default path is the current folder.

Options:
  -h, --help     Show this help
  -v, --version  Show the version
  --             Treat everything after this as a path

Exit codes: 0 no secrets found, 1 secrets found, 2 a path could not be scanned.`;

const targets = [];
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === '--') {
    targets.push(...args.slice(i + 1));
    break;
  }
  if (arg === '-h' || arg === '--help') {
    console.log(HELP);
    process.exit(0);
  }
  if (arg === '-v' || arg === '--version') {
    console.log(JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
    process.exit(0);
  }
  if (arg.startsWith('-')) {
    console.error(`Unknown option: ${arg}\n\n${HELP}`);
    process.exit(2);
  }
  targets.push(arg);
}
if (targets.length === 0) targets.push('.');

// Maps, because the same file can be reached through two of the paths.
const findings = new Map();
const skipped = new Map();
const errors = [];

for (const target of targets) {
  console.log(`🔍 Scanning for exposed secrets in: ${path.resolve(target)}`);
  try {
    for (const f of await scanPath(target, { onSkip: (s) => skipped.set(s.file, s) })) {
      findings.set(`${f.file}:${f.line}:${f.column}:${f.ruleName}`, f);
    }
  } catch (err) {
    errors.push(err.message);
  }
}

for (const s of skipped.values()) {
  console.error(`⚠️ Not scanned (${s.reason === 'too-large' ? 'too large' : 'unreadable'}): ${s.file}`);
}

if (findings.size > 0) {
  console.error(`\n🚨 FOUND ${findings.size} POTENTIAL SECRET LEAK(S):\n`);
  for (const f of findings.values()) {
    const severityTag =
      f.severity === 'critical' ? '🔴 [CRITICAL]' : f.severity === 'high' ? '🟠 [HIGH]' : '🟡 [WARN]';

    console.error(`${severityTag} ${f.ruleName}`);
    console.error(`  Location: ${f.file}:${f.line}:${f.column}`);
    console.error(`  Secret:   ${f.maskedMatch}`);
    console.error(`  Snippet:  ${f.preview.slice(0, 100)}...\n`);
  }
} else if (errors.length === 0) {
  console.log('✅ No exposed secrets detected! ' + (skipped.size ? `${skipped.size} file(s) not scanned.` : 'Clean scan.'));
}

for (const message of errors) console.error(`Scan error: ${message}`);

process.exitCode = errors.length > 0 ? 2 : findings.size > 0 ? 1 : 0;
