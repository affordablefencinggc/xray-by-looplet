// X-10 offsets fix: what the extra spellings cost (wk-b12, 2026-11-09). Times containsSecret on a 2 MB ordinary reply (the size the module's own speed test uses) with the module before the fix
// (git show 1a85fd352:src/lib/secretBoundary.ts in a temp folder, written by x10-prefix-coincidence.mjs; run that first) and the module now, four keys configured, best of five runs each, and counts the
// reduced spellings and pieces each holds. Timing is machine dependent: read it as a ratio, not a promise.
//   node x10-cost.mjs
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
const repoRoot = join(import.meta.dirname, "..", "..", "..", "..");
const before = await import(pathToFileURL(join(tmpdir(), "xray-x10-prefix-coincidence", "secretBoundary-before-the-fix.ts")).href);
const after = await import(pathToFileURL(join(repoRoot, "src/lib/secretBoundary.ts")).href);
const env = { MINIMAX_API_KEY: "rq7Zk+L1m/4T9wRbXe2nSd0pYa6Hv", GEMINI_API_KEY: "Jm3Nf8/Cu5Ey0+Gh2Pb7Ds1Tl9Wx", FIRECRAWL_API_KEY: "Vb6Ao4+Ki9Qz2/Uc7Rt3Hn8Xe1Mw", GOOGLE_API_KEY: "Hd5Pe9/Ws2Lk8+Ya4Cn6Bt1Rv3Gf" };
let s = 99, text = "";
const words = ["wall", "slab", "roof", "stud", "3.6", "2700", "frame", "level", "sheet", "plan", "door", "window", "beam", "post"];
while (text.length < 2 * 1024 * 1024) { s = (s * 1103515245 + 12345) & 0x7fffffff; text += words[s % words.length] + " "; }
const time = (mod) => { mod.containsSecret("warm up", env); const runs = []; for (let i = 0; i < 5; i++) { const t = performance.now(); const r = mod.containsSecret(text, env); runs.push(performance.now() - t); if (r) throw new Error("ordinary text was refused"); } return Math.min(...runs); };
const firstCallMs = (mod, e) => { const t = performance.now(); mod.containsSecret("x", e); return performance.now() - t; };
const out = { schema: "xray.x10.cost/v1", node: process.version, replyBytes: text.length, beforeFixMs: +time(before).toFixed(1), afterFixMs: +time(after).toFixed(1),
  buildMaterialMs: { beforeFix: +firstCallMs(before, { ...env, MINIMAX_API_KEY: env.MINIMAX_API_KEY + "!" }).toFixed(2), afterFix: +firstCallMs(after, { ...env, MINIMAX_API_KEY: env.MINIMAX_API_KEY + "!" }).toFixed(2) }, extraOffsetSpellingsPerKey: after.offsetSpellings(env.MINIMAX_API_KEY).length };
writeFileSync(join(import.meta.dirname, "x10-cost.json"), JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify(out));
