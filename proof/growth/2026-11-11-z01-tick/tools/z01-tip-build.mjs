// Z-01 tick-prep (2026-11-11): read a real build of this repository and its build record with code that is not the identity scripts.
//
//   node z01-tip-build.mjs --phase=built-clean|built-dirty --record=<build-identity.json> --tree=<measure-tree json taken when the build started>
//        [--out-dir=.vercel/output] [--result=<json>] [--tamper] [--expect-red=<mutant>]
//   node z01-tip-build.mjs --phase=after-restore --record=<the dirty build's record> --fixtures=<fixtures json> [--result=<json>]
//
// The tree file is written by tools/measure-tree.mjs (a separate implementation of the identity definition, copied unchanged from the
// 2026-10-29 package) BEFORE the build starts. The artifact hashes are taken again here by this file's own walk of the output folder.
// The record is the one `node scripts/build-identity.mjs record` wrote. With --expect-red the result says whether exactly the predicted
// checks failed (z01-tick-predictions.json); the record must then have been written with that mutant served (see z01-red.sh).
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, relative, resolve } from "node:path";
import { hostname } from "node:os";
import { measureTree } from "./measure-tree.mjs";

const repoRoot = resolve(import.meta.dirname, "..", "..", "..", "..");
const arg = (name) => (process.argv.find((a) => a.startsWith(`--${name}=`)) ?? "").slice(name.length + 3);
const phase = arg("phase"), recordPath = resolve(arg("record")), outDir = resolve(repoRoot, arg("out-dir") || ".vercel/output");
const expectRed = arg("expect-red") || null;
const sha256 = (b) => createHash("sha256").update(b).digest("hex");
const git = (args, opts = {}) => spawnSync("git", args, { cwd: repoRoot, encoding: "utf8", maxBuffer: 1 << 28, ...opts });
const record = JSON.parse(readFileSync(recordPath, "utf8"));
const src = record.source ?? {};
const checks = [];
const check = (id, name, fn) => {
  try { const r = fn(); const ok = r === true || (r && typeof r === "object" && r.ok === true); checks.push({ id, name, ok, ...(r && typeof r === "object" ? { detail: r } : {}) }); }
  catch (e) { checks.push({ id, name, ok: false, error: String(e?.message ?? e).slice(0, 300) }); }
};

/** Every file of the output, hashed by this file's own walk. A build-time field the record names is dropped from that JSON file only. */
function ownArtifacts(dir, timeFields) {
  const out = [];
  const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n), s = statSync(p); if (s.isDirectory()) walk(p); else if (s.isFile()) out.push(p); } };
  walk(dir);
  return out.map((p) => {
    const rel = relative(dir, p).replace(/\\/g, "/"), bytes = readFileSync(p);
    let hash = sha256(bytes);
    if (timeFields?.[rel]) { const doc = JSON.parse(bytes.toString("utf8")); for (const f of timeFields[rel]) delete doc[f]; hash = sha256(JSON.stringify(doc)); }
    return { path: rel, bytes: bytes.length, sha256: hash };
  }).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}
/** Which output files hold a text (the identity is baked into the client code as string literals by the wrapper's VITE_ variables). */
function filesHolding(dir, text) {
  const hits = [];
  const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n), s = statSync(p); if (s.isDirectory()) walk(p); else if (/\.(m?js|html)$/.test(n) && readFileSync(p).includes(text)) hits.push(relative(dir, p).replace(/\\/g, "/")); } };
  walk(dir);
  return hits;
}

const evidence = { schema: "xray.z01.tick-build/v1", phase, expectRed, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  headNow: git(["rev-parse", "HEAD"]).stdout.trim(), record: relative(repoRoot, recordPath).replace(/\\/g, "/"),
  recordSource: { commit: src.commit, changedFiles: src.changedFiles, diffSha256: src.diffSha256, changes: src.changes, trackedDiffBytes: src.trackedDiffBytes, changesFile: src.changesFile },
  recordFiles: record.files, recordBytes: record.bytes, recordArtifactsSha256: record.artifactsSha256 };

