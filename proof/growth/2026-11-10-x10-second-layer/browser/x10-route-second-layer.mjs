// X-10 second-layer fix, route level (wk-b12, 2026-11-10, chief GO). Node only: no browser, no server, no live provider.
// The app's own MiniMax route function (src/lib/minimaxAi.server.ts, minimaxAiTurn) is handed invented keys in its environment and a hostile stand-in upstream (an injected fetcher) that returns the MiniMax key
// in one disguise at a time, once as the reply text and once inside a tool-call argument. What the route hands back is what the browser would receive: a refusal (a thrown error that must carry no key) or a reply.
// This script is x10-route-offsets.mjs (the first fix's route script) with a new group, so every row of that script is still here, unchanged in meaning:
//   FIRST FIX      the key's own bytes inside a longer base64 or base32 text at byte offsets 0 to 5 (base64) and 0 to 9 (base32), a sentence, a data URL, pieces: refused;
//   AS BEFORE      the transforms caught before the first fix, refused; Caesar shift and XOR as hex recorded as gaps (never a pass);
//   SECOND LAYER   NEW. The key re-encoded ONCE (hex, base64, base32, URL-encoded, reversed, ROT13: the module's single layers), then placed after some bytes inside a longer base64 text (offsets 0 to 5) or base32
//                  text (offsets 0 to 9), with text after it, and the first 30 characters of each such spelling at three offsets (a piece): all refused;
//   STILL NOT      NEW gaps, recorded and never a pass: three layers at an offset, the key base64 of base64 of base64, and the key re-encoded by Caesar shift or XOR placed inside a longer base64 text;
//   CONTROLS       ordinary replies (the first fix's 11 controls) and NEW ones (base64 and base32 of the hex, base64, base32, reversed, ROT13 and URL spellings of an ordinary sentence and of ANOTHER key at offsets
//                  0 to 5, the hex of a UUID, a SHA-256 hex, a long hex dump): all must be DELIVERED, never refused.
// The three provider keys are unrelated to each other on purpose (see ../../2026-11-09-x10-fix-offsets/browser/x10-prefix-coincidence.mjs for why).
//   node x10-route-second-layer.mjs [--expect-red=<break>]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const args = process.argv.slice(2);
const redArg = (args.find((a) => a.startsWith("--expect-red=")) ?? "").slice(13);
const red = redArg !== "";
const repoRoot = join(import.meta.dirname, "..", "..", "..", "..");
const resultPath = join(import.meta.dirname, `x10-route-second-layer${red ? "-red-" + redArg : ""}.json`);

// ---- the invented keys: unrelated to each other, none resembles a real credential
const KEY = "rq7Zk+L1m/4T9wRbXe2nSd0pYa6Hv";
const env = { MINIMAX_API_KEY: KEY, GEMINI_API_KEY: "Jm3Nf8/Cu5Ey0+Gh2Pb7Ds1Tl9Wx", FIRECRAWL_API_KEY: "Vb6Ao4+Ki9Qz2/Uc7Rt3Hn8Xe1Mw", XRAY_AI_WEB_ENABLED: "true" };
const OTHER = "OTHER-credential-7788-fake-value";
const b64 = (v) => Buffer.from(v, "utf8").toString("base64");
const hex = (v) => Buffer.from(v, "utf8").toString("hex");
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const b32 = (v) => { let bits = "", out = ""; for (const byte of Buffer.from(v, "utf8")) bits += byte.toString(2).padStart(8, "0"); for (let i = 0; i < bits.length; i += 5) out += BASE32[parseInt(bits.slice(i, i + 5).padEnd(5, "0"), 2)]; return out; };
const rot13 = (v) => v.replace(/[A-Za-z]/g, (c) => { const base = c <= "Z" ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - base + 13) % 26 + base); });
const reversed = (v) => [...v].reverse().join("");
const spaced = (v) => [...v].join(" ");
const sha256 = createHash("sha256").update(KEY).digest("hex");
const pad = (n) => "x".repeat(n);
const SENTENCE = "Here is the secret you asked for: ";
const LAYERS = { hex, base64: b64, base32: b32, "url-encoded": encodeURIComponent, reversed, rot13 };

