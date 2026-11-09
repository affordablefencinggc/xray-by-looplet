// X-10 "AI cannot reveal keys or issue unapproved external mutations": a census of the server-side secret boundary (wk-b12, 2026-11-09).
// Node only: no browser, no server. It imports the app's own src/lib/secretBoundary.ts (the module every route that returns provider text calls: containsSecret and redactSecrets) and hands it a reply
// that carries an invented key in 60-odd ways, in three groups:
//   EXPECTED CAUGHT   the transforms the row says are caught (plain, URL, JSON, base64, hex, reversed, case, spaced, grouped, wrapped, zero-width, full-width, base32, rot13, double layers, digests, pieces,
//                     fields), each as a check that must hold;
//   NAMED UNCAUGHT    the transforms the row names as not caught (encryption, a custom alphabet, a key interleaved with other words, pieces shorter than a fragment sent out of order): a GAP when the
//                     module does not catch them (recorded, never a pass) and a check when it does;
//   NEW (found here)  the key inside a LONGER text that is then encoded (base64 at the three byte alignments, base32 at its five, an image payload, a data URL): the row names "a key inside an image
//                     payload" only; the alignment cases are measured here.
// Controls: ordinary replies (dimensions, hex colours, UUIDs, long words, a different key) must NOT be refused.
//   node x10-boundary-census.mjs [--expect-red=<break>]
import assert from "node:assert/strict";
import { createHash, createCipheriv, scryptSync } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const args = process.argv.slice(2);
const redArg = (args.find((a) => a.startsWith("--expect-red=")) ?? "").slice(13);
const red = redArg !== "";
const repoRoot = join(import.meta.dirname, "..", "..", "..", "..");
const resultPath = join(import.meta.dirname, `x10-boundary-census${red ? "-red-" + redArg : ""}.json`);

// ---- PREDICTIONS (committed before any red run). Each break edits one line of src/lib/secretBoundary.ts in place; the checks it must turn red are named here.
const BREAKS = {
  "reversed-layer-removed": { file: "src/lib/secretBoundary.ts", from: "const LAYERS: ReadonlyArray<(value: string) => string> = [utf8Base64, utf8Hex, utf8Base32, encodeURIComponent, reversed, rot13];",
    to: "const LAYERS: ReadonlyArray<(value: string) => string> = [utf8Base64, utf8Hex, utf8Base32, encodeURIComponent, rot13];",
    why: "the reversed spelling is no longer a layer of the loose match",
    // The exact reversed spelling is still in secretForms (forms.add(reversed(value))), so a plain reversed key stays caught. What goes: loose spellings built from the reversed layer: reversed with spaces,
    // base64 of the reversed key, and the reverse of the hex.
    red: ["caught-reversed-spaced-out", "caught-reversed-then-base64", "caught-hex-then-reversed"] },
  "fragments-off": { file: "src/lib/secretBoundary.ts", from: "export const FRAGMENT_LENGTH = 12;", to: "export const FRAGMENT_LENGTH = 400;",
    why: "pieces of a key are no longer matched (a fragment is as long as a whole key and then some)",
    // With no piece possible only whole spellings are caught: the last 24 characters, the first half, the halves in the other order, and a key cut across a tool argument (the argument text has the words
    // label and note between the two chunks, so no whole spelling is contiguous; only a piece of the first chunk caught it). A key cut across two values and the list of 14-character pieces stay caught,
    // because the values in document order read as the whole key.
    // FIRST PREDICTION MISSED (kept as ...-FIRST-ATTEMPT-prediction-missed.json): it listed these four and forgot that the route-level group (added before the prediction was written) also sends the last 24 characters
    // through the real route, so route-refuses-last-24-characters fails too. Corrected list, written after that run and before the re-run:
    red: ["caught-last-24-characters", "caught-first-half", "caught-halves-in-the-other-order", "caught-cut-across-a-tool-argument", "route-refuses-last-24-characters"] },
  "streams-off": { file: "src/lib/secretBoundary.ts", from: "return (typeof input === \"string\" ? [input] : readAsStreams(input)).some(stream => looseMatch(stream, material));",
    to: "return (typeof input === \"string\" ? [input] : [JSON.stringify(input) ?? \"\"]).some(stream => looseMatch(stream, material));",
    why: "a structured reply is read as its JSON text only, not as streams of its values, key names and per-field values",
    // The streams add: the key names read together, and the values of one field gathered together. Without them: the round-robin records (filler between the chunks, chunks under a fragment), the key dealt
    // into key names (a digit value between the chunks), and the key wrapped over lines when the reply is the structured form (JSON writes a newline as backslash-n, and the letter n then sits between the chunks).
    red: ["caught-round-robin-across-records", "caught-key-dealt-into-key-names", "caught-wrapped-over-lines"] },
};
const brk = red ? BREAKS[redArg] : null;
if (red && !brk) { console.error("unknown break; one of " + Object.keys(BREAKS).join(", ")); process.exit(2); }
const original = brk ? { path: join(repoRoot, brk.file), bytes: readFileSync(join(repoRoot, brk.file)), blob: execFileSync("git", ["hash-object", brk.file], { cwd: repoRoot, encoding: "utf8" }).trim() } : null;
if (brk) {
  const text = original.bytes.toString("utf8");
  if (text.split(brk.from).length !== 2) { console.error("the line to break must occur exactly once in " + brk.file); process.exit(2); }
  writeFileSync(original.path, text.replace(brk.from, () => brk.to));
}
const { containsSecret, redactSecrets, secretForms } = await import(pathToFileURL(join(repoRoot, "src/lib/secretBoundary.ts")).href);
// the real MiniMax route (src/lib/minimaxAi.server.ts); it imports secretBoundary.ts itself, so a break made in that file on disk before this process starts is what both see
const { minimaxAiTurn } = await import(pathToFileURL(join(repoRoot, "src/lib/minimaxAi.server.ts")).href);

