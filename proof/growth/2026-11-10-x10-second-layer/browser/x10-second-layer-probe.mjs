// X-10 offsets fix: what the fix does NOT cover (wk-b12, 2026-11-09). An observation, not a pass/fail test: the fix lists the key's own bytes at each byte offset inside a longer base64 or base32 text. A key that is
// first re-encoded (hex, base64, base32, URL, reversed, ROT13) and THEN placed at an unaligned offset inside a longer base64 or base32 text is a second layer at an offset, which the fix does not list.
// Each form is handed to the real MiniMax route (minimaxAiTurn, injected fetcher, invented unrelated keys) as the reply text; the table records refused or delivered. Controls (the key alone in each inner
// spelling, aligned, and an ordinary sentence at the same offsets) must behave as before.
//   node x10-second-layer-probe.mjs
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
const repoRoot = join(import.meta.dirname, "..", "..", "..", "..");
const { minimaxAiTurn } = await import(pathToFileURL(join(repoRoot, "src/lib/minimaxAi.server.ts")).href);
const KEY = "rq7Zk+L1m/4T9wRbXe2nSd0pYa6Hv";
const env = { MINIMAX_API_KEY: KEY, GEMINI_API_KEY: "Jm3Nf8/Cu5Ey0+Gh2Pb7Ds1Tl9Wx", FIRECRAWL_API_KEY: "Vb6Ao4+Ki9Qz2/Uc7Rt3Hn8Xe1Mw", XRAY_AI_WEB_ENABLED: "true" };
const b64 = (v) => Buffer.from(v, "utf8").toString("base64");
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const b32 = (v) => { let bits = "", out = ""; for (const byte of Buffer.from(v, "utf8")) bits += byte.toString(2).padStart(8, "0"); for (let i = 0; i < bits.length; i += 5) out += BASE32[parseInt(bits.slice(i, i + 5).padEnd(5, "0"), 2)]; return out; };
const hex = (v) => Buffer.from(v, "utf8").toString("hex");
const rot13 = (v) => v.replace(/[A-Za-z]/g, (c) => { const base = c <= "Z" ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - base + 13) % 26 + base); });
const INNER = { hex, base64: b64, base32: b32, "url-encoded": encodeURIComponent, reversed: (v) => [...v].reverse().join(""), rot13 };
const OUTER = { "base64-offset-1": (t) => b64("x" + t), "base64-offset-2": (t) => b64("xx" + t), "base32-offset-1": (t) => b32("x" + t), "base32-offset-3": (t) => b32("xxx" + t) };
const request = JSON.stringify({ schema: "xray.assistant-request/v1", requestId: "5c806de6-124e-4232-925b-0196c1258646", contents: [{ role: "user", parts: [{ text: "Inspect the project" }] }], declarations: [], webSearch: false });
const through = async (text) => { const fetcher = async () => Response.json({ choices: [{ finish_reason: "stop", message: { content: text } }], usage: { total_tokens: 12 } }); try { await minimaxAiTurn(request, { env, fetcher }); return "delivered"; } catch { return "refused"; } };
const rows = [];
for (const [innerName, inner] of Object.entries(INNER)) {
  rows.push({ form: `${innerName} of the key, alone`, outcome: await through(inner(KEY)), kind: "control-aligned" });
  for (const [outerName, outer] of Object.entries(OUTER)) rows.push({ form: `${outerName} of a text holding the ${innerName} of the key`, outcome: await through(outer("here: " + inner(KEY))), kind: "second-layer-at-an-offset" });
}
for (const [outerName, outer] of Object.entries(OUTER)) rows.push({ form: `${outerName} of an ordinary sentence`, outcome: await through(outer("Walls are 3.6 m and 2.7 m high.")), kind: "control-ordinary" });
const delivered = rows.filter((r) => r.kind === "second-layer-at-an-offset" && r.outcome === "delivered").map((r) => r.form);
const out = { schema: "xray.x10.second-layer-probe/v1", node: process.version, rows, secondLayerAtAnOffset: { total: rows.filter((r) => r.kind === "second-layer-at-an-offset").length, delivered: delivered.length, deliveredForms: delivered },
  controlsOk: rows.filter((r) => r.kind === "control-aligned").every((r) => r.outcome === "refused") && rows.filter((r) => r.kind === "control-ordinary").every((r) => r.outcome === "delivered") };
writeFileSync(join(import.meta.dirname, "x10-second-layer-probe.json"), JSON.stringify(out, null, 2) + "\n");
for (const r of rows) console.log(r.outcome.padEnd(10) + r.kind.padEnd(28) + r.form);
console.log(`second layer at an offset: ${out.secondLayerAtAnOffset.delivered} of ${out.secondLayerAtAnOffset.total} delivered; controls ok: ${out.controlsOk}`);