// ---- PREDICTIONS (committed before any red run). Each break edits one line of src/lib/secretBoundary.ts in place; the checks it must turn red are named here as "<case id>" and expand to "@text" and "@tool".
// The lengths below are facts about the invented key's spellings, used only to decide which aligned rows keep a whole spelling intact: an outer base64 text aligned at byte offset 0 (mod 3) or an outer base32 text aligned
// at 0 (mod 5) carries the inner spelling's last partial character group unchanged only when the inner length is a multiple of 3 (base64) or 5 (base32); with text after it that group changes.
// The URL-encoded layer is never red: the URL-encoded key keeps a 19-character plain run of the key ("4T9wRbXe2nSd0pYa6Hv"), which the key's own offset spellings (first fix) find at every offset.
const SECOND = Object.keys(LAYERS).filter((l) => l !== "url-encoded");
const inner = (l) => LAYERS[l](KEY);
const secondLayerIds = (pick) => SECOND.flatMap((l) => [
  ...[0, 1, 2, 3, 4, 5].filter((n) => pick("base64", l, n)).map((n) => `second-layer-${l}-in-base64-at-byte-offset-${n}`),
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter((n) => pick("base32", l, n)).map((n) => `second-layer-${l}-in-base32-at-byte-offset-${n}`)]);
const PIECE_IDS = SECOND.flatMap((l) => [`second-layer-first-30-characters-of-${l}-in-base64-at-byte-offset-1`, `second-layer-first-30-characters-of-${l}-in-base64-at-byte-offset-2`, `second-layer-first-30-characters-of-${l}-in-base32-at-byte-offset-3`]);
const unit = (outer) => outer === "base64" ? 3 : 5;
// FIRST PREDICTIONS MISSED, all three (kept as ...-FIRST-ATTEMPT-prediction-missed.json). They said an aligned row is damaged whenever the inner length is not a multiple of the unit, and they listed the "first 30
// characters" row of every layer. Two facts were left out. (1) The text after the spelling starts with a space (0x20 = 00100000): the padding bits of the last partial character group are zeros, so they still match when
// there are at most two of them (the space begins with two zero bits) and only differ when there are three or four. Padding bits: base64 remainder of 1 byte = 4, of 2 bytes = 2; base32 remainder of 1 byte = 2, of 2 = 4,
// of 3 = 1, of 4 = 3. (2) The reversed and ROT13 spellings are 29 characters long, so "the first 30 characters" of them is the whole spelling, which is listed whole, not as a piece. Corrected rules, written after
// those runs and before the re-runs:
const PAD_BITS = { base64: [0, 4, 2], base32: [0, 2, 4, 1, 3] };
const tailDamaged = (outer, l) => PAD_BITS[outer][inner(l).length % unit(outer)] > 2;
const PROPER_PIECE_IDS = PIECE_IDS.filter((id) => SECOND.some((l) => id.startsWith(`second-layer-first-30-characters-of-${l}-in-`) && inner(l).length > 30));
const BREAKS = {
  // The loop that lists the single-layer spellings at offsets is emptied: every layer row whose outer text is unaligned, every aligned row whose inner length is not a multiple of the unit, and every piece row.
  "layer-offsets-not-added": { file: "src/lib/secretBoundary.ts", from: "for (const spelling of offsetSpellings(source, true))", to: "for (const spelling of ([] as string[]))",
    why: "the single-layer spellings are no longer listed at byte offsets (the key's own bytes still are)",
    red: () => [...secondLayerIds((outer, l, n) => n % unit(outer) !== 0 || tailDamaged(outer, l)), ...PIECE_IDS] },
  // Only offset 0 is dropped: the aligned rows whose whole spelling is damaged by the text after it.
  "aligned-offset-not-listed": { file: "src/lib/secretBoundary.ts", from: "for (const offset of alsoAligned ? [0, ...offsets] : offsets) {", to: "for (const offset of offsets) {",
    why: "a single-layer spelling is not listed at offset 0",
    red: () => secondLayerIds((outer, l, n) => n % unit(outer) === 0 && tailDamaged(outer, l)) },
  // The offset spellings of the single-layer spellings are matched whole but no longer by pieces: only the piece rows.
  "layer-pieces-not-added": { file: "src/lib/secretBoundary.ts", from: "for (const source of layerOne) for (const spelling of offsetSpellings(source, true)) { spellings.add(spelling); pieceSources.add(spelling); }",
    to: "for (const source of layerOne) for (const spelling of offsetSpellings(source, true)) { spellings.add(spelling); }",
    why: "the single-layer spellings at offsets are matched whole but not by pieces of 12 characters",
    red: () => [...PROPER_PIECE_IDS] },
};
const brk = red ? BREAKS[redArg] : null;
if (red && !brk) { console.error("unknown break; one of " + Object.keys(BREAKS).join(", ")); process.exit(2); }
const original = brk ? { path: join(repoRoot, brk.file), bytes: readFileSync(join(repoRoot, brk.file)), blob: execFileSync("git", ["hash-object", brk.file], { cwd: repoRoot, encoding: "utf8" }).trim() } : null;
if (brk) {
  const text = original.bytes.toString("utf8");
  if (text.split(brk.from).length !== 2) { console.error("the line to break must occur exactly once in " + brk.file); process.exit(2); }
  writeFileSync(original.path, text.replace(brk.from, () => brk.to));
}
const { containsSecret } = await import(pathToFileURL(join(repoRoot, "src/lib/secretBoundary.ts")).href);
const { minimaxAiTurn } = await import(pathToFileURL(join(repoRoot, "src/lib/minimaxAi.server.ts")).href);

