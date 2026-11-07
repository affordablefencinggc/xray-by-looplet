// Unit-level expected-red runs for B-12 remaining stores (wk-b12, 2026-11-06): each guard is broken by ONE single replacement, the three suites are run, and exactly the
// predicted tests must fail. The file is restored from the bytes read first; the run requires that git hash-object equals the HEAD blob and `git status -- src` is clean again.
//   node unit/unit-expect-red.mjs   (from the repository root; writes unit/unit-expect-red.json)
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const here = import.meta.dirname, repoRoot = resolve(here, "..", "..", "..", "..");
const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();
const sha = (b) => createHash("sha256").update(b).digest("hex");
const SUITES = ["src/studio/staleRecordGuards.test.ts", "src/studio/staleRecordGuardsScreens.test.ts", "src/studio/staleRecordGuardsCamera.test.ts"];

const T = {
  bcfCreate: "BCF: a stale window's new topic is added to the store another window saved, not put in its place",
  bcfComment: "BCF: a stale comment goes on the topic as it is stored now, with the other window's comment kept",
  bcfImport: "BCF: a stale import is merged into the stored store, the other window's topics kept",
  caps: "capabilities: a stale tick is set on the ticks another window saved, not put in their place",
  alignment: "alignment: a stale save is refused, the newer bytes stay exactly as they were, and the window can save after it reads again",
  location: "location details: a stale save is refused and the other window's details stay",
  perKey: "the remembered bytes are per storage object and per key",
  cam1: "camera: a stale window's recording is refused, the newer bytes stay exactly as they were, and the newer record is shown",
  cam2: "camera: a window that only READ the stored record (it never wrote one) is refused too when another window recorded after that",
  bcfUnreadable: "BCF: unreadable stored bytes are never replaced; a storage that refuses the write leaves the bytes as they were",
  camPrune: "camera: a record that was pruned from storage can be recorded again without being mistaken for another window's",
  bcfScreen: "the BCF issues panel saves through applyBcfChange and never writes the whole store itself",
  capsScreen: "the capabilities checklist sets a tick through applyCapabilityTick and never writes the whole checklist itself",
  locScreen: "the location details dialog remembers what it read and saves only through writeUnlessChangedElsewhere",
  fedScreen: "the federation panel remembers the alignment it read and saves only through writeUnlessChangedElsewhere",
};
const BREAKS = [
  { name: "bcf-merge-not-reread", file: "src/studio/staleRecordGuards.ts", find: "  const stored = loadBcfIssueStore(projectId, storage);", replace: "  const stored = shown; void loadBcfIssueStore; /* UNIT-RED */", red: [T.bcfCreate, T.bcfComment, T.bcfImport, T.bcfUnreadable] /* the same read also keeps unreadable bytes from being replaced (first declared without it: unit-expect-red-attempt1-PREDICTIONS-INCOMPLETE.json) */ },
  { name: "capabilities-merge-not-reread", file: "src/studio/staleRecordGuards.ts", find: "  const stored = readCapabilitiesChecklist(projectId, storage).checks;", replace: "  const stored = shown; void readCapabilitiesChecklist; /* UNIT-RED */", red: [T.caps] },
  { name: "single-record-compare-removed (singleRecordGuard.ts)", file: "src/studio/singleRecordGuard.ts", find: '  try { throwIfChangedInAnotherWindow(storage, key, "The stored record changed in another window."); }\n  catch (error) { if (error instanceof ChangedInAnotherWindowError) return { saved: false, newer: true }; return { saved: false, newer: false }; }', replace: "  /* UNIT-RED: no comparison */", red: [T.alignment, T.location, T.perKey, T.cam1, T.cam2] },
  { name: "shared-compare-removed (lastSeenStoredBytes.ts)", file: "src/studio/lastSeenStoredBytes.ts", find: "  if (storage.getItem(key) !== keys.get(key)) throw new ChangedInAnotherWindowError(message);", replace: "  /* UNIT-RED */", red: [T.alignment, T.location, T.perKey, T.cam1, T.cam2] },
  { name: "camera-guard-bypassed (modelViewSnapshot.ts)", file: "src/studio/modelViewSnapshot.ts", find: "  const result = writeUnlessChangedElsewhere(storage, modelViewRecordKey(next.projectId, next.documentId, next.sourceSha256), () => writeStoredModelView(storage, next));", replace: "  const result: { saved: boolean; newer: boolean } = { saved: writeStoredModelView(storage, next), newer: false }; /* UNIT-RED */", red: [T.cam1, T.cam2] },
  { name: "camera-read-not-remembered (modelViewSnapshot.ts)", file: "src/studio/modelViewSnapshot.ts", find: "    rememberStoredBytes(storage, key, raw);\n    return parseRecord(raw, projectId, documentId, sourceSha256);", replace: "    return parseRecord(raw, projectId, documentId, sourceSha256); /* UNIT-RED */", red: [T.cam1, T.cam2] /* a refusal re-reads the newer record through this function, so cam1's way forward needs it too (attempt 1 declared only cam2) */ },
  { name: "camera-prune-not-forgotten (modelViewSnapshot.ts)", file: "src/studio/modelViewSnapshot.ts", find: "storage.removeItem(key); rememberStoredBytes(storage, key, null); removed++;", replace: "storage.removeItem(key); removed++; /* UNIT-RED */", red: [T.camPrune] },
  { name: "bcf-screen-writes-whole-store (BcfIssuesPanel.tsx)", file: "src/studio/architect/BcfIssuesPanel.tsx", find: "      const saved = applyBcfChange(window.localStorage, project.id, store, change);", replace: "      const saved = { store: { ...store, issues: change.kind === \"create\" ? [change.issue, ...store.issues] : store.issues }, keptOthers: false }; /* UNIT-RED */", red: [T.bcfScreen] },
  { name: "capabilities-screen-writes-whole-checklist (CapabilitiesChecklist.tsx)", file: "src/studio/CapabilitiesChecklist.tsx", find: "      const saved = applyCapabilityTick(localStorage, projectId, checks, id, checked);", replace: "      const saved = { checks: { ...checks, [id]: checked }, keptOthers: false }; /* UNIT-RED */", red: [T.capsScreen] },
  { name: "location-screen-guard-removed (ComponentLocationMaps.tsx)", file: "src/studio/ComponentLocationMaps.tsx", find: "      rememberRead(localStorage, key);\n      next = readLocation(", replace: "      next = readLocation(", red: [T.locScreen] },
  { name: "federation-screen-guard-removed (ModelFederationControls.tsx)", file: "src/studio/ModelFederationControls.tsx", find: "    try { rememberRead(storage(), federationStorageKey(projectId)); setSaved(", replace: "    try { setSaved(", red: [T.fedScreen] },
];

