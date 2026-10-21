import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Countdown for the A-Z register: rows left by state, and an ETA from the measured
// verified-row rate in git history. `--write` refreshes the block in CLAUDE.md.
const root = fileURLToPath(new URL('../', import.meta.url));
const CHECKLIST = 'PROFESSIONAL-A-Z-CHECKLIST.md';
const WINDOW_DAYS = 7;
const ROW = /^- \[[ x]\] \*\*([A-Z]{1,2})-\d+ .*?State: ([a-z-]+)/gm;

function rows(text) {
  return [...text.matchAll(ROW)].map(([, category, state]) => ({ category, state }));
}
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 });

const current = rows(readFileSync(root + CHECKLIST, 'utf8'));
if (current.length !== 375) throw new Error(`Expected 375 register rows, parsed ${current.length}`);
const count = (list, state) => list.filter(r => r.state === state).length;

// Verified count at the newest commit older than the window, versus now.
const since = new Date(Date.now() - WINDOW_DAYS * 864e5);
const baseSha = git('rev-list', '-1', `--before=${since.toISOString()}`, 'HEAD', '--', CHECKLIST).trim();
const baseVerified = baseSha ? count(rows(git('show', `${baseSha}:${CHECKLIST}`)), 'verified') : null;
const verified = count(current, 'verified');
const perDay = baseVerified === null ? null : (verified - baseVerified) / WINDOW_DAYS;

const proofPool = count(current, 'not-assessed') + count(current, 'partial');
const buildPool = count(current, 'gap') + count(current, 'planned') + count(current, 'failed');
const blocked = count(current, 'dependency-blocked');
const remaining = proofPool + buildPool + blocked;

const fmt = days => {
  if (!Number.isFinite(days)) return 'unknown (no rows closed in the window)';
  const d = Math.floor(days), h = Math.round((days - d) * 24);
  return `${d}d ${h}h, about ${new Date(Date.now() + days * 864e5).toISOString().slice(0, 10)}`;
};
const eta = pool => (perDay ? fmt(pool / perDay) : fmt(Infinity));

const byCategory = new Map();
for (const r of current) {
  const c = byCategory.get(r.category) ?? { left: 0, total: 0 };
  c.total++; if (r.state !== 'verified') c.left++;
  byCategory.set(r.category, c);
}
const order = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').concat(['SO', 'PH']);

const lines = [
  `Measured ${new Date().toLocaleString('en-AU', { timeZone: 'Australia/Brisbane', dateStyle: 'medium', timeStyle: 'short' })} Brisbane at ${git('rev-parse', '--short', 'HEAD').trim()}.`,
  '',
  `**${remaining} of 375 rows to go** (${verified} verified, ${(verified / 3.75).toFixed(1)}% complete).`,
  '',
  '| Pool | Rows | Countdown at the measured rate |',
  '|---|---|---|',
  `| Proof work (not-assessed + partial) | ${proofPool} | ${eta(proofPool)} |`,
  `| Build work (gap + planned + failed) | ${buildPool} | ${eta(buildPool)} (lower bound: these need features, not proof) |`,
  `| Dependency-blocked | ${blocked} | clock stopped until an account service or credential is chosen |`,
  `| **Everything** | **${remaining}** | **${eta(remaining)}** (lower bound) |`,
  '',
  `Rate: ${baseVerified === null ? 'no baseline commit' : `${verified - baseVerified} rows verified in the last ${WINDOW_DAYS} days = ${perDay.toFixed(2)} rows/day`}, calendar time.`,
  '',
  'Rows left per category: ' + order.filter(c => byCategory.has(c))
    .map(c => `${c} ${byCategory.get(c).left}/${byCategory.get(c).total}`).join(', ') + '.',
];
const block = lines.join('\n');

if (process.argv.includes('--write')) {
  const path = root + 'CLAUDE.md';
  const doc = readFileSync(path, 'utf8');
  const re = /<!-- countdown:start -->[\s\S]*?<!-- countdown:end -->/;
  if (!re.test(doc)) throw new Error('CLAUDE.md has no countdown markers');
  writeFileSync(path, doc.replace(re, () => `<!-- countdown:start -->\n${block}\n<!-- countdown:end -->`));
}
console.log(block);