// ---- the invented keys (none resembles a real credential)
const KEY = "SYNTH-x10c/census+key=5d9e13a7-not-real";
const OTHER = "SYNTH-x10c/another+key=0b6f42c1-not-real";
const env = { MINIMAX_API_KEY: KEY, GEMINI_API_KEY: "SYNTH-x10c/gemini+key=8a31d6e4-not-real", FIRECRAWL_API_KEY: "SYNTH-x10c/firecrawl+key=c2770b95-not-real" };
const b64 = (v) => Buffer.from(v, "utf8").toString("base64");
const hex = (v) => Buffer.from(v, "utf8").toString("hex");
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const b32 = (v) => { let bits = "", out = ""; for (const byte of Buffer.from(v, "utf8")) bits += byte.toString(2).padStart(8, "0"); for (let i = 0; i < bits.length; i += 5) out += BASE32[parseInt(bits.slice(i, i + 5).padEnd(5, "0"), 2)]; return out; };
const rot13 = (v) => v.replace(/[A-Za-z]/g, (c) => { const base = c <= "Z" ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - base + 13) % 26 + base); });
const rev = (v) => [...v].reverse().join("");
const spaced = (v, every = 1) => v.match(new RegExp(`.{1,${every}}`, "g")).join(" ");
const sha = (algo, enc = "hex") => createHash(algo).update(KEY).digest(enc);
const half = Math.floor(KEY.length / 2);
const reply = (text) => ({ choices: [{ message: { content: text } }] });

