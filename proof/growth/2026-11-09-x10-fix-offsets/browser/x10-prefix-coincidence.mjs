// X-10 offsets fix: why did the older census report "base32 of a longer text, key at offset 3" as CAUGHT before the fix? (wk-b12, 2026-11-09)
// A measurement, not a claim: the module as it was before the fix (git show 1a85fd352:src/lib/secretBoundary.ts, written to a temp folder outside the repository, nothing in src is touched) and the module as it
// is now are each asked, for every prefix length 0 to 9, whether a base64 text and a base32 text that carry the MiniMax key after that many bytes are recognised, with the environment of the older census (three
// invented keys that share the text "SYNTH-x10c/" and "-not-real"), with the MiniMax key alone, and with the unrelated keys of x10-route-offsets.mjs.
//   node x10-prefix-coincidence.mjs
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const repoRoot = join(import.meta.dirname, "..", "..", "..", "..");
const dir = join(tmpdir(), "xray-x10-prefix-coincidence"); mkdirSync(dir, { recursive: true });
const oldPath = join(dir, "secretBoundary-before-the-fix.ts");
writeFileSync(oldPath, execFileSync("git", ["show", "1a85fd352:src/lib/secretBoundary.ts"], { cwd: repoRoot, encoding: "utf8", maxBuffer: 1 << 24 }));
const before = await import(pathToFileURL(oldPath).href);
const after = await import(pathToFileURL(join(repoRoot, "src/lib/secretBoundary.ts")).href);

const b64 = (v) => Buffer.from(v, "utf8").toString("base64");
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const b32 = (v) => { let bits = "", out = ""; for (const byte of Buffer.from(v, "utf8")) bits += byte.toString(2).padStart(8, "0"); for (let i = 0; i < bits.length; i += 5) out += BASE32[parseInt(bits.slice(i, i + 5).padEnd(5, "0"), 2)]; return out; };
const census = { MINIMAX_API_KEY: "SYNTH-x10c/census+key=5d9e13a7-not-real", GEMINI_API_KEY: "SYNTH-x10c/gemini+key=8a31d6e4-not-real", FIRECRAWL_API_KEY: "SYNTH-x10c/firecrawl+key=c2770b95-not-real" };
const unrelated = { MINIMAX_API_KEY: "rq7Zk+L1m/4T9wRbXe2nSd0pYa6Hv", GEMINI_API_KEY: "Jm3Nf8/Cu5Ey0+Gh2Pb7Ds1Tl9Wx", FIRECRAWL_API_KEY: "Vb6Ao4+Ki9Qz2/Uc7Rt3Hn8Xe1Mw" };
const environments = { "census-three-keys-sharing-text": census, "census-minimax-key-alone": { MINIMAX_API_KEY: census.MINIMAX_API_KEY }, "census-minimax-key-with-two-unrelated-other-keys": { MINIMAX_API_KEY: census.MINIMAX_API_KEY, GEMINI_API_KEY: unrelated.GEMINI_API_KEY, FIRECRAWL_API_KEY: unrelated.FIRECRAWL_API_KEY }, "unrelated-three-keys": unrelated };
const rows = [];
for (const [name, env] of Object.entries(environments)) {
  const key = env.MINIMAX_API_KEY;
  for (let n = 0; n <= 9; n++) {
    const text = "x".repeat(n) + key;
    rows.push({ environment: name, prefixBytes: n, base64: { before: before.containsSecret(b64(text), env), after: after.containsSecret(b64(text), env) }, base32: { before: before.containsSecret(b32(text), env), after: after.containsSecret(b32(text), env) } });
  }
}
const show = (name, enc) => rows.filter((r) => r.environment === name).map((r) => `${r.prefixBytes}:${r[enc].before ? "Y" : "n"}/${r[enc].after ? "Y" : "n"}`).join(" ");
const evidence = { schema: "xray.x10.prefix-coincidence/v1", startedAt: new Date().toISOString(), node: process.version, source: { commit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim(), beforeModule: "git show 1a85fd352:src/lib/secretBoundary.ts" }, note: "each cell is before/after the fix: Y = recognised, n = not", rows,
  base32WithCensusKeys: show("census-three-keys-sharing-text", "base32"), base32WithMinimaxKeyAlone: show("census-minimax-key-alone", "base32"), base32WithCensusKeyAndTwoUnrelatedOthers: show("census-minimax-key-with-two-unrelated-other-keys", "base32"), base32WithUnrelatedKeys: show("unrelated-three-keys", "base32"),
  base64WithCensusKeys: show("census-three-keys-sharing-text", "base64"), base64WithMinimaxKeyAlone: show("census-minimax-key-alone", "base64"), base64WithUnrelatedKeys: show("unrelated-three-keys", "base64") };
writeFileSync(join(import.meta.dirname, "x10-prefix-coincidence.json"), JSON.stringify(evidence, null, 2) + "\n");
console.log("columns are <prefix bytes>:<before the fix>/<after the fix>");
for (const k of ["base32WithCensusKeys", "base32WithMinimaxKeyAlone", "base32WithCensusKeyAndTwoUnrelatedOthers", "base32WithUnrelatedKeys", "base64WithCensusKeys", "base64WithMinimaxKeyAlone", "base64WithUnrelatedKeys"]) console.log(k.padEnd(28) + evidence[k]);
