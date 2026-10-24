const ROW = /^- \[[ x]\] \*\*([A-Z]{1,2})-\d+ .*?State: ([a-z-]+)/gm;
export const STATES = ['verified', 'in-progress', 'partial', 'planned', 'dependency-blocked', 'failed', 'gap', 'not-assessed'];
export const CHECKLIST = 'PROFESSIONAL-A-Z-CHECKLIST.md';
export const WINDOW_DAYS = 7;
const DAY_MS = 864e5;

// An unknown state would silently fall out of every countdown pool, so refuse it.
export function rows(text) {
  const list = [...text.matchAll(ROW)].map(([, category, state]) => ({ category, state }));
  const unknown = list.find(r => !STATES.includes(r.state));
  if (unknown) throw new Error(`Unknown register state "${unknown.state}" in category ${unknown.category}`);
  return list;
}

export function replaceBlock(doc, block) {
  const re = /<!-- countdown:start -->[\s\S]*?<!-- countdown:end -->/;
  if (!re.test(doc)) throw new Error('CLAUDE.md has no countdown markers');
  return doc.replace(re, () => `<!-- countdown:start -->\n${block}\n<!-- countdown:end -->`);
}

// Verified count at the newest register commit older than the window; null when no such commit exists.
export function baselineVerified(git, now = Date.now()) {
  const since = new Date(now - WINDOW_DAYS * DAY_MS).toISOString();
  const sha = git('rev-list', '-1', `--before=${since}`, 'HEAD', '--', CHECKLIST).trim();
  return sha ? rows(git('show', `${sha}:${CHECKLIST}`)).filter(r => r.state === 'verified').length : null;
}

export function countdown(current, baseVerified) {
  const count = state => current.filter(r => r.state === state).length;
  const verified = count('verified');
  const proofPool = count('not-assessed') + count('partial');
  const buildPool = count('gap') + count('planned') + count('failed');
  const blocked = count('dependency-blocked');
  const inProgress = count('in-progress');
  const closedInWindow = baseVerified === null ? null : verified - baseVerified;
  return {
    total: current.length, verified, proofPool, buildPool, blocked, inProgress,
    remaining: proofPool + buildPool + blocked + inProgress,
    closedInWindow,
    perDay: closedInWindow === null ? null : closedInWindow / WINDOW_DAYS,
  };
}

// Days to clear a pool at the measured rate; Infinity when the rate is unknown or zero.
export const etaDays = (pool, perDay) => (perDay > 0 ? pool / perDay : Infinity);
export const etaDate = (days, now = Date.now()) =>
  Number.isFinite(days) ? new Date(now + days * DAY_MS).toISOString().slice(0, 10) : null;
