// X-10 second-layer fix: what the extra spellings cost (wk-b12, 2026-11-10). Times containsSecret on a 2 MB ordinary reply (the size the module's own speed test uses), four keys configured, for three states of
// src/lib/secretBoundary.ts, each loaded from git into a temp folder outside the repository (nothing in src is touched) except the current one:
//   original     1a85fd352 (before the first fix)      first-fix   24d0e400f's module (= the first fix, 4621786b8)      now   the working tree
// Best of five runs each, the three modules interleaved (one round each, five rounds) so a slow moment hits all of them; also the ratio now / first-fix and now / original. Timing is machine dependent: read it as a ratio.
//   node x10-cost.mjs
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
const repoRoot = join(import.meta.dirname, "..", "..", "..", "..");
const dir = join(tmpdir(), "xray-x10-second-layer-cost"); mkdirSync(dir, { recursive: true });
const load = async (label, rev) => { const p = join(dir, `secretBoundary-${label}.ts`); writeFileSync(p, execFileSync("git", ["show", `${rev}:src/lib/secretBoundary.ts`], { cwd: repoRoot, encoding: "utf8", maxBuffer: 1 << 24 })); return import(pathToFileURL(p).href); };
const mods = { original: await load("original", "1a85fd352"), firstFix: await load("first-fix", "24d0e400f"), now: await import(pathToFileURL(join(repoRoot, "src/lib/secretBoundary.ts")).href) };
const env = { MINIMAX_API_KEY: "rq7Zk+L1m/4T9wRbXe2nSd0pYa6Hv", GEMINI_API_KEY: "Jm3Nf8/Cu5Ey0+Gh2Pb7Ds1Tl9Wx", FIRECRAWL_API_KEY: "Vb6Ao4+Ki9Qz2/Uc7Rt3Hn8Xe1Mw", GOOGLE_API_KEY: "Hd5Pe9/Ws2Lk8+Ya4Cn6Bt1Rv3Gf" };
let s = 99, text = "";
const words = ["wall", "slab", "roof", "stud", "3.6", "2700", "frame", "level", "sheet", "plan", "door", "window", "beam", "post"];
while (text.length < 2 * 1024 * 1024) { s = (s * 1103515245 + 12345) & 0x7fffffff; text += words[s % words.length] + " "; }
for (const m of Object.values(mods)) m.containsSecret("warm up", env);
const best = { original: Infinity, firstFix: Infinity, now: Infinity }, all = { original: [], firstFix: [], now: [] };
for (let round = 0; round < 5; round++) for (const [name, m] of Object.entries(mods)) { const t = performance.now(); const r = m.containsSecret(text, env); const ms = performance.now() - t; if (r) throw new Error("ordinary text was refused by " + name); all[name].push(+ms.toFixed(1)); best[name] = Math.min(best[name], ms); }
const out = { schema: "xray.x10.cost-second-layer/v1", node: process.version, replyBytes: text.length, bestOfFiveMs: Object.fromEntries(Object.entries(best).map(([k, v]) => [k, +v.toFixed(1)])), allRunsMs: all,
  ratioNowToFirstFix: +(best.now / best.firstFix).toFixed(2), ratioNowToOriginal: +(best.now / best.original).toFixed(2), ratioFirstFixToOriginal: +(best.firstFix / best.original).toFixed(2),
  extraSpellingsPerKey: { firstFix: mods.firstFix.offsetSpellings("rq7Zk+L1m/4T9wRbXe2nSd0pYa6Hv").length, thisChange: "6 single layers x (3 base64 + 5 base32 offsets) = up to 48, fewer when two layers spell the same text (URL-encoded of a key with no special characters)" } };
writeFileSync(join(import.meta.dirname, "x10-cost.json"), JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify(out));
