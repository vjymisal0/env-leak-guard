# env-leak-guard

> Blazing fast zero-dependency scanner to detect leaked API keys, credentials, tokens, and database secrets in source code and build outputs (`dist/`, `.next/`).

[![npm version](https://img.shields.io/npm/v/env-leak-guard.svg)](https://www.npmjs.com/package/env-leak-guard)
[![npm downloads](https://img.shields.io/npm/dm/env-leak-guard.svg)](https://www.npmjs.com/package/env-leak-guard)
[![CI](https://github.com/vjymisal0/env-leak-guard/actions/workflows/ci.yml/badge.svg)](https://github.com/vjymisal0/env-leak-guard/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

## Why env-leak-guard?

Traditional secret scanners (like Gitleaks or TruffleHog) require heavy external binaries or Docker containers. `env-leak-guard` is:
- **Zero dependencies** (< 15KB total footprint).
- **Fast**: Scans entire directories and build bundles in milliseconds.
- **Pre-commit and CI/CD friendly**: Exits with code 1 when it finds a leak, and 2 when it cannot scan the path.
- **Safe output**: Detected secrets are masked in everything it prints, including the source line.

## Detects Out of the Box:
- **OpenAI API keys** (`sk-proj-...`, `sk-...`)
- **Anthropic Claude API keys** (`sk-ant-...`)
- **AWS Access Keys & Secret Keys** (`AKIA...`)
- **Stripe Secret Keys** (`sk_live_...`, `rk_live_...`)
- **GitHub Personal Access Tokens** (`ghp_...`, `gho_...`)
- **Slack Tokens & Webhooks** (`xoxb-...`)
- **Private Keys** (RSA, EC, OpenSSH)
- **Database Connection URIs** with passwords (`postgres://...`, `mongodb://...`, `mysql://...`)
- **Exposed JWT tokens**

## Installation & CLI Usage

Run directly via `npx`:

```bash
# Scan current repository or directory
npx env-leak-guard .

# Scan frontend build outputs before deployment
npx env-leak-guard dist/

# Scan several paths
npx env-leak-guard src dist
```

`node_modules`, `coverage`, `.git` and similar folders inside a project are ignored. To scan one of them, name it.

Or install globally:

```bash
npm install -g env-leak-guard
env-leak-guard .
```

Files over 2 MB are not scanned. The command lists each one it skips.

### Pre-commit Hook Integration (Husky)

Add to `.husky/pre-commit`:

```bash
npx env-leak-guard .
```

## Programmatic API

```javascript
import { scanContent, scanPath } from 'env-leak-guard';

// Scan file or directory
const findings = await scanPath('./build');
console.log(findings);

// Raise the 2 MB limit, and see which files were not scanned
await scanPath('./build', {
  maxFileSize: 10 * 1024 * 1024,
  onSkip: ({ file, reason }) => console.warn(`${reason}: ${file}`),
});

// Or scan a raw string
const results = scanContent('const token = "sk-proj-xyz123...";');
if (results.length > 0) {
  console.error('Leak found:', results[0].maskedMatch);
}
```

## License

MIT

## Support

[Sponsor this project on GitHub](https://github.com/sponsors/vjymisal0) or [buy me a coffee](https://buymeacoffee.com/vjymisal0).
