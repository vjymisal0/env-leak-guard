import fs from 'node:fs';
import path from 'node:path';
import { SECRET_RULES } from './rules.js';
const DEFAULT_IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  '.svn',
  '.hg',
  'coverage',
  '.turbo'
]);

const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.ico', '.webp', '.svgz',
  '.woff', '.woff2', '.ttf', '.eot', '.otf',
  '.pdf', '.zip', '.tar', '.gz', '.7z', '.rar',
  '.exe', '.dll', '.dylib', '.so', '.wasm'
]);

// Replaces every secret on a line with its masked form, whichever rule found it.
function maskLine(lineText, matches) {
  let out = '';
  let cursor = 0;
  for (const { start, end, masked } of [...matches].sort((a, b) => a.start - b.start)) {
    if (start >= cursor) out += lineText.slice(cursor, start) + masked;
    cursor = Math.max(cursor, end);
    // A token can be longer than its rule matches. Hide the rest of it too.
    while (cursor < lineText.length && /[\w+/=-]/.test(lineText[cursor])) cursor++;
  }
  return out + lineText.slice(cursor);
}

/**
 * Scans a string content for exposed secrets.
 */
export function scanContent(content, filePath = 'inline', customRules = SECRET_RULES) {
  const findings = [];
  const lines = content.split(/\r?\n/);

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const lineText = lines[lineIdx];
    const lineFindings = [];
    const matches = [];

    for (const rule of customRules) {
      rule.regex.lastIndex = 0;
      let match;
      while ((match = rule.regex.exec(lineText)) !== null) {
        const fullMatch = match[0];
        const masked = rule.mask(fullMatch);
        matches.push({ start: match.index, end: match.index + fullMatch.length, masked });
        lineFindings.push({
          ruleId: rule.id,
          ruleName: rule.name,
          category: rule.category,
          severity: rule.severity,
          file: filePath,
          line: lineIdx + 1,
          column: match.index + 1,
          maskedMatch: masked
        });
      }
    }

    if (lineFindings.length > 0) {
      const preview = maskLine(lineText, matches).trim();
      for (const finding of lineFindings) findings.push({ ...finding, preview });
    }
  }

  return findings;
}

/**
 * Recursively scans files in a directory or a single file.
 * Rejects if `targetPath` does not exist.
 */
export async function scanPath(targetPath, options = {}) {
  const maxBytes = options.maxFileSize ?? 2 * 1024 * 1024; // 2MB
  const rules = options.customRules ?? SECRET_RULES;
  const ignorePatterns = options.ignoreFiles ?? [];
  const onSkip = options.onSkip ?? (() => {});
  const root = path.resolve(targetPath);

  const findings = [];

  async function walk(current) {
    let stat;
    try {
      stat = await fs.promises.stat(current);
    } catch (err) {
      if (current === root) {
        throw new Error(err.code === 'ENOENT' ? `Path not found: ${root}` : `Cannot read ${root}: ${err.message}`);
      }
      onSkip({ file: current, reason: 'unreadable' });
      return;
    }

    if (stat.isDirectory()) {
      // The ignore list is for folders found on the way, not for the one the caller named.
      if (current !== root) {
        const base = path.basename(current);
        if (DEFAULT_IGNORED_DIRS.has(base)) return;
        if (base === 'cache' && path.basename(path.dirname(current)) === '.next') return;
      }

      const entries = await fs.promises.readdir(current);
      for (const entry of entries) {
        await walk(path.join(current, entry));
      }
    } else if (stat.isFile()) {
      const ext = path.extname(current).toLowerCase();
      if (BINARY_EXTENSIONS.has(ext)) return;

      if (ignorePatterns.some((pattern) => current.includes(pattern))) {
        return;
      }

      if (stat.size > maxBytes) {
        onSkip({ file: current, reason: 'too-large' });
        return;
      }

      let content;
      try {
        content = await fs.promises.readFile(current, 'utf8');
      } catch {
        onSkip({ file: current, reason: 'unreadable' });
        return;
      }
      for (const finding of scanContent(content, current, rules)) findings.push(finding);
    }
  }

  await walk(root);
  return findings;
}

export { SECRET_RULES };
