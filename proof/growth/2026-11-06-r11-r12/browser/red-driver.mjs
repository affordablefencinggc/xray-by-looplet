// Expected-red driver (wk-r11, 2026-11-06). Puts ONE deliberate break into application source, runs a harness in --expect-red mode, and
// restores the source byte for byte, then proves it (git hash-object equals the original, `git diff -- src` is empty).
//   node red-driver.mjs <break name> [<base url>]
// The harness decides RED-AS-EXPECTED only when, at BOTH sizes, the set of failed checks equals the expected set exactly and the journey did not abort.
import { spawnSync, execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { repoRootOf } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const name = process.argv[2], baseUrl = process.argv.find((v) => v.startsWith("http")) ?? "http://127.0.0.1:8124/";
const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();

// Each break changes one layer. `find` must occur exactly once in the file.
const BREAKS = {
  // R-11
  "r11-geometry-ignored": { harness: "r11-options.mjs", file: "src/studio/modelComparison.ts",
    find: "  for (const array of [object.vertices, object.indices]) if (array) {",
    replace: "  for (const array of [] as (ArrayLike<number> | undefined)[]) if (array) {",
    why: "a changed object is judged by label, role and properties only: its geometry is not part of its signature",
    // Attempt 1 predicted every comparison with a changed object (b-vs-a, c-vs-a, c-vs-b, c2-vs-c, reload-current-vs-a, reload-current-vs-b) and was wrong: a raised
    // wall's note carries its height, so a signature of label, role and properties still catches it. Only a change in vertices alone goes unseen. The green run's
    // oracle counts those (geometryOnly): c-vs-a 1, c2-vs-c 1, reload-current-vs-a 1, every other comparison 0. This set is read from that green evidence.
    expectFail: ["c-vs-a", "c2-vs-c", "reload-current-vs-a"] },
  "r11-baseline-choice-ignored": { harness: "r11-options.mjs", file: "src/studio/ModelReviewControls.tsx",
    find: "    const baseline = revisions.find(revision => revision.id === baselineRevisionId);",
    replace: "    const baseline = revisions[0];",
    why: "Compare with current always uses the newest saved option, whatever baseline was chosen in the list",
    expectFail: ["back-to-baseline-shows-no-change", "c-vs-a", "reload-current-vs-a", "reload-current-vs-b"] },
  "r11-history-keeps-only-newest": { harness: "r11-options.mjs", file: "src/studio/modelReviewConcurrency.ts",
    find: "const KEEP_REVISIONS = 20;",
    replace: "const KEEP_REVISIONS = 1;",
    why: "the saved history keeps only the newest option, so saving Option B drops Option A and saving Option C drops Option B",
    expectFail: ["b-saved-next-to-a", "back-to-baseline-shows-no-change", "c-saved-three-options", "c-vs-a", "reload-current-vs-a", "reload-current-vs-b", "reload-keeps-the-three-options"] },
  "r11-stale-comparison-kept": { harness: "r11-options.mjs", file: "src/studio/ModelReviewControls.tsx",
    find: "  }, [identity?.sceneSha256]);",
    replace: "  }, []);",
    why: "the effect that clears a shown comparison when the model's revision changes runs only on mount, so a comparison is not cleared by a new revision of the same viewer",
    expectFail: ["edit-after-compare-clears-the-old-result"] },
  // R-12
  "r12-drawn-rotation-ignored": { harness: "r12-explicit.mjs", file: "src/studio/federatedScene.ts",
    find: "  const positions = placeFederatedPositions(local, member);",
    replace: "  const positions = placeFederatedPositions(local, { ...member, rotationDeg: [0, 0, 0] });",
    why: "the 3D view draws each mesh at its origin but without its stated rotation; the stated numbers (separate function) stay right",
    expectFail: ["drawn-meshes-match-the-hand-calculation", "point-a-drawn", "point-b-drawn", "reload-points-drawn", "restored-points-drawn"] },
  "r12-saved-discipline-from-a": { harness: "r12-explicit.mjs", file: "src/studio/ModelFederationControls.tsx",
    find: "discipline: placed.discipline.trim(),",
    replace: "discipline: summary.members[0].discipline.trim(),",
    why: "the saved alignment stores model A's discipline for model B",
    expectFail: ["backup-package-holds-the-alignment", "new-version-is-listed-as-matching", "reload-fields-are-back-exactly", "reload-saved-list-states-everything", "restored-list-states-everything", "saved-record-holds-the-typed-values"] },
  "r12-backup-leaves-alignment-out": { harness: "r12-explicit.mjs", file: "src/studio/projectBackupStorage.ts",
    find: "    modelFederation: storedFederationForBackup(jobId, localStorage),",
    replace: "    modelFederation: null,",
    why: "the project backup is captured without the saved model alignment",
    expectFail: ["backup-package-holds-the-alignment", "restored-list-states-everything", "restored-points-drawn", "restored-points-stated", "restored-record-equals-the-sent-bytes"] },
};

const spec = BREAKS[name];
if (!spec) { console.error(`unknown break "${name}"; known: ${Object.keys(BREAKS).join(", ")}`); process.exit(2); }
const path = join(repoRoot, spec.file);
const original = readFileSync(path);
const originalHash = git(["hash-object", spec.file]);
if (git(["status", "--porcelain", "--", "src"]) !== "") { console.error("src is not clean before the break; refusing"); process.exit(2); }
const text = original.toString("utf8");
const occurrences = text.split(spec.find).length - 1;
if (occurrences !== 1) { console.error(`the line to break occurs ${occurrences} times in ${spec.file}; refusing`); process.exit(2); }
let restored = false;
const restore = () => { if (restored) return; writeFileSync(path, original); restored = true; };
process.on("exit", restore);
process.on("SIGINT", () => { restore(); process.exit(130); });
let code = 1;
try {
  writeFileSync(path, text.replace(spec.find, () => spec.replace));
  writeFileSync(join(packageDir, `red-break-${name}.diff`), git(["diff", "--", "src"]) + "\n");
  console.log(`break applied to ${spec.file}: ${spec.why}`);
  await new Promise((resolve) => setTimeout(resolve, 2500));
  const result = spawnSync(process.execPath, [join(import.meta.dirname, spec.harness), baseUrl, "--expect-red", `--red-name=${name}`, `--expect-fail=${spec.expectFail.join(",")}`],
    { cwd: repoRoot, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, env: process.env });
  writeFileSync(join(import.meta.dirname, `${spec.harness.replace(".mjs", "")}-red-${name}.log`), `${result.stdout ?? ""}${result.stderr ?? ""}`);
  console.log(result.stdout);
  code = result.status ?? 1;
} finally {
  restore();
  const after = git(["hash-object", spec.file]);
  const dirty = git(["status", "--porcelain", "--", "src"]);
  const bytesEqual = Buffer.compare(readFileSync(path), original) === 0;
  const line = `restored ${spec.file}: blob ${originalHash} before, ${after} after, bytes equal ${bytesEqual}, git status of src: ${dirty === "" ? "clean" : dirty}`;
  console.log(line);
  writeFileSync(join(packageDir, `red-break-${name}.restore.txt`), line + "\n");
  if (after !== originalHash || !bytesEqual || dirty !== "") { console.error("RESTORE CHECK FAILED"); code = 3; }
}
process.exit(code);