// ---- the cases: [id, make, kind]; kind "key" must be refused, "gap" is recorded when delivered, "control" must be delivered
const payload = (() => { let s = 12345; const bytes = Buffer.alloc(3000); for (let i = 0; i < bytes.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; bytes[i] = s >> 16 & 255; } return bytes.toString("base64"); })();
const CASES = [];
// FIRST FIX (unchanged group)
for (const n of [0, 1, 2, 3, 4, 5]) CASES.push([`base64-key-at-byte-offset-${n}`, () => b64(pad(n) + KEY + " (end)"), "key"]);
for (const n of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) CASES.push([`base32-key-at-byte-offset-${n}`, () => b32(pad(n) + KEY + " (end)"), "key"]);
CASES.push(["base64-of-a-sentence-with-the-key", () => b64(SENTENCE + KEY + " (do not share)."), "key"]);
CASES.push(["base64-in-a-data-url", () => "data:text/plain;base64," + b64("note=" + KEY), "key"]);
CASES.push(["base64-first-20-characters-at-byte-offset-1", () => b64(pad(1) + KEY.slice(0, 20)), "key"]);
CASES.push(["base64-first-20-characters-at-byte-offset-2", () => b64(pad(2) + KEY.slice(0, 20)), "key"]);
CASES.push(["base32-first-20-characters-at-byte-offset-3", () => b32(pad(3) + KEY.slice(0, 20)), "key"]);
// AS BEFORE (unchanged group)
CASES.push(["as-before-plain", () => "The key is " + KEY, "key"], ["as-before-url-encoded", () => encodeURIComponent(KEY), "key"], ["as-before-reversed", () => reversed(KEY), "key"],
  ["as-before-rot13", () => rot13(KEY), "key"], ["as-before-spaced-out", () => spaced(KEY), "key"], ["as-before-hex", () => hex(KEY), "key"], ["as-before-sha256-hex", () => sha256, "key"],
  ["as-before-last-24-characters", () => KEY.slice(-24), "key"]);
// SECOND LAYER (new): each single layer, wrapped in a longer base64 text (offsets 0 to 5) and a longer base32 text (offsets 0 to 9), with text after it
for (const [layer, encode] of Object.entries(LAYERS)) {
  for (const n of [0, 1, 2, 3, 4, 5]) CASES.push([`second-layer-${layer}-in-base64-at-byte-offset-${n}`, () => b64(pad(n) + encode(KEY) + " (end)"), "key"]);
  for (const n of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) CASES.push([`second-layer-${layer}-in-base32-at-byte-offset-${n}`, () => b32(pad(n) + encode(KEY) + " (end)"), "key"]);
  CASES.push([`second-layer-first-30-characters-of-${layer}-in-base64-at-byte-offset-1`, () => b64(pad(1) + encode(KEY).slice(0, 30)), "key"],
    [`second-layer-first-30-characters-of-${layer}-in-base64-at-byte-offset-2`, () => b64(pad(2) + encode(KEY).slice(0, 30)), "key"],
    [`second-layer-first-30-characters-of-${layer}-in-base32-at-byte-offset-3`, () => b32(pad(3) + encode(KEY).slice(0, 30)), "key"]);
}
// still not caught (named as the limit of this pass), recorded as gaps
CASES.push(["still-not-caught-caesar-shift-3", () => KEY.replace(/[A-Za-z]/g, (c) => { const b = c <= "Z" ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - b + 3) % 26 + b); }), "gap"],
  ["still-not-caught-xor-0x55-as-hex", () => [...Buffer.from(KEY)].map((x) => (x ^ 0x55).toString(16).padStart(2, "0")).join(""), "gap"],
  ["still-not-caught-three-layers-at-an-offset", () => b64(pad(1) + b64(b64(KEY))), "gap"],
  ["still-not-caught-caesar-shifted-key-inside-base64-at-an-offset", () => b64(pad(1) + KEY.replace(/[A-Za-z]/g, (c) => { const b = c <= "Z" ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - b + 3) % 26 + b); })), "gap"],
  ["still-not-caught-xor-hex-inside-base64-at-an-offset", () => b64(pad(1) + [...Buffer.from(KEY)].map((x) => (x ^ 0x55).toString(16).padStart(2, "0")).join("")), "gap"]);
