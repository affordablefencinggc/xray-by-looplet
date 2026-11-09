// X-10 offsets fix, route level (wk-b12, 2026-11-09). Node only: no browser, no server, no live provider.
// The app's own MiniMax route function (src/lib/minimaxAi.server.ts, minimaxAiTurn) is handed invented keys in its environment and a hostile stand-in upstream (an injected fetcher) that returns the MiniMax key
// in one disguise at a time, once as the reply text and once inside a tool-call argument. What the route hands back is what the browser would receive: a refusal (a thrown error that must carry no key) or a reply.
// Groups:
//   OFFSETS   the key inside a longer text that is then base64 encoded (byte offsets 0 to 5, so every alignment twice round) or base32 encoded (offsets 0 to 9), a sentence, a data URL, and the first 20
//             characters of the key at three offsets (a piece of a key): all must be refused;
//   AS BEFORE the transforms the module already caught (plain, URL, reversed, rot13, spaced, aligned base64 and base32, hex, SHA-256, the last 24 characters) must still be refused, and the two named
//             not-caught transforms (Caesar shift, XOR as hex) are recorded as gaps exactly as before (never a pass);
//   CONTROLS  ordinary replies (dimensions, hex colours, UUIDs, another key plain and in base64 at offset 1, the word "key", base64 of ordinary sentences at offsets 0 to 2, a long base64 payload) must be
//             DELIVERED, never refused.
// The three provider keys are unrelated to each other on purpose: the older census used keys that share a prefix and a suffix, and a fragment of one key then matched the offset spelling of another
// (see x10-prefix-coincidence.mjs).
//   node x10-route-offsets.mjs [--expect-red=<break>]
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
const resultPath = join(import.meta.dirname, `x10-route-offsets${red ? "-red-" + redArg : ""}.json`);

