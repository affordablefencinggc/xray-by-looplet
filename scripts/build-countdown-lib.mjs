const ROW = /^- \[[ x]\] \*\*([A-Z]{1,2})-\d+ .*?State: ([a-z-]+)/gm;
export const STATES = ['verified', 'in-progress', 'partial', 'planned', 'dependency-blocked', 'failed', 'gap', 'not-assessed'];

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
