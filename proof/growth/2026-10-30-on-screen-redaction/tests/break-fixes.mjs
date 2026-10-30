// H0 discipline: for each fixed render file, put the file back as it was before the fix (the merge base), run onScreenRedaction.test.ts,
// record which tests went red, and restore the committed file from git. Run from a clean tree.
import { execFileSync, spawnSync } from "node:child_process";
import { join } from "node:path";
const repo = join(import.meta.dirname, "..", "..", "..", "..");
const git = (...a) => execFileSync("git", a, { cwd: repo, encoding: "utf8" });
const base = process.argv[2];
const files = ["Studio.tsx", "SpecificationPanel.tsx", "PhotoEvidencePanel.tsx", "SourceBuildingViewer.tsx", "assistant/ConversationView.tsx", "LiveAssistant.tsx", "assistant/NccLibraryPanel.tsx",
  "ProjectBackups.tsx", "persistence/ProjectPortableArchive.tsx", "ProjectRecoveryNotice.tsx", "CadViewScaleAction.tsx", "PrintedScaleAction.tsx", "SourceAreaEditor.tsx"].map((f) => "src/studio/" + f);
const results = [];
for (const file of files) {
  git("checkout", base, "--", file);
  const run = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", "src/studio/onScreenRedaction.test.ts"], { cwd: repo, encoding: "utf8" });
  git("checkout", "HEAD", "--", file);
  results.push({ file, fail: Number(/# fail (\d+)/.exec(run.stdout)?.[1]), red: run.stdout.split(/\r?\n/).filter((l) => /^not ok/.test(l)).map((l) => l.slice(0, 90)) });
}
console.log(JSON.stringify({ base, head: git("rev-parse", "HEAD").trim(), results, everyOldFileWentRed: results.every((r) => r.fail > 0), restored: git("status", "--porcelain", "--", "src").trim() === "" }, null, 2));