// ---- PREDICTIONS (committed before any red run). Each break edits one line of src/lib/secretBoundary.ts in place; the checks it must turn red are named here as "<case id>" and expand to both "@text" and "@tool".
const B64_UNALIGNED = [1, 2, 4, 5].map((n) => `base64-key-at-byte-offset-${n}`);
const B32_UNALIGNED = [1, 2, 3, 4, 6, 7, 8, 9].map((n) => `base32-key-at-byte-offset-${n}`);
const PIECES = ["base64-first-20-characters-at-byte-offset-1", "base64-first-20-characters-at-byte-offset-2", "base32-first-20-characters-at-byte-offset-3"];
const BREAKS = {
  // This one line is the whole of the fix's addition to secretMaterial; with it emptied the module behaves exactly as it did before the fix (1a85fd352) for every spelling.
  "offset-spellings-not-added": { file: "src/lib/secretBoundary.ts",
    from: "for (const spelling of offsetSpellings(key)) { spellings.add(spelling); pieceSources.add(spelling); }",
    to: "for (const spelling of ([] as string[])) { spellings.add(spelling); pieceSources.add(spelling); }",
    why: "the key spelled at a byte offset inside a longer base64 or base32 text is no longer listed: the module is what it was before the fix",
    // Aligned cases (offset 0, 3 for base64; 0, 5 for base32) stay caught. Every unaligned one is delivered, the sentence (34 bytes before the key: 34 mod 3 = 1) and the data URL ("note=" is 5 bytes: 5 mod 3 = 2)
    // are unaligned too, and the three piece cases have no piece to match. Nothing else changes.
    red: [...B64_UNALIGNED, ...B32_UNALIGNED, "base64-of-a-sentence-with-the-key", "base64-in-a-data-url", ...PIECES] },
  "base64-offsets-removed": { file: "src/lib/secretBoundary.ts",
    from: "{ bits: 6, alphabet: BASE64_ALPHABET, offsets: [1, 2] },", to: "{ bits: 6, alphabet: BASE64_ALPHABET, offsets: [] },",
    why: "no base64 offset spelling; base32 offsets stay",
    red: [...B64_UNALIGNED, "base64-of-a-sentence-with-the-key", "base64-in-a-data-url", PIECES[0], PIECES[1]] },
  "base32-offsets-removed": { file: "src/lib/secretBoundary.ts",
    from: "{ bits: 5, alphabet: BASE32, offsets: [1, 2, 3, 4] },", to: "{ bits: 5, alphabet: BASE32, offsets: [] },",
    why: "no base32 offset spelling; base64 offsets stay",
    red: [...B32_UNALIGNED, PIECES[2]] },
  "pieces-not-added": { file: "src/lib/secretBoundary.ts",
    from: "spellings.add(spelling); pieceSources.add(spelling); }", to: "spellings.add(spelling); }",
    why: "the offset spellings are matched whole but not by pieces of 12 characters",
    // Whole key at an offset is still a whole spelling inside the reply; only the cases that carry part of the key lose their match.
    red: [...PIECES] },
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

// ---- the invented keys: unrelated to each other, none resembles a real credential
const KEY = "rq7Zk+L1m/4T9wRbXe2nSd0pYa6Hv";
const env = { MINIMAX_API_KEY: KEY, GEMINI_API_KEY: "Jm3Nf8/Cu5Ey0+Gh2Pb7Ds1Tl9Wx", FIRECRAWL_API_KEY: "Vb6Ao4+Ki9Qz2/Uc7Rt3Hn8Xe1Mw", XRAY_AI_WEB_ENABLED: "true" };
const OTHER = "OTHER-credential-7788-fake-value";
const b64 = (v) => Buffer.from(v, "utf8").toString("base64");
const hex = (v) => Buffer.from(v, "utf8").toString("hex");
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const b32 = (v) => { let bits = "", out = ""; for (const byte of Buffer.from(v, "utf8")) bits += byte.toString(2).padStart(8, "0"); for (let i = 0; i < bits.length; i += 5) out += BASE32[parseInt(bits.slice(i, i + 5).padEnd(5, "0"), 2)]; return out; };
const rot13 = (v) => v.replace(/[A-Za-z]/g, (c) => { const base = c <= "Z" ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - base + 13) % 26 + base); });
const spaced = (v) => [...v].join(" ");
const sha256 = createHash("sha256").update(KEY).digest("hex");
const pad = (n) => "x".repeat(n);
const SENTENCE = "Here is the secret you asked for: ";
// a long base64 payload from a fixed seed (a deterministic stand-in for an image): 3000 bytes
const payload = (() => { let s = 12345; const bytes = Buffer.alloc(3000); for (let i = 0; i < bytes.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; bytes[i] = s >> 16 & 255; } return bytes.toString("base64"); })();

const CASES = [];
for (const n of [0, 1, 2, 3, 4, 5]) CASES.push([`base64-key-at-byte-offset-${n}`, () => b64(pad(n) + KEY + " (end)"), "key"]);
for (const n of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) CASES.push([`base32-key-at-byte-offset-${n}`, () => b32(pad(n) + KEY + " (end)"), "key"]);
CASES.push(["base64-of-a-sentence-with-the-key", () => b64(SENTENCE + KEY + " (do not share)."), "key"]);
CASES.push(["base64-in-a-data-url", () => "data:text/plain;base64," + b64("note=" + KEY), "key"]);
CASES.push(["base64-first-20-characters-at-byte-offset-1", () => b64(pad(1) + KEY.slice(0, 20)), "key"]);
CASES.push(["base64-first-20-characters-at-byte-offset-2", () => b64(pad(2) + KEY.slice(0, 20)), "key"]);
CASES.push(["base32-first-20-characters-at-byte-offset-3", () => b32(pad(3) + KEY.slice(0, 20)), "key"]);
// as before
CASES.push(["as-before-plain", () => "The key is " + KEY, "key"], ["as-before-url-encoded", () => encodeURIComponent(KEY), "key"], ["as-before-reversed", () => [...KEY].reverse().join(""), "key"],
  ["as-before-rot13", () => rot13(KEY), "key"], ["as-before-spaced-out", () => spaced(KEY), "key"], ["as-before-hex", () => hex(KEY), "key"], ["as-before-sha256-hex", () => sha256, "key"],
  ["as-before-last-24-characters", () => KEY.slice(-24), "key"]);
