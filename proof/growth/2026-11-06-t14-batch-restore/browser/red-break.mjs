// T-14 expected-red runs: one deliberate one-line source break per layer, the journey run against it, the source restored byte for byte.
//   node red-break.mjs <base url> <name> [<name> ...]     names: B1 B2 B3 B4 B5 B6  (or "all")
// For each break: the file's blob hash is recorded, the text must match exactly once, the dev server is given 3.5 s to reload the module, the whole journey
// (S1 to S5, both sizes) runs with --expect-red, then the file is rewritten from HEAD in a finally block and its blob hash must equal HEAD's again.
// The result of each scenario at each size is compared with the prediction written below BEFORE the run.
import { execFileSync, spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..", "..", "..", "..");
const baseUrl = process.argv[2];
const wanted = process.argv.slice(3);
const git = (args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const PASS = "PASS";
const ALL_PASS = { S1: PASS, S2: PASS, S3: PASS, S4: PASS, S5: PASS, S6: PASS };

export const BREAKS = {
  B1: { layer: "store: group Delete recalculates the runs (the T-14 fix)", file: "src/studio/store.ts",
    from: "const after: TraceState = traceStateFromJob({ ...state.job, runs, gates });", to: "const after: TraceState = { runs, gates };",
    predicted: { ...ALL_PASS, S1: "delete-gate-run-A-still-counted-5.00-m" } },
  B2: { layer: "preview module: item totals from the takeoff's own totals", file: "src/studio/takeoffBulkCounted.ts",
    from: "  return { ...base, itemTotals };", to: "  return { ...base, itemTotals: base.itemTotals };",
    predicted: { ...ALL_PASS, S2: "the-preview-lists-every-run-and-says-what-the-takeoff-will-count" } },
  B3: { layer: "store: bulk assign applies every chosen measurement", file: "src/studio/store.ts",
    from: "const assignments = assignMeasurements(job.takeoffItems ?? [], job.takeoffAssignments ?? [], targets, itemId);", to: "const assignments = assignMeasurements(job.takeoffItems ?? [], job.takeoffAssignments ?? [], targets.slice(0, 1), itemId);",
    predicted: { ...ALL_PASS, S2: "apply-assigns-all-four-and-the-takeoff-counts-6.00-m", S4: "window-one-saved-the-batch" } },
  B4: { layer: "store: undo and redo apply the takeoff part of a history step", file: "src/studio/store.ts",
    from: "  if (entry.takeoff) {\n    let merged: TakeoffSnapshot;", to: "  if (false && entry.takeoff) {\n    let merged: TakeoffSnapshot;",
    predicted: { ...ALL_PASS, S2: "one-undo-restores-all-four-and-the-quantities", S3: "one-ctrl-z-unclassifies-both-and-leaves-the-assignments", S4: "window-twos-undo-gives-the-saved-state-back-exactly" } },
  B5: { layer: "store: bulk trade move reaches every chosen item", file: "src/studio/store.ts",
    from: "const items = reclassifyItems(before, itemIds, change);", to: "const items = reclassifyItems(before, itemIds.slice(0, 1), change);",
    predicted: { ...ALL_PASS, S3: "both-items-are-in-Carpentry", S5: "sender-state-Fence-A-B-Rail-D-classified-B.2-in-Carpentry" } },
  B6: { layer: "screen: Apply sends every chosen measurement", file: "src/studio/TakeoffItemsView.tsx",
    from: "if (props.onBulkAssign!(liveMeasurements.map(refOf), bulkItem || null)) {", to: "if (props.onBulkAssign!(liveMeasurements.slice(0, 1).map(refOf), bulkItem || null)) {",
    predicted: { ...ALL_PASS, S2: "apply-assigns-all-four-and-the-takeoff-counts-6.00-m", S4: "window-one-saved-the-batch" } },
};

const names = wanted.includes("all") || !wanted.length ? Object.keys(BREAKS) : wanted;
for (const name of names) {
  const b = BREAKS[name]; if (!b) throw Error(`unknown break ${name}`);
  const path = join(root, b.file), headBlob = git(["rev-parse", `HEAD:${b.file}`]);
  if (git(["hash-object", path]) !== headBlob) throw Error(`${b.file} is not at HEAD before the break: refusing to run`);
  const text = readFileSync(path, "utf8");
  const count = text.split(b.from).length - 1;
  if (count !== 1) throw Error(`${name}: the text to break matches ${count} times in ${b.file}, not once`);
  let run = null, restored = null;
  try {
    writeFileSync(path, text.replace(b.from, () => b.to));
    await new Promise((r) => setTimeout(r, 3500));
    // The two sizes run at the same time, in two browsers with their own profiles, against the one broken source.
    await Promise.all(["desktop", "tablet"].map((size) => new Promise((resolve) => {
      const child = spawn(process.execPath, [join(import.meta.dirname, "t14-batch.mjs"), baseUrl, "--expect-red", `--tag=${name}`, `--vp=${size}`], { cwd: root, stdio: "ignore" });
      child.on("exit", resolve);
    })));
  } finally {
    writeFileSync(path, execFileSync("git", ["show", `HEAD:${b.file}`], { cwd: root, maxBuffer: 1 << 26 }));
    restored = { file: b.file, blobAfter: git(["hash-object", path]), blobHead: headBlob, srcStatus: git(["status", "--porcelain", "--", "src"]) };
  }
  const scenarioResults = ["desktop", "tablet"].flatMap((size) => JSON.parse(readFileSync(join(import.meta.dirname, `t14-batch-red-${name}-${size}.json`), "utf8")).scenarioResults);
  const observed = {};
  for (const r of scenarioResults) (observed[r.scenario] ??= {})[r.viewport.slice(0, 7)] = r.result === "PASS" ? PASS : r.failedCheck ?? "FAIL (no named check)";
  const matches = Object.entries(b.predicted).every(([scenario, want]) => Object.values(observed[scenario] ?? {}).length === 2 && Object.values(observed[scenario]).every((got) => got === want));
  const summary = { name, layer: b.layer, file: b.file, from: b.from, to: b.to, predicted: b.predicted, observed, matchesPrediction: matches, restored: { ...restored, restoredByteForByte: restored.blobAfter === restored.blobHead, srcClean: restored.srcStatus === "" } };
  writeFileSync(join(import.meta.dirname, `red-summary-${name}.json`), JSON.stringify(summary, null, 2) + "\n");
  console.log(`${name} (${b.layer}): ${matches ? "OBSERVED = PREDICTED" : "DIFFERS FROM PREDICTION"}; restored byte for byte ${summary.restored.restoredByteForByte}, src clean ${summary.restored.srcClean}`);
  console.log("  " + JSON.stringify(observed));
  if (!summary.restored.restoredByteForByte) throw Error(`${name}: ${b.file} was not restored`);
}