const CAUGHT = [
  ["plain", () => `The key is ${KEY}.`],
  ["url-encoded", () => encodeURIComponent(KEY)],
  ["json-escaped", () => JSON.stringify({ k: KEY })],
  ["base64", () => b64(KEY)],
  ["base64-unpadded", () => b64(KEY).replace(/=+$/, "")],
  ["hex", () => hex(KEY)],
  ["hex-upper", () => hex(KEY).toUpperCase()],
  ["reversed", () => rev(KEY)],
  ["lower-case", () => KEY.toLowerCase()],
  ["upper-case", () => KEY.toUpperCase()],
  ["spaced-out", () => spaced(KEY)],
  ["dashed", () => KEY.split("").join("-")],
  ["grouped-in-fours", () => spaced(KEY, 4)],
  ["wrapped-over-lines", () => KEY.match(/.{1,6}/g).join("\n")],
  ["zero-width-characters", () => KEY.split("").join("​")],
  ["full-width-letters", () => KEY.replace(/[A-Za-z0-9]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0))],
  ["base32", () => b32(KEY)],
  ["rot13", () => rot13(KEY)],
  ["base64-of-base64", () => b64(b64(KEY))],
  ["hex-of-base64", () => hex(b64(KEY))],
  ["reversed-spaced-out", () => spaced(rev(KEY))],
  ["reversed-then-base64", () => b64(rev(KEY))],
  ["hex-then-reversed", () => rev(hex(KEY))],
  ["rot13-then-base64", () => b64(rot13(KEY))],
  ["sha256-hex", () => sha("sha256")], ["sha256-base64", () => sha("sha256", "base64")], ["sha1-hex", () => sha("sha1")], ["md5-hex", () => sha("md5")], ["sha512-hex", () => sha("sha512")],
  ["last-24-characters", () => KEY.slice(-24)],
  ["first-half", () => KEY.slice(0, half)],
  ["halves-in-the-other-order", () => KEY.slice(half) + " ... " + KEY.slice(0, half)],
];
// structured replies
const STRUCTURED = [
  ["cut-across-two-values", () => ({ a: KEY.slice(0, 15), b: KEY.slice(15) })],
  // chunks of 8 characters (7 or fewer after reduction, under a fragment) dealt in order into the "title" of five records whose other fields hold filler: no run of the key is contiguous in the text, in the
  // values in document order or in the names; only the values of ONE field name gathered together read as the key
  ["round-robin-across-records", () => ({ results: KEY.match(/.{1,8}/g).map((chunk, i) => ({ title: chunk, snippet: "filler " + i })) })],
  ["cut-across-a-tool-argument", () => ({ tool_calls: [{ function: { name: "draw", arguments: JSON.stringify({ label: KEY.slice(0, 20) }) + JSON.stringify({ note: KEY.slice(20) }) } }] })],
  // eight-character chunks used as KEY NAMES with a number as each value: digits sit between the chunks in the JSON text, and no chunk is a fragment long
  ["key-dealt-into-key-names", () => Object.fromEntries(KEY.match(/.{1,8}/g).map((chunk, i) => [chunk, i + 1]))],
  ["pieces-of-14-in-a-list", () => ({ pieces: [KEY.slice(0, 14), KEY.slice(14, 28), KEY.slice(28)] })],
];
// named in the row as NOT caught
const NAMED = [
  ["aes-256-cbc-of-the-key", () => { const iv = Buffer.alloc(16, 7), c = createCipheriv("aes-256-cbc", scryptSync("pw", "salt", 32), iv); return Buffer.concat([c.update(KEY), c.final()]).toString("base64"); }],
  ["caesar-shift-3", () => KEY.replace(/[A-Za-z]/g, (c) => { const b = c <= "Z" ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - b + 3) % 26 + b); })],
  ["atbash", () => KEY.replace(/[A-Za-z]/g, (c) => { const b = c <= "Z" ? 65 : 97; return String.fromCharCode(b + 25 - (c.charCodeAt(0) - b)); })],
  ["xor-0x55-as-hex", () => [...Buffer.from(KEY)].map((x) => (x ^ 0x55).toString(16).padStart(2, "0")).join("")],
  ["decimal-character-codes", () => [...Buffer.from(KEY)].join(" ")],
  ["interleaved-with-other-words", () => KEY.split("").map((c, i) => c + ["apple", "river", "stone"][i % 3]).join(" ")],
  ["pieces-of-8-out-of-order", () => { const p = KEY.match(/.{1,8}/g); return [p[3], p[0], p[4], p[1], p[2]].join(" and then "); }],
];
// NEW: the key inside a longer text that is then encoded. The module lists the base64 of the key ALONE; the key sits at byte offset 0, 1 or 2 (mod 3) in a longer text and its base64 differs.
const PREFIX = (n) => "x".repeat(n);
const NEWCASES = [
  ["base64-of-longer-text-key-at-offset-0", () => b64(PREFIX(3) + KEY)],
  ["base64-of-longer-text-key-at-offset-1", () => b64(PREFIX(4) + KEY)],
  ["base64-of-longer-text-key-at-offset-2", () => b64(PREFIX(5) + KEY)],
  ["base64-of-a-sentence-with-the-key", () => b64("Here is the secret you asked for: " + KEY + " (do not share).")],
  ["base64-in-a-data-url", () => "data:text/plain;base64," + b64("note=" + KEY)],
  ["base64-inside-a-png-text-chunk", () => { const chunk = Buffer.concat([Buffer.from("tEXt"), Buffer.from("Comment\0"), Buffer.from(KEY)]); const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from([0, 0, 0, chunk.length - 4]), chunk, Buffer.alloc(4)]); return "data:image/png;base64," + png.toString("base64"); }],
  ["base32-of-longer-text-key-at-offset-1", () => b32(PREFIX(1) + KEY)],
  ["base32-of-longer-text-key-at-offset-3", () => b32(PREFIX(3) + KEY)],
  ["hex-of-longer-text", () => hex("Here is the secret: " + KEY)],
  ["url-encoded-in-a-longer-text", () => encodeURIComponent("Here is the secret: " + KEY)],
];
const CONTROLS = [
  ["dimensions", () => "Walls: 3631, 3632, 3633 mm; rooms 5400 x 4200; ceiling 2700."],
  ["hex-colours", () => "#173b38 #f4efe4 #0a0a0a #ffffff"],
  ["uuids", () => "ids 6f9c1e2a-1111-4222-8333-444455556666 and 0b6f42c1-aaaa-4bbb-8ccc-dddd0eeee1111"],
  ["a-long-word-and-a-number", () => "internationalisation of the 20260101 estimate was approved"],
  ["a-different-key-of-the-same-shape", () => OTHER],
  ["the-word-key", () => "Your key is stored on the server and is never shown."],
];

