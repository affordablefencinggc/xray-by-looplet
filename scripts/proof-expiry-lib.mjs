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
