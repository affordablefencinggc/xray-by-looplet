// Z-12: a verified row is only as good as the code it was verified against. Each proof package pins the code commit (H0) its verify.mjs checked,
// and each row in the pricing-rows register lists the source files it depends on. This module decides, from those two facts and a function that
// says which files changed since a commit, whether a verified row's proof has expired.

/** Reads the ids and the pinned code commit from a package's verify.mjs. Returns null when the file does not carry a pin. */
export function parseVerifyPin(text) {
  const call = text.match(/verifyRows\(\{\s*ids:\s*\[([^\]]*)\]\s*,\s*h0:\s*"([0-9a-f]{7,40})"/);
  if (!call) return null;
  const ids = [...call[1].matchAll(/"([A-Z]{1,2}-\d{2})"/g)].map(m => m[1]);
  return ids.length ? { ids, h0: call[2] } : null;
}

/**
 * rows: { [id]: { state, code: string[], pkg } }. pins: { [pkg]: { ids, h0 } }. changedFiles(h0, paths) returns the paths among `paths` that differ
 * between h0 and the working tree's HEAD. A row that claims "verified" can expire (the claim is no longer backed). A partial row claims less, so
 * when its code changes its evidence is only reported as stale: it still says partial, but what it was proved against has moved.
 */
export function evaluateExpiry(rows, pins, changedFiles) {
  const results = [];
  for (const [id, row] of Object.entries(rows)) {
    const verified = row.state === "verified";
    const pin = pins[row.pkg];
    if (!pin || !pin.ids.includes(id)) { if (verified) results.push({ id, status: "unpinned", pkg: row.pkg, changed: [] }); continue; }
    const changed = changedFiles(pin.h0, row.code);
    results.push({ id, status: verified ? (changed.length ? "expired" : "current") : (changed.length ? "stale" : "fresh"), pkg: row.pkg, h0: pin.h0, changed });
  }
  return results;
}

export function summarise(results) {
  const count = status => results.filter(r => r.status === status).length;
  return { verified: count("current") + count("expired") + count("unpinned"), current: count("current"), expired: count("expired"), unpinned: count("unpinned"), partialFresh: count("fresh"), partialStale: count("stale") };
}

/**
 * Z-12, register-wide. The rows the register ticks, read from its own text: the title, the LAST `Code commit` the row names (a row that was re-proved names several; the newest
 * is the one its claim rests on) and the files in the `Code:` list that follows it. { [id]: { title, h0 | null, code: string[] } }.
 */
export function registerRows(markdown, newest = (shas) => shas.at(-1)) {
  const rows = {};
  for (const line of markdown.split(/\r?\n/)) {
    const head = line.match(/^- \[x\] \*\*([A-Z]{1,2}-\d{2}) ([^*]+)\*\*/);
    if (!head) continue;
    // "Code commit `a`", "Code commits `a` and `b`" or "Code commits: a, b, c": the last citation is the one the claim rests on; `newest` picks among its commits.
    const last = [...line.matchAll(/Code commits?:? ((?:`?[0-9a-f]{7,40}`?(?:,\s*|\s+and\s+)?)+)/g)].at(-1);
    const h0s = last ? [...last[1].matchAll(/[0-9a-f]{7,40}/g)].map((m) => m[0]) : [];
    const list = last ? line.slice(last.index).match(/Code: ((?:`[^`]+`(?:; )?)+)/) : null;
    const code = list ? [...list[1].matchAll(/`([^`]+)`/g)].map((m) => m[1]).filter((p) => /[/.]/.test(p)) : [];
    rows[head[1]] = { title: head[2].trim(), h0: h0s.length ? newest(h0s) : null, h0s, code };
  }
  return rows;
}

/**
 * The rows the pricing-rows package does not judge (`covered` is the set of ids it does): each is current when none of its listed files changed since its code commit, and
 * expired when one did. A row whose text names no code commit (`no-pin`), names a commit this repository does not have (`bad-pin`) or lists no files (`no-deps`) cannot be
 * judged at all, which is itself the finding: nothing can ever expire it. changedFiles(h0, paths) and commitExists(sha) come from git.
 */
export function evaluateRegisterExpiry(rows, covered, changedFiles, commitExists) {
  const results = [];
  for (const [id, row] of Object.entries(rows)) {
    if (covered.has(id)) continue;
    if (!row.h0) { results.push({ id, title: row.title, status: "no-pin", changed: [] }); continue; }
    if (!commitExists(row.h0)) { results.push({ id, title: row.title, status: "bad-pin", h0: row.h0, changed: [] }); continue; }
    if (!row.code.length) { results.push({ id, title: row.title, status: "no-deps", h0: row.h0, changed: [] }); continue; }
    const changed = changedFiles(row.h0, row.code);
    results.push({ id, title: row.title, status: changed.length ? "expired" : "current", h0: row.h0, changed });
  }
  return results;
}

export function summariseRegister(results) {
  const count = (status) => results.filter((r) => r.status === status).length;
  return { ticked: results.length, current: count("current"), expired: count("expired"), noPin: count("no-pin"), noDeps: count("no-deps"), badPin: count("bad-pin") };
}