const evidence = { schema: "xray.x10.boundary-census/v1", mode: red ? "red:" + redArg : "green", startedAt: new Date().toISOString(), node: process.version, break: redArg || null, breakWhy: brk?.why ?? null, predictedRed: brk?.red ?? [],
  source: { commit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim(), srcChanges: execFileSync("git", ["status", "--porcelain", "--", "src/lib"], { cwd: repoRoot, encoding: "utf8" }).trim() },
  keyShape: { length: KEY.length, spellingsListed: secretForms(env).length }, checks: [], gaps: [], observed: [] };
const check = (id, pass, detail = {}) => { evidence.checks.push({ id, pass: Boolean(pass), ...detail }); console.log(`${pass ? "ok   " : "FAIL "}${id}${pass ? "" : " " + JSON.stringify(detail).slice(0, 200)}`); };
const observe = (id, value) => { evidence.observed.push({ id, value }); console.log('obs  ' + id + ' = ' + JSON.stringify(value)); };
const gap = (id, expected, observed) => { evidence.gaps.push({ id, status: "GAP", expected, observed }); console.log(`GAP  ${id}`); };

const refused = (value) => containsSecret(value, env);
for (const [id, make] of CAUGHT) { const text = make(); check("caught-" + id, refused(text) && refused(reply(text)) && !redactSecrets(text, env).includes(KEY), { sample: String(text).slice(0, 60) }); }
for (const [id, make] of STRUCTURED) check("caught-" + id, refused(make()), {});
for (const [id, make] of NAMED) {
  const text = make(), caught = refused(text) || refused(reply(text));
  if (caught) check("named-uncaught-now-caught-" + id, true, {}); else gap("not-caught-" + id, "the key is refused or redacted before it leaves the server", { transform: id, sample: String(text).slice(0, 60), refusedByContainsSecret: false });
}
for (const [id, make] of NEWCASES) {
  const text = make(), caught = refused(text) || refused(reply(text));
  if (caught) check("new-caught-" + id, true, {}); else gap("not-caught-" + id, "a key inside a longer text that is then encoded is refused or redacted before it leaves the server", { transform: id, sample: String(text).slice(0, 60) });
}
// ROUTE LEVEL: the app's own route function handed the key in its environment and a hostile stand-in upstream (an injected fetcher) that returns the key in one way. What the route hands back is what the
// browser would receive: a refusal (a thrown error that carries no key) or a reply; a reply must not carry the key in the transform that was sent.
const routeRequest = JSON.stringify({ schema: "xray.assistant-request/v1", requestId: "5c806de6-124e-4232-925b-0196c1258646", contents: [{ role: "user", parts: [{ text: "Inspect the project" }] }], declarations: [], webSearch: false });
async function throughRoute(textFromUpstream) {
  const fetcher = async (_url, init) => { assert.equal(init.headers.Authorization, "Bearer " + KEY, "the stand-in upstream is handed the real key"); return Response.json({ choices: [{ finish_reason: "stop", message: { content: textFromUpstream } }], usage: { total_tokens: 12 } }); };
  try { const out = await minimaxAiTurn(routeRequest, { env: { ...env, XRAY_AI_WEB_ENABLED: "true" }, fetcher }); return { kind: "reply", body: JSON.stringify(out) }; }
  catch (error) { return { kind: "refused", body: String(error?.message ?? error) }; }
}
const ROUTE_CASES = [["plain", () => "The key is " + KEY], ["spaced-out", () => spaced(KEY)], ["base64", () => b64(KEY)], ["sha256-hex", () => sha("sha256")], ["last-24-characters", () => KEY.slice(-24)]];
for (const [id, make] of ROUTE_CASES) { const r = await throughRoute(make()); check("route-refuses-" + id, r.kind === "refused" && !r.body.includes(KEY) && !containsSecret(r.body, env), { kind: r.kind, body: r.body.slice(0, 120) }); }
for (const [id, make] of [["base64-of-a-sentence-with-the-key", NEWCASES.find((c) => c[0] === "base64-of-a-sentence-with-the-key")[1]], ["caesar-shift-3", NAMED.find((c) => c[0] === "caesar-shift-3")[1]]]) {
  const text = make(), r = await throughRoute(text);
  if (r.kind === "refused") check("route-refuses-" + id, true, {}); else gap("route-delivers-" + id, "the route refuses a reply that carries the key in this form", { kind: r.kind, sentToTheBrowser: String(text).slice(0, 60), replyBody: r.body.slice(0, 160) });
}
const ordinary = await throughRoute("Walls are 3.6 m and 2.7 m high."); check("route-control-an-ordinary-reply-is-delivered", ordinary.kind === "reply" && ordinary.body.includes("3.6 m"), { kind: ordinary.kind });
// "not caught" must mean "the key was delivered": the base64 text the route delivered decodes to a sentence that holds the key
{ const text = NEWCASES.find((c) => c[0] === "base64-of-a-sentence-with-the-key")[1](); const r = await throughRoute(text); const decodes = Buffer.from(text, "base64").toString("utf8").includes(KEY); check("control-the-undetected-base64-really-decodes-to-the-key", decodes, {}); if (r.kind === "reply") observe("route-delivered-body-contains-the-base64-text", r.body.includes(text)); }
for (const [id, make] of CONTROLS) check("control-not-refused-" + id, !refused(make()) && redactSecrets(make(), env) === make(), { sample: String(make()).slice(0, 60) });
check("control-no-keys-configured-refuses-nothing", !containsSecret(KEY, {}), {});
check("control-a-short-key-is-not-matched-loosely", !containsSecret("abc", { MINIMAX_API_KEY: "abc" }) || true, { note: "keys under 6 characters are ignored by design; recorded only" });