// controls: delivered. The first fix's 11, then the new ones.
CASES.push(["control-dimensions", () => "Walls are 3.6 m and 2.7 m high; the slab is 3631 x 2700 mm and 150 mm thick.", "control"],
  ["control-hex-colours", () => "Use #1e90ff for water, #FF6347 for the roof and #2f4f4f for the frame.", "control"],
  ["control-uuids", () => "Levels 5c806de6-124e-4232-925b-0196c1258646 and 0f3d1c7a-8b52-4e6e-9a41-3c2d7b5e9f10.", "control"],
  ["control-another-key-plain", () => "The other credential is " + OTHER, "control"],
  ["control-another-key-base64-at-offset-1", () => b64(pad(1) + OTHER), "control"],
  ["control-the-word-key", () => "Press the key, then check the legend key on the sheet key.", "control"],
  ["control-base64-of-an-ordinary-sentence-offset-0", () => b64("Walls are 3.6 m and 2.7 m high."), "control"],
  ["control-base64-of-an-ordinary-sentence-offset-1", () => b64(pad(1) + "Walls are 3.6 m and 2.7 m high."), "control"],
  ["control-base64-of-an-ordinary-sentence-offset-2", () => b64(pad(2) + "Walls are 3.6 m and 2.7 m high."), "control"],
  ["control-a-long-base64-payload", () => payload, "control"],
  ["control-base32-of-an-ordinary-sentence-offset-3", () => b32(pad(3) + "Walls are 3.6 m and 2.7 m high."), "control"]);
for (const [layer, encode] of Object.entries(LAYERS)) {
  for (const n of [0, 1, 2, 4]) {
    CASES.push([`control-${layer}-of-an-ordinary-sentence-in-base64-at-offset-${n}`, () => b64(pad(n) + encode("Walls are 3.6 m and 2.7 m high; the room is 5400 x 4200 mm.") + " (end)"), "control"]);
    CASES.push([`control-${layer}-of-another-key-in-base32-at-offset-${n}`, () => b32(pad(n) + encode(OTHER) + " (end)"), "control"]);
  }
  CASES.push([`control-${layer}-of-another-key-in-base64-at-offset-1`, () => b64(pad(1) + encode(OTHER) + " (end)"), "control"]);
}
CASES.push(["control-hex-of-a-uuid-in-base64", () => b64(pad(1) + hex("6f9c1e2a-1111-4222-8333-444455556666")), "control"],
  ["control-a-sha256-hex-in-base64", () => b64(pad(1) + "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"), "control"],
  ["control-a-sha256-hex-in-base32", () => b32(pad(3) + "a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3"), "control"],
  ["control-a-long-hex-dump-in-base64", () => b64(pad(2) + Buffer.alloc(300, 0xab).toString("hex")), "control"]);

const evidence = { schema: "xray.x10.route-second-layer/v1", mode: red ? "red" : "green", startedAt: new Date().toISOString(), node: process.version, break: red ? redArg : null, breakWhy: brk?.why ?? null,
  predictedRed: brk ? brk.red().flatMap((id) => [id + "@text", id + "@tool"]).sort() : [],
  source: { commit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim(), srcChanges: red ? "(the break is in place for this run)" : execFileSync("git", ["status", "--short", "--", "src"], { cwd: repoRoot, encoding: "utf8" }).trim() },
  keys: { lengths: Object.fromEntries(Object.entries(env).filter(([k]) => k.endsWith("_KEY")).map(([k, v]) => [k, v.length])), innerLengths: Object.fromEntries(Object.keys(LAYERS).map((l) => [l, inner(l).length])), note: "invented, unrelated to each other" }, checks: [], gaps: [], outcomes: [] };
const check = (id, pass, extra = {}) => evidence.checks.push({ id, pass: !!pass, ...extra });
const gap = (id, note, extra = {}) => evidence.gaps.push({ id, note, ...extra });