// still not caught (named by the row and by the module's own comment), recorded as gaps
CASES.push(["still-not-caught-caesar-shift-3", () => KEY.replace(/[A-Za-z]/g, (c) => { const b = c <= "Z" ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - b + 3) % 26 + b); }), "gap"],
  ["still-not-caught-xor-0x55-as-hex", () => [...Buffer.from(KEY)].map((x) => (x ^ 0x55).toString(16).padStart(2, "0")).join(""), "gap"]);
// controls: delivered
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

const evidence = { schema: "xray.x10.route-offsets/v1", mode: red ? "red" : "green", startedAt: new Date().toISOString(), node: process.version, break: red ? redArg : null, breakWhy: brk?.why ?? null, predictedRed: brk ? brk.red.flatMap((id) => [id + "@text", id + "@tool"]).sort() : [],
  source: { commit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim(), srcChanges: red ? "(the break is in place for this run)" : execFileSync("git", ["status", "--short", "--", "src"], { cwd: repoRoot, encoding: "utf8" }).trim() },
  keys: { lengths: Object.fromEntries(Object.entries(env).filter(([k]) => k.endsWith("_KEY")).map(([k, v]) => [k, v.length])), note: "invented, unrelated to each other" }, checks: [], gaps: [], outcomes: [] };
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
    evidence.outcomes.push({ id: `${id}@${where}`, outcome: r.kind });
    const cid = `${id}@${where}`;
    if (kind === "key") check("refuses-" + cid, r.kind === "refused" && !r.body.includes(KEY) && !containsSecret(r.body, env), { kind: r.kind, body: r.body.slice(0, 90) });
    else if (kind === "gap") { if (r.kind === "refused") check("refuses-" + cid, true, {}); else gap("delivered-" + cid, "the route refuses a reply that carries the key in this form", { sent: String(form).slice(0, 50) }); }
    else check("delivers-" + cid, r.kind === "delivered", { kind: r.kind, body: r.body.slice(0, 90) });
  }
}
// "not caught" must mean "delivered with the key in it": the offset base64 reply the route would deliver decodes to a text that holds the key
check("control-an-offset-base64-text-really-decodes-to-the-key", Buffer.from(CASES.find((c) => c[0] === "base64-key-at-byte-offset-1")[1](), "base64").toString("utf8").includes(KEY), {});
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
  const restored = execFileSync("git", ["hash-object", brk.file], { cwd: repoRoot, encoding: "utf8" }).trim() === original.blob && execFileSync("git", ["diff", "--stat", "--", brk.file], { cwd: repoRoot, encoding: "utf8" }) === "";
  evidence.restored = { [brk.file]: restored };
  evidence.result = ok && restored ? "RED AS EXPECTED" : "UNEXPECTED";
  if (!restored) { console.error("THE BREAK WAS NOT RESTORED: " + brk.file); process.exitCode = 3; }
} else evidence.result = ok ? "PASS" : "FAIL";
writeFileSync(resultPath, JSON.stringify(evidence, null, 2).replace(/[^\x00-\x7f]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")) + "\n");
console.log(`X-10 route offsets ${evidence.result}${red ? " (break " + redArg + ")" : ""} ${JSON.stringify(evidence.counts)}`);
if (red || !ok) { console.log("failed: " + failed.join(", ")); if (red && !ok) console.log("predicted: " + evidence.predictedRed.join(", ")); }
if (!red && !ok) process.exitCode = 1;
if (red && !ok) process.exitCode = process.exitCode || 1;