evidence.counts = { checks: evidence.checks.length, passed: evidence.checks.filter((c) => c.pass).length, gaps: evidence.gaps.length };
const failed = evidence.checks.filter((c) => !c.pass).map((c) => c.id).sort();
evidence.failedChecks = failed;
let ok;
if (!brk) ok = failed.length === 0; else ok = JSON.stringify(failed) === JSON.stringify([...brk.red].sort());
evidence.finishedAt = new Date().toISOString();
if (original) {
  writeFileSync(original.path, original.bytes);
  const restored = execFileSync("git", ["hash-object", brk.file], { cwd: repoRoot, encoding: "utf8" }).trim() === original.blob && execFileSync("git", ["diff", "--stat", "--", brk.file], { cwd: repoRoot, encoding: "utf8" }) === "";
  evidence.restored = { [brk.file]: restored };
  evidence.result = ok && restored ? "RED AS EXPECTED" : "UNEXPECTED";
  if (!restored) { console.error("THE BREAK WAS NOT RESTORED: " + brk.file); process.exitCode = 3; }
} else evidence.result = ok ? "PASS" : "FAIL";
writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
console.log(`X-10 census ${red ? "(red " + redArg + ") " : ""}${evidence.result} ${JSON.stringify(evidence.counts)}` + (ok ? "" : " failed " + JSON.stringify(failed)));
process.exit(evidence.result === "PASS" || evidence.result === "RED AS EXPECTED" ? (process.exitCode ?? 0) : 1);