const out = { schema: "xray.b12.remaining.unit-expect-red/v1", head: git(["rev-parse", "HEAD"]), startedAt: new Date().toISOString(), suites: SUITES, runs: [] };
assert.equal(git(["status", "--porcelain", "--", "src"]), "", "refusing to start: src is not clean");
function failures() {
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=spec", ...SUITES], { cwd: repoRoot, encoding: "utf8", maxBuffer: 1 << 26 });
  const text = (r.stdout ?? "") + (r.stderr ?? "");
  // The reporter's marks are the characters with code points 0x2716 (failed test) and 0x2139 (summary line); built from their codes so that this file stays ASCII.
  const FAILED_MARK = String.fromCharCode(0x2716), INFO_MARK = String.fromCharCode(0x2139);
  const failed = [...text.matchAll(new RegExp("^\\s*" + FAILED_MARK + " (.+?) \\(\\d[\\d.]*ms\\)$", "gm"))].map((m) => m[1]);
  const total = Number(text.match(new RegExp(INFO_MARK + " tests (\\d+)"))?.[1] ?? NaN), fail = Number(text.match(new RegExp(INFO_MARK + " fail (\\d+)"))?.[1] ?? NaN);
  return { failed: [...new Set(failed)].sort(), total, fail };
}
for (const b of BREAKS) {
  const path = join(repoRoot, b.file), original = readFileSync(path), text = original.toString("utf8"), blob = git(["rev-parse", "HEAD:" + b.file]);
  assert.equal(text.split(b.find).length - 1, 1, "the break target must occur exactly once in " + b.file + " (" + b.name + ")");
  let result;
  try { writeFileSync(path, text.replace(b.find, () => b.replace), "utf8"); result = failures(); }
  finally { writeFileSync(path, original); }
  const restored = { sha256Equal: sha(readFileSync(path)) === sha(original), blobEqual: git(["hash-object", b.file]) === blob, srcClean: git(["status", "--porcelain", "--", "src"]) === "" };
  const want = [...b.red].sort();
  const ok = JSON.stringify(result.failed) === JSON.stringify(want) && restored.sha256Equal && restored.blobEqual && restored.srcClean;
  out.runs.push({ name: b.name, file: b.file, predictedRed: want, red: result.failed, totalTests: result.total, failCount: result.fail, restored, ok });
  console.log((ok ? "RED-AS-PREDICTED " : "NOT-AS-PREDICTED ") + b.name + " :: " + result.failed.length + " red of " + result.total + (restored.blobEqual && restored.srcClean ? "" : " (RESTORE PROBLEM)"));
  if (!ok) console.log("   predicted: " + JSON.stringify(want) + "\n   actual:    " + JSON.stringify(result.failed));
}
out.finishedAt = new Date().toISOString(); out.result = out.runs.every((r) => r.ok) ? "ALL-RED-AS-PREDICTED" : "NOT-ALL-AS-PREDICTED";
writeFileSync(join(here, "unit-expect-red.json"), JSON.stringify(out, null, 2) + "\n");
console.log(out.result);
process.exitCode = out.result === "ALL-RED-AS-PREDICTED" ? 0 : 1;