if (phase === "built-clean" || phase === "built-dirty") {
  const tree = JSON.parse(readFileSync(resolve(arg("tree")), "utf8"));
  evidence.treeAtBuildStart = { commit: tree.commit, changedFiles: tree.changedFiles, diffSha256: tree.diffSha256, entries: tree.entries, measuredAt: tree.measuredAt };
  const now = measureTree(repoRoot);
  evidence.treeNow = { commit: now.commit, changedFiles: now.changedFiles, diffSha256: now.diffSha256 };
  check("tree", "the tree is still the one measured when the build started", () => ({ ok: now.commit === tree.commit && now.changedFiles === tree.changedFiles && now.diffSha256 === tree.diffSha256 }));
  check("commit", "the record's commit is the commit the tree was at when the build started", () => ({ ok: src.commit === tree.commit, record: src.commit, tree: tree.commit }));
  check("count", "the record counts the changed files the independent measurer found", () => ({ ok: src.changedFiles === tree.changedFiles && (src.changes ?? []).length === tree.changedFiles, record: src.changedFiles, tree: tree.changedFiles }));
  check("hash", "the record's diff SHA-256 is the independent measurer's (null for a clean tree)", () => ({ ok: src.diffSha256 === tree.diffSha256, record: src.diffSha256, tree: tree.diffSha256 }));
  check("paths", "the record names the changed paths and statuses the independent measurer found", () => {
    const want = tree.entries.map((e) => `${e.code}|${e.path}`).sort(), got = (src.changes ?? []).map((e) => `${e.status}|${e.path}`).sort();
    return { ok: JSON.stringify(want) === JSON.stringify(got), want, got };
  });
  check("kept", phase === "built-clean" ? "a clean record names no changes file and none lies beside it" : "the changes file beside the record hashes to the recorded diff SHA-256", () => {
    const beside = join(dirname(recordPath), "build-identity.changes");
    if (phase === "built-clean") return { ok: !src.changesFile && !existsSync(beside) };
    const kept = existsSync(join(dirname(recordPath), src.changesFile ?? "-")) ? readFileSync(join(dirname(recordPath), src.changesFile)) : null;
    return { ok: !!kept && sha256(kept) === src.diffSha256, keptBytes: kept?.length ?? null, keptSha256: kept ? sha256(kept) : null };
  });
  check("baked", "the built client code carries the record's commit" + (phase === "built-dirty" ? " and its diff SHA-256" : ""), () => {
    const withCommit = src.commit ? filesHolding(outDir, src.commit) : [];
    const withDiff = src.diffSha256 ? filesHolding(outDir, src.diffSha256) : [];
    return { ok: withCommit.length > 0 && (phase === "built-clean" || withDiff.length > 0), withCommit, withDiff };
  });
  const own = ownArtifacts(outDir, record.buildTimeFields);
  check("artifacts", "every output file, hashed by this file's own walk, has the record's path, size and SHA-256 (and the same count and total bytes)", () => {
    const rec = new Map(record.artifacts.map((a) => [a.path, a])), mine = new Map(own.map((a) => [a.path, a]));
    const missing = [...rec.keys()].filter((p) => !mine.has(p)), extra = [...mine.keys()].filter((p) => !rec.has(p));
    const differ = own.filter((a) => rec.has(a.path) && (rec.get(a.path).sha256 !== a.sha256 || rec.get(a.path).bytes !== a.bytes)).map((a) => a.path);
    const total = own.reduce((n, a) => n + a.bytes, 0);
    return { ok: !missing.length && !extra.length && !differ.length && own.length === record.files && total === record.bytes, files: own.length, bytes: total, missing: missing.slice(0, 10), extra: extra.slice(0, 10), differ: differ.slice(0, 10), differCount: differ.length };
  });
  check("digest", "one SHA-256 over the list (path, size, hash per line), computed here, equals the record's artifactsSha256", () => {
    const h = createHash("sha256"); for (const a of own) h.update(`${a.path}\n${a.bytes}\n${a.sha256}\n`);
    const mine = h.digest("hex"); return { ok: mine === record.artifactsSha256, mine };
  });
  const verify = spawnSync(process.execPath, ["scripts/build-identity.mjs", "verify", recordPath, "--out", outDir], { cwd: repoRoot, encoding: "utf8", env: { ...process.env, NODE_OPTIONS: "" } });
  check("verify", "the project's own verify finds the output identical to the record and its changes file " + (phase === "built-clean" ? "clean" : "matching"), () => {
    const out = JSON.parse(verify.stdout); return { ok: verify.status === 0 && out.identical === true && out.changes === (phase === "built-clean" ? "clean" : "matches"), exit: verify.status, identical: out.identical, changes: out.changes, counts: out.counts };
  });
  if (process.argv.includes("--tamper")) {
    // One flipped byte in the smallest non-JSON output file (build output, ignored by git, put back at once): verify must fail and name it.
    const target = own.filter((a) => a.bytes > 8 && !record.buildTimeFields?.[a.path] && !a.path.endsWith(".json")).sort((a, b) => a.bytes - b.bytes)[0];
    const p = join(outDir, target.path), before = readFileSync(p), bad = Buffer.from(before); bad[Math.floor(bad.length / 2)] ^= 1;
    writeFileSync(p, bad);
    const t = spawnSync(process.execPath, ["scripts/build-identity.mjs", "verify", recordPath, "--out", outDir], { cwd: repoRoot, encoding: "utf8", env: { ...process.env, NODE_OPTIONS: "" } });
    writeFileSync(p, before);
    check("tamper", "one flipped byte in one output file makes verify fail and name that file; the file is put back", () => {
      const out = JSON.parse(t.stdout); return { ok: t.status === 1 && out.changed.includes(target.path) && out.counts.changed === 1 && sha256(readFileSync(p)) === sha256(before), file: target.path, exit: t.status, changed: out.changed };
    });
  }
} else if (phase === "after-restore") {
  const fixtures = JSON.parse(readFileSync(resolve(arg("fixtures")), "utf8"));
  const now = measureTree(repoRoot);
  evidence.treeNow = { commit: now.commit, changedFiles: now.changedFiles, diffSha256: now.diffSha256 };
  const keptPath = join(dirname(recordPath), src.changesFile ?? "-"), kept = existsSync(keptPath) ? readFileSync(keptPath) : null;
  check("clean-now", "the two synthetic changes are put back: the tree is clean at the recorded commit", () => ({ ok: now.changedFiles === 0 && now.commit === src.commit }));
  check("names", "the record still names both uncommitted files with their statuses", () => {
    const got = (src.changes ?? []).map((e) => `${e.status}|${e.path}`).sort(), want = fixtures.expectedChanges.slice().sort();
    return { ok: JSON.stringify(got) === JSON.stringify(want), got, want };
  });
  check("kept", "the kept changes still hash to the recorded diff SHA-256", () => ({ ok: !!kept && sha256(kept) === src.diffSha256 }));
  check("applies", "the kept git diff applies to the recorded commit (git apply --check, nothing written)", () => {
    const r = spawnSync("git", ["apply", "--check", "--binary", "-"], { cwd: repoRoot, input: kept.subarray(0, src.trackedDiffBytes), encoding: "utf8" });
    return { ok: r.status === 0 && kept.subarray(0, src.trackedDiffBytes).includes(Buffer.from(fixtures.appendedLine)), exit: r.status, stderr: (r.stderr || "").slice(0, 200) };
  });
  check("untracked", "the untracked file is in the kept changes byte for byte, at the length the record gives", () => {
    const e = (src.changes ?? []).find((c) => c.status === "??"), marker = Buffer.from(`\nuntracked ${e.path}\n`), at = kept.indexOf(marker, src.trackedDiffBytes);
    const body = kept.subarray(at + marker.length, at + marker.length + e.bytes);
    return { ok: at === src.trackedDiffBytes && e.bytes === Buffer.byteLength(fixtures.untrackedText) && body.toString("utf8") === fixtures.untrackedText };
  });
  const v = spawnSync(process.execPath, ["scripts/build-identity.mjs", "verify", recordPath, "--out", outDir], { cwd: repoRoot, encoding: "utf8", env: { ...process.env, NODE_OPTIONS: "" } });
  check("verify", "verify still finds the output identical and the kept changes matching", () => { const o = JSON.parse(v.stdout); return { ok: v.status === 0 && o.identical && o.changes === "matches", exit: v.status, changes: o.changes }; });
} else { console.error("unknown --phase"); process.exit(2); }

const failed = checks.filter((c) => !c.ok).map((c) => c.id);
let result = failed.length ? "FAIL" : "PASS";
if (expectRed) {
  const predicted = JSON.parse(readFileSync(join(import.meta.dirname, "z01-tick-predictions.json"), "utf8")).mutants[expectRed].predictedRed;
  evidence.predictedRed = predicted;
  result = failed.length === predicted.length && predicted.every((id) => failed.includes(id)) ? "RED AS PREDICTED" : "UNEXPECTED";
}
Object.assign(evidence, { checks, failed, result, finishedAt: new Date().toISOString() });
const resultPath = arg("result");
if (resultPath) writeFileSync(resolve(resultPath), JSON.stringify(evidence, null, 2) + "\n");
for (const c of checks) console.log(`${c.ok ? "ok  " : "RED "} ${c.id.padEnd(10)} ${c.name}${c.error ? "  -- " + c.error : ""}`);
console.log(`${phase}: ${result}; failed [${failed.join(", ")}]`);
process.exitCode = expectRed ? (result === "RED AS PREDICTED" ? 0 : 1) : (failed.length ? 1 : 0);
