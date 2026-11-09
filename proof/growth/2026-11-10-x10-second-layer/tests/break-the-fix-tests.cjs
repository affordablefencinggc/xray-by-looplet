// Break the second-layer fix on purpose three ways, run the two suites (secretBoundary.test.ts and minimaxAi.server.test.ts), record which tests fail and whether that is what was predicted, restore src byte for byte.
// The predictions are written here BEFORE the run and committed first. wk-b12, 2026-11-10.
//   node break-the-fix-tests.cjs
const fs = require("fs"), cp = require("child_process"), path = require("path");
const repo = path.resolve(__dirname, "..", "..", "..", ".."), f = "src/lib/secretBoundary.ts", p = path.join(repo, f);
const T64 = "a key re-encoded once and placed inside a longer base64 text is found at every byte offset";
const T32 = "a key re-encoded once and placed inside a longer base32 text is found at every byte offset";
const TPC = "a piece of a re-encoded key inside a longer base64 or base32 text is found too";
const TRT = "X-10 fourth pass: a MiniMax reply that carries the key re-encoded once inside a longer base64 or base32 text is refused, in the text and in a tool argument";
const breaks = [
  // The loop that lists the single-layer spellings at offsets is emptied: every second-layer test and the route test go red. The two-layer and ordinary-reply tests stay green.
  ["layer-offsets-not-added", "for (const spelling of offsetSpellings(source, true))", "for (const spelling of ([] as string[]))", [T64, T32, TPC, TRT]],
  // Offset 0 is dropped for the single-layer spellings: only the unit tests that include an aligned lead ("here: " for base64, "note=" for base32) go red; the route test and the piece test use unaligned leads only.
  ["aligned-offset-not-listed", "for (const offset of alsoAligned ? [0, ...offsets] : offsets) {", "for (const offset of offsets) {", [T64, T32]],
  // The single-layer spellings at offsets are matched whole but not by pieces: only the piece test goes red.
  ["layer-pieces-not-added", "for (const source of layerOne) for (const spelling of offsetSpellings(source, true)) { spellings.add(spelling); pieceSources.add(spelling); }", "for (const source of layerOne) for (const spelling of offsetSpellings(source, true)) { spellings.add(spelling); }", [TPC]],
];
if (!process.argv.includes("--run")) { console.log(JSON.stringify(breaks.map((b) => ({ break: b[0], predicted: b[3] })), null, 2)); process.exit(0); }
const orig = fs.readFileSync(p), blob = cp.execFileSync("git", ["hash-object", f], { cwd: repo, encoding: "utf8" }).trim();
const run = () => {
  const r = cp.spawnSync(process.execPath, ["--experimental-strip-types", "--test", "src/lib/secretBoundary.test.ts", "src/lib/minimaxAi.server.test.ts"], { cwd: repo, encoding: "utf8", timeout: 240000 });
  const out = (r.stdout || "") + (r.stderr || "");
  const MARK_FAIL = String.fromCharCode(0x2716), MARK_INFO = String.fromCharCode(0x2139);
  const failing = [...new Set((out.match(new RegExp("^" + MARK_FAIL + " .*? [(]", "gm")) || []).map((s) => s.slice(2, -2)).filter((s) => s !== "failing tests:"))];
  return { failing, pass: (out.match(new RegExp("^" + MARK_INFO + " pass ([0-9]+)", "m")) || [])[1], fail: (out.match(new RegExp("^" + MARK_INFO + " fail ([0-9]+)", "m")) || [])[1] };
};
const results = [];
for (const [id, from, to, predicted] of breaks) {
  const text = orig.toString("utf8");
  if (text.split(from).length !== 2) throw new Error("anchor " + id);
  fs.writeFileSync(p, text.replace(from, () => to));
  let r;
  try { r = run(); } finally { fs.writeFileSync(p, orig); }
  const restored = cp.execFileSync("git", ["hash-object", f], { cwd: repo, encoding: "utf8" }).trim() === blob && cp.execFileSync("git", ["diff", "--stat", "--", f], { cwd: repo, encoding: "utf8" }) === "";
  const matches = JSON.stringify([...r.failing].sort()) === JSON.stringify([...predicted].sort());
  results.push({ break: id, predicted, ...r, predictionMatches: matches, restored });
  console.log(id, "failing", r.failing.length, "predicted", predicted.length, "match", matches, "restored", restored);
}
fs.writeFileSync(path.join(__dirname, "break-the-fix-red-runs.json"), JSON.stringify(results, null, 2).replace(/[^\x00-\x7f]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")) + "\n");
console.log("done");
