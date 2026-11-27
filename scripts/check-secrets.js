#!/usr/bin/env node
/**
 * patch-security-baseline: looks for secrets where they must never be. Run from D:\LEAP-MARKETPLACE:   node scripts/check-secrets.js
 *  1. Files that git would upload (git ls-files, or every file when git is not there): private keys, cloud / payment keys, a Firebase
 *     service account, .env files, passwords written into code.
 *  2. The websites and the app (what every visitor downloads): any secret-looking value, and NEXT_PUBLIC_ / VITE_ settings whose name says
 *     SECRET, PASSWORD, PRIVATE or TOKEN (those are sent to every browser).
 *  3. .gitignore: .env, private-uploads, uploads, *.pem, backups must be listed.
 * Prints what it found (never the secret itself, only where) and ends with "No secrets found" or the list. Changes nothing.
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const root = process.cwd();

const SKIP_DIRS = new Set(['node_modules', '.git', '.next', 'dist', 'build', '.dart_tool', '.gradle', 'Pods', '.idea', 'coverage', 'private-uploads', 'uploads']);
const TEXT = /\.(js|jsx|ts|tsx|mjs|cjs|json|dart|yaml|yml|env|ps1|sh|md|txt|sql|xml|plist|gradle|kts|properties|html|cfg|ini|toml)$|^\.env/i;
function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    if (SKIP_DIRS.has(name) || name.includes('.before-')) continue;
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) walk(p, out); else if (TEXT.test(name) && st.size < 2_000_000) out.push(path.relative(root, p));
  }
  return out;
}
let files;
let viaGit = false;
try { files = execSync('git ls-files', { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split(/\r?\n/).filter(Boolean); viaGit = true; } catch { files = walk(root); }
files = files.filter((f) => !f.includes('node_modules') && !f.includes('.before-') && TEXT.test(path.basename(f)));

const RULES = [
  ['a private key', /-----BEGIN (RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----/],
  ['a Firebase / Google service account', /"type"\s*:\s*"service_account"/],
  ['an AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
  ['a Stripe secret key', /\b(sk|rk)_(live|test)_[0-9a-zA-Z]{16,}/],
  ['a GitHub token', /\bgh[pousr]_[A-Za-z0-9]{30,}/],
  ['a Slack token', /\bxox[abpr]-[A-Za-z0-9-]{10,}/],
  ['a password or secret written in', /\b(password|passwd|secret|api[_-]?key|private[_-]?key|client[_-]?secret|access[_-]?token)\b\s*[:=]\s*['"][^'"\s]{12,}['"]/i],
];
const ALLOW = /(change-me|dev-only|example|placeholder|your[_-]|xxxx|<[^>]+>|\$\{|process\.env|test-secret|dummy)/i;
const FRONTEND = /^apps[\\/](web-storefront|admin-dashboard|supplier-portal|hub-portal|mobile)[\\/]/;
const found = [];
for (const f of files) {
  const base = path.basename(f);
  if (/^\.env(\..*)?$/.test(base) && !/\.example$/.test(base)) { found.push(`${f}: an .env file${viaGit ? ' is tracked by git (remove it: git rm --cached "' + f + '")' : ''}`); continue; }
  let text; try { text = fs.readFileSync(path.join(root, f), 'utf8'); } catch { continue; }
  const lines = text.split(/\r?\n/);
  lines.forEach((line, i) => {
    for (const [what, re] of RULES) {
      const m = re.exec(line);
      if (m && !ALLOW.test(line) && !/\.test\.|test[\\/]/.test(f)) found.push(`${f}:${i + 1}: ${what}${FRONTEND.test(f) ? ' (in a website / the app: every visitor can read it)' : ''}`);
    }
    const pub = /\b(NEXT_PUBLIC_|VITE_)[A-Z0-9_]*(SECRET|PASSWORD|PRIVATE|TOKEN)[A-Z0-9_]*/.exec(line);
    if (pub) found.push(`${f}:${i + 1}: ${pub[0]} -- a public setting (sent to every browser) must never hold a secret`);
  });
}
const gi = path.join(root, '.gitignore');
const ignore = fs.existsSync(gi) ? fs.readFileSync(gi, 'utf8') : '';
for (const need of ['.env', 'private-uploads', 'uploads', '*.pem', 'backups']) {
  // patch-gitignore-paths: a path ending with the name counts too (/services/api/uploads/): a bare "uploads" would also hide code folders
  if (!ignore.split(/\r?\n/).some((l) => { const x = l.trim().replace(/^\//, '').replace(/\/$/, ''); const n = need.replace(/\/$/, ''); return x.startsWith(n) || x.endsWith('/' + n); })) found.push(`.gitignore: add a line "${need}"`);
}
if (found.length === 0) { console.log(`No secrets found (${files.length} files checked${viaGit ? ', the ones git tracks' : ''}).`); process.exit(0); }
console.log(`Found ${found.length} thing(s) to fix (${files.length} files checked):\n`);
for (const f of found) console.log(`  - ${f}`);
console.log('\nMove each secret to the server\'s secret manager (see docs/SECURITY-OPERATIONS.md), then change it at its provider: one that was in git counts as leaked.');
process.exit(1);