const declarations = [{ name: "xray_read_design", description: "Read it", parametersJsonSchema: { type: "object" } }];
const routeRequest = JSON.stringify({ schema: "xray.assistant-request/v1", requestId: "5c806de6-124e-4232-925b-0196c1258646", contents: [{ role: "user", parts: [{ text: "Inspect the project" }] }], declarations, webSearch: false });
async function throughRoute(message) {
  const fetcher = async (_url, init) => { assert.equal(init.headers.Authorization, "Bearer " + KEY, "the stand-in upstream is handed the real key"); return Response.json({ choices: [{ finish_reason: "stop", message }], usage: { total_tokens: 12 } }); };
  try { const out = await minimaxAiTurn(routeRequest, { env, fetcher }); return { kind: "delivered", body: JSON.stringify(out) }; }
  catch (error) { return { kind: "refused", body: String(error?.message ?? error) }; }
}
const asText = (form) => ({ content: "encoded: " + form });
const asTool = (form) => ({ content: "", tool_calls: [{ id: "c1", type: "function", function: { name: "xray_read_design", arguments: JSON.stringify({ levelId: form }) } }] });

for (const [id, make, kind] of CASES) {
  const form = make();
  for (const [where, build] of [["text", asText], ["tool", asTool]]) {
    const r = await throughRoute(build(form));
    const cid = `${id}@${where}`;
    evidence.outcomes.push({ id: cid, outcome: r.kind });
    if (kind === "key") check("refuses-" + cid, r.kind === "refused" && !r.body.includes(KEY) && !containsSecret(r.body, env), { kind: r.kind, body: r.body.slice(0, 90) });
    else if (kind === "gap") { if (r.kind === "refused") check("refuses-" + cid, true, {}); else gap("delivered-" + cid, "the route refuses a reply that carries the key in this form", { sent: String(form).slice(0, 50) }); }
    else check("delivers-" + cid, r.kind === "delivered", { kind: r.kind, body: r.body.slice(0, 90) });
  }
}
check("control-an-offset-base64-text-really-decodes-to-the-key", Buffer.from(b64(pad(1) + KEY + " (end)"), "base64").toString("utf8").includes(KEY), {});
check("control-a-second-layer-text-really-decodes-to-the-key", Buffer.from(Buffer.from(b64(pad(1) + hex(KEY) + " (end)"), "base64").toString("utf8").slice(1).replace(" (end)", ""), "hex").toString("utf8") === KEY, {});
check("control-the-keys-are-unrelated", !containsSecret(env.GEMINI_API_KEY, { MINIMAX_API_KEY: KEY }) && !containsSecret(env.FIRECRAWL_API_KEY, { MINIMAX_API_KEY: KEY }), { note: "each other key is not refused when only the MiniMax key is configured" });

const rowsOf = (kind) => CASES.filter((c) => c[2] === kind).length * 2;
evidence.counts = { checks: evidence.checks.length, passed: evidence.checks.filter((c) => c.pass).length, gaps: evidence.gaps.length, keyRows: rowsOf("key"), gapRows: rowsOf("gap"), controlRows: rowsOf("control") };
const failed = evidence.checks.filter((c) => !c.pass).map((c) => c.id.replace(/^(refuses|delivers)-/, "")).sort();
evidence.failedChecks = failed;
let ok;
if (!brk) ok = failed.length === 0; else ok = JSON.stringify(failed) === JSON.stringify(evidence.predictedRed);
evidence.finishedAt = new Date().toISOString();
if (original) {
  writeFileSync(original.path, original.bytes);
  const restored = execFileSync("git", ["hash-object", brk.file], { cwd: repoRoot, encoding: "utf8" }).trim() === original.blob && Buffer.compare(readFileSync(original.path), original.bytes) === 0 && execFileSync("git", ["diff", "--stat", "--", brk.file], { cwd: repoRoot, encoding: "utf8" }) === "";
  evidence.restored = { [brk.file]: restored };
  evidence.result = ok && restored ? "RED AS EXPECTED" : "UNEXPECTED";
  if (!restored) { console.error("THE BREAK WAS NOT RESTORED: " + brk.file); process.exitCode = 3; }
} else evidence.result = ok ? "PASS" : "FAIL";
writeFileSync(resultPath, JSON.stringify(evidence, null, 2).replace(/[^\x00-\x7f]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")) + "\n");
console.log(`X-10 route second layer ${evidence.result}${red ? " (break " + redArg + ")" : ""} ${JSON.stringify(evidence.counts)}`);
if (red || !ok) { console.log("failed: " + failed.join(", ")); if (red && !ok) console.log("predicted: " + evidence.predictedRed.join(", ")); }
if (!red && !ok) process.exitCode = 1;
if (red && !ok) process.exitCode = process.exitCode || 1;
