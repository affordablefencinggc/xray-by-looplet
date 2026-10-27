// Commit-pinned N-13 H2 verification.
// H0: 71bda4aa266e38a0a691aced7b44542b66ecdde4
// H1: c43979948ec5ee8065a21faf5822ff54e17b55be
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "../../../..");
const pkg = "proof/growth/2026-10-27-electrical-loops";
const commits = {
  review: "5a929941281d5a9770e71aaad9fa58a7abe50d8b",
  initialH0: "5d0d62c96d1f4cdd7c7c82a88d3131680d5415e7",
  strictH0: "df39999fcb75f2be632f1115327f507e204ae01e",
  h0: "71bda4aa266e38a0a691aced7b44542b66ecdde4",
  h1: "c43979948ec5ee8065a21faf5822ff54e17b55be",
};
const rowCode = [
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalForm.test.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
  "src/studio/industries/electrical/electricalIssueText.test.ts",
  "src/studio/industries/electrical/instrumentationLoopSchedule.ts",
  "src/studio/industries/electrical/instrumentationLoopSchedule.test.ts",
  "src/studio/industries/electrical/instrumentationLoopImport.ts",
  "src/studio/industries/electrical/instrumentationLoopImport.test.ts",
  "src/studio/industries/industryDrafts.css",
  "scripts/src-test-files.json",
];
const sharedFiles = [
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
  "src/studio/industries/industryDrafts.css",
];
const viewports = new Map([
  ["desktop-1280x800", { width: 1280, height: 800 }],
  ["tablet-834x1112", { width: 834, height: 1112 }],
]);
const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const git = (args, options = {}) => execFileSync("git", args, { cwd: root, maxBuffer: 1 << 28, ...options });
const blob = (commit, path) => git(["show", `${commit}:${path}`]);
const text = (commit, path) => blob(commit, path).toString("utf8");
const localText = (path) => readFileSync(resolve(root, path), "utf8");
const localBytes = (path) => readFileSync(resolve(root, path));
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const normalize = (bytes) => bytes.toString("utf8").replace(/\r\n/g, "\n");
const rev = (ref) => git(["rev-parse", "--verify", `${ref}^{commit}`]).toString("utf8").trim();
const parent = (ref) => git(["rev-parse", `${ref}^`]).toString("utf8").trim();
const ancestor = (a, b) => {
  try { git(["merge-base", "--is-ancestor", a, b], { stdio: "ignore" }); return true; }
  catch { return false; }
};
const need = (condition, message) => assert.ok(condition, message);
let passedGroups = 0;
const pass = (label, detail) => {
  passedGroups += 1;
  console.log(`PASS ${label}${detail ? ` - ${detail}` : ""}`);
};

console.log(`N-13 H2 checkpoint pins\nReview: ${commits.review}\nH0: ${commits.h0}\nH1: ${commits.h1}\n`);
need(rev(commits.review) === commits.review, "review commit pin changed");
need(rev(commits.initialH0) === commits.initialH0 && rev(commits.strictH0) === commits.strictH0, "intermediate H0 pin changed");
need(rev(commits.h0) === commits.h0 && rev(commits.h1) === commits.h1, "H0 or H1 commit pin changed");
need(parent(commits.initialH0) === commits.review, "initial H0 does not directly follow the review");
need(parent(commits.strictH0) === commits.initialH0, "strict-input H0 does not directly follow initial H0");
need(parent(commits.h0) === commits.strictH0, "final H0 does not directly follow strict-input H0");
need(parent(commits.h1) === commits.h0, "H1 does not directly follow final H0");
const head = rev("HEAD");
need(head === commits.h1 || parent(head) === commits.h1, "verification must run at H1 or its direct H2 child");
need(git(["branch", "--show-current"]).toString("utf8").trim() === "feature/electrical-loops", "unexpected work branch");
need(ancestor(commits.review, commits.h0) && ancestor(commits.h0, commits.h1), "review/H0/H1 ancestry is inconsistent");
pass("pinned review and H0/H1 checkpoint chain", `review ${commits.review.slice(0, 8)} -> H0 ${commits.h0.slice(0, 8)} -> H1 ${commits.h1.slice(0, 8)}`);

for (const path of rowCode) {
  const h0Blob = git(["rev-parse", `${commits.h0}:${path}`]).toString("utf8").trim();
  const h1Blob = git(["rev-parse", `${commits.h1}:${path}`]).toString("utf8").trim();
  need(h0Blob === h1Blob, `${path} changed between H0 and H1`);
}
const registeredTests = JSON.parse(text(commits.h0, "scripts/src-test-files.json"));
for (const path of [
  "src/studio/industries/electrical/instrumentationLoopSchedule.test.ts",
  "src/studio/industries/electrical/instrumentationLoopImport.test.ts",
]) need(registeredTests.includes(path), `${path} is absent from the registered source suite`);
pass("N-13 source and registered tests are unchanged from H0 to H1", `${rowCode.length} pinned paths; schedule and import suites are registered`);

const verifySourceSwitch = (mode, expectedTarget, expectedPrevious) => {
  const path = `${pkg}/h1/source-switch-${mode}-r4.json`;
  const receipt = JSON.parse(text(commits.h1, path));
  need(receipt.schema === "xray.n13-source-switch/v1", `${mode} source-switch schema differs`);
  need(receipt.branch === "feature/electrical-loops" && receipt.headCommit === commits.h0, `${mode} source-switch branch/head differs`);
  need(receipt.reviewCommit === commits.review && receipt.h0Commit === commits.h0, `${mode} source-switch review/H0 pin differs`);
  need(receipt.sourceBlobCommit === expectedTarget && receipt.previousBlobCommit === expectedPrevious, `${mode} source-switch blob pins differ`);
  assert.deepEqual(receipt.files.map((file) => file.path), sharedFiles, `${mode} switched path list differs`);
  for (const file of receipt.files) {
    const targetBlob = blob(expectedTarget, file.path);
    need(file.matchesTargetBlob === true && file.gitBlobSha256 === digest(targetBlob) && file.workingSha256 === digest(targetBlob), `${mode} source switch does not match ${file.path}`);
  }
  return `${receipt.files.length} shared files switched and hash-pinned`;
};
pass("review-parent source switch", verifySourceSwitch("baseline", commits.review, commits.h0));
pass("final H0 source switch", verifySourceSwitch("h0", commits.h0, commits.review));

const verifyBrowserReport = (mode, suffix, expectedSource, expectedScreenshots) => {
  const path = `${pkg}/h1/browser/N-13-${mode}-${suffix}.json`;
  const report = JSON.parse(text(commits.h1, path));
  need(report.schema === "xray.electrical.n13-instrumentation-browser/v1", `${mode} report schema differs`);
  need(report.mode === (mode === "red" ? "expect-red" : "green"), `${mode} report mode differs`);
  if (mode === "red") need(report.result === "EXPECTED RED: review parent has no N-13 instrumentation schedule", "red run did not prove the expected baseline failure");
  else need(report.result === "PASS", "green browser run did not pass");
  need(report.source.branch === "feature/electrical-loops" && report.source.headCommit === commits.h0, `${mode} report H0 branch/head differs`);
  need(report.source.reviewCommit === commits.review && report.source.h0Commit === commits.h0, `${mode} report review/H0 pins differ`);
  need(report.source.sourceBlobCommit === expectedSource && report.source.sourceFilesMatchPinnedBlobs === true, `${mode} source blob pin differs`);
  need(report.browserErrors.length === 0 && report.runs.length === 2, `${mode} has browser errors or misses a viewport`);
  const expectedFiles = mode === "red" ? sharedFiles : [...sharedFiles,
    "src/studio/industries/electrical/instrumentationLoopSchedule.ts",
    "src/studio/industries/electrical/instrumentationLoopImport.ts",
  ];
  assert.deepEqual(report.source.files.map((file) => file.path), expectedFiles, `${mode} source file list differs`);
  for (const file of report.source.files) {
    need(file.sourceBlobCommit === expectedSource && /^[a-f0-9]{64}$/.test(file.workingSha256), `${mode} ${file.path} receipt hash/pin is absent`);
    const pinnedBlob = blob(expectedSource, file.path);
    need(file.gitBlobSha256 === digest(pinnedBlob), `${mode} ${file.path} pinned blob hash differs`);
    if (mode === "green") {
      need(normalize(blob(commits.h1, file.path)) === normalize(pinnedBlob), `${mode} ${file.path} differs from the pinned source after line-ending normalization`);
      need(file.workingSha256 === digest(localBytes(file.path)), `${mode} ${file.path} working-tree receipt hash differs`);
    }
  }

  const expectedRunNames = [...viewports.keys()].sort();
  assert.deepEqual(report.runs.map((run) => run.name).sort(), expectedRunNames, `${mode} viewport names differ`);
  for (const run of report.runs) {
    const viewport = viewports.get(run.name);
    assert.deepEqual(run.viewport, viewport, `${mode} ${run.name} dimensions differ`);
    need(run.verdict === "PASS" && run.browserErrors.length === 0, `${mode} ${run.name} failed or has browser errors`);
    need(run.checks.length === (mode === "red" ? 1 : 7) && run.checks.every((check) => check.pass === true), `${mode} ${run.name} check count or result differs`);
    if (mode === "red") {
      const absent = run.checks[0];
      need(absent.id === "review-parent-has-no-instrumentation-schedule" && absent.sectionCount === 0, `${mode} ${run.name} did not verify the missing schedule`);
    } else {
      const table = run.checks.find((check) => check.id === "instrumentation-result-columns-remain-reachable");
      need(table?.tables?.length === 3 && table.tables.every((item) => item.lastColumnVisible), `${mode} ${run.name} table-column reachability differs`);
      need(table.tables.at(-1).scrollWidth > table.tables.at(-1).clientWidth, `${mode} ${run.name} document-table scroll proof is absent`);
      const rename = run.checks.find((check) => check.id === "tag-rename-propagates-through-owned-records");
      need(rename?.renamedTag === "LT-101A" && rename.loopEndpoint === "LT-101A" && rename.documentLines === 2, `${mode} ${run.name} rename propagation differs`);
      const reload = run.checks.find((check) => check.id === "instrumentation-schedule-survives-reload");
      need(reload?.tags === 3 && reload.loops === 1 && reload.documentLines === 2, `${mode} ${run.name} reload persistence differs`);
    }
  }

  need(report.screenshots.length === expectedScreenshots, `${mode} screenshot count differs`);
  for (const shot of report.screenshots) {
    const viewport = viewports.get(shot.run);
    need(viewport && JSON.stringify(shot.viewport) === JSON.stringify(viewport), `${mode} screenshot ${shot.file} viewport differs`);
    const bytes = blob(commits.h1, `${pkg}/${shot.file}`);
    need(bytes.length === shot.bytes && digest(bytes) === shot.sha256, `${mode} screenshot ${shot.file} size/hash differs`);
    need(bytes.subarray(0, 8).equals(pngSignature), `${mode} screenshot ${shot.file} is not PNG`);
    need(bytes.readUInt32BE(16) === viewport.width && bytes.readUInt32BE(20) === viewport.height, `${mode} screenshot ${shot.file} pixel dimensions differ`);
  }
  return `${report.runs.length} viewports, ${report.screenshots.length} commit-pinned captures, 0 browser errors`;
};
pass("expected-red browser proof", verifyBrowserReport("red", "r4", commits.review, 2));
pass("green browser proof", verifyBrowserReport("green", "r5", commits.h0, 14));

const stepsPath = `${pkg}/h1/steps/N-13.md`;
const stepsBytes = blob(commits.h1, stepsPath);
const steps = stepsBytes.toString("utf8");
need([...stepsBytes].every((byte) => byte < 0x80), "H1 step file is not ASCII");
for (const phrase of [
  "Result: partial and unchecked",
  commits.review,
  commits.h0,
  "Both final runs passed 7 checks at each viewport with zero page errors and zero console errors.",
  "All 16 final red and green screenshots were inspected.",
  "this is draft and unverified; it does not establish safety or compliance.",
]) need(steps.toLowerCase().includes(phrase.toLowerCase()), `H1 step omits ${phrase}`);
pass("H1 step names the exact boundary and reviewed captures", stepsPath);

const register = localText("PROFESSIONAL-A-Z-CHECKLIST.md");
const rows = [...register.matchAll(/^- \[([ x])\] \*\*([A-Z]{1,2}-\d{2}) [^*]+\*\*.*?State: ([a-z-]+)/gm)];
const counts = {};
for (const [, , , state] of rows) counts[state] = (counts[state] ?? 0) + 1;
const checked = rows.filter(([, tick]) => tick === "x").length;
const n13Row = rows.find(([, , id]) => id === "N-13");
const n13Line = register.split(/\r?\n/).find((line) => line.startsWith("- [ ] **N-13 "));
need(rows.length === 375 && counts.verified === 57 && counts.partial === 109 && counts.gap === 188 && counts.planned === 1 && counts["dependency-blocked"] === 19 && counts.failed === 1 && checked === 57, "current A-Z row counts differ");
need(n13Row?.[1] === " " && n13Row[3] === "partial", "N-13 must remain partial and unchecked");
const currentSummary = register.match(/Current reconciliation, 2026-10-27: \*\*(\d+) \/ (\d+) state coverage = (\d+) verified \+ (\d+) partial\*\*; planned (\d+), gaps (\d+), in-progress (\d+), dependency-blocked (\d+), failed (\d+), not-assessed (\d+)\./);
need(currentSummary?.slice(1).map(Number).join(",") === "166,375,57,109,1,188,0,19,1,0", "current checklist reconciliation differs");
need(n13Line?.includes(commits.h0.slice(0, 8)) && n13Line.includes(`${pkg}/h1/steps/N-13.md`), "N-13 register row omits H0/H1 proof pins");
const catalogue = JSON.parse(localText("public/industry-coverage/catalogue.json"));
const catalogueRows = catalogue.categories.flatMap((category) => category.items);
const generatedN13 = catalogueRows.find((item) => item.id === "N-13");
need(catalogueRows.length === 375 && generatedN13?.state === "partial" && generatedN13.checked === false, "generated catalogue does not preserve N-13 partial/unchecked");
need(generatedN13.evidence.includes(`${pkg}/h1/steps/N-13.md`), "generated catalogue omits the N-13 H1 proof");
const generatedCounts = {};
for (const item of catalogueRows) generatedCounts[item.state] = (generatedCounts[item.state] ?? 0) + 1;
need(generatedCounts.verified === 57 && generatedCounts.partial === 109 && generatedCounts.gap === 188, "generated catalogue state totals differ");
const workMap = localText("codex-work/WORK-MAP.md");
need(workMap.includes("H2 record is in `proof/growth/2026-10-27-electrical-loops/h2/`") && workMap.includes("N-12 is next in the wave 6 sequence"), "work map does not record H2 and N-12 next");
pass("A-Z and generated coverage reconcile with N-13 partial/unchecked", "57 verified, 109 partial, 188 gaps; 57 rows ticked");

const gate = (name, statusPath, expectedExit) => {
  const value = Number(localText(`${pkg}/h2/gates/${statusPath}`).trim());
  need(Number.isInteger(value) && value === expectedExit, `${name} exit receipt differs`);
  return value;
};
need(Number(text(commits.h0, `${pkg}/h0/typecheck-after-table-scroll-layout.exit.txt`).trim()) === 0, "H0 typecheck exit receipt differs");
need(Number(text(commits.h0, `${pkg}/h0/source-tests-after-table-scroll-layout.exit.txt`).trim()) === 0, "H0 source-test exit receipt differs");
text(commits.h0, `${pkg}/h0/typecheck-after-table-scroll-layout.log`);
need(text(commits.h0, `${pkg}/h0/source-tests-after-table-scroll-layout.log`).length > 0, "H0 source-test log is empty");
pass("H0 post-layout source and typecheck receipts", "both final H0 gates exited 0");

const gateDir = `${pkg}/h2/gates`;
const normalization = JSON.parse(localText(`${gateDir}/log-normalization.json`));
need(normalization.schema === "xray.proof-log-normalization/v1", "gate log normalization receipt schema differs");
for (const entry of normalization.entries) {
  const bytes = localBytes(entry.path);
  const content = bytes.toString("utf8");
  const lines = content.replace(/\n$/, "").split("\n");
  need(digest(bytes) === entry.afterSha256 && lines.length === entry.lineCountAfter, `${entry.path} normalization hash/line count differs`);
  need(lines.every((line) => !/[ \t]+$/.test(line)), `${entry.path} still has trailing whitespace`);
}
pass("gate log receipts", "command output text retained; trailing whitespace normalization is hash-recorded");
for (const [label, path] of [
  ["typecheck", "typecheck.exit.txt"],
  ["registered source tests", "source-tests.exit.txt"],
  ["planning suites", "planning-suites-r2.exit.txt"],
  ["coverage regeneration", "coverage-generate-r2.exit.txt"],
  ["capped production build", "web-build.exit.txt"],
]) gate(label, path, 0);
need(localText(`${gateDir}/source-tests.log`).includes("ℹ fail 0"), "H2 registered source-test log reports a failure");
const planningLog = localText(`${gateDir}/planning-suites-r2.log`);
need(planningLog.includes("ℹ tests 34") && planningLog.includes("ℹ pass 34") && planningLog.includes("ℹ fail 0"), "H2 planning suites did not pass 34/34");
const generationLog = localText(`${gateDir}/coverage-generate-r2.log`);
need(generationLog.includes('"requirements":375') && generationLog.includes('"profiles":68'), "coverage generator did not report 375 requirements and 68 profiles");
pass("H2 source, planning and generated-coverage gates", "typecheck; source tests; planning 34/34; generator exit 0");

const cap = JSON.parse(localText(`${gateDir}/web-build-cap.json`));
need(cap.schema === "xray.local-build-cpu-cap/v1" && cap.sourceCommit === commits.h1, "capped build source commit differs");
need(cap.command === "node scripts/with-app-env.mjs vite build" && cap.exitCode === 0, "capped build command/result differs");
need(cap.cpuRateControl === "Windows Job Object hard cap" && cap.hardCapPercent === 20 && cap.cpuRateHundredthsOfPercent === 2000 && cap.controlFlags === 5 && cap.capReadBackBeforeResume === true, "capped build did not enforce and read back the 20 percent hard cap");
need(cap.activeJobProcessesAfterExit === 0 && cap.npmBinDirectoryOnPath === true, "capped build did not finish cleanly or include local npm bins");
need(localText(`${gateDir}/web-build.stdout.log`).includes("built in"), "production build completion is absent from stdout");
pass("capped production build", `20% hard cap read back before resume; PID ${cap.processId}; no child processes remained`);

gate("repository proof-expiry", "proof-expiry.exit.txt", 1);
const expiry = localText(`${gateDir}/proof-expiry.log`);
need(expiry.includes("15 verified rows: 13 current, 2 expired") && expiry.includes("43 partial rows with a pinned proof: 34 fresh, 9 stale"), "proof-expiry blocker summary differs");
need(/R-01\s+expired/.test(expiry) && /R-02\s+expired/.test(expiry), "proof-expiry log does not identify both expired rows");
need(["X-07", "U-05", "U-06", "Z-09", "C-12", "T-05", "R-14", "R-08", "R-07"].every((id) => new RegExp(`\\b${id}\\s+stale\\b`).test(expiry)), "proof-expiry stale row list differs");
console.log("BLOCKED repository delivery gate - proof-expiry exits 1: R-01 and R-02 are expired; nine pinned partial proofs are stale.");
console.log("N-13 remains partial and unchecked. Continue the wave-6 N-12 review; do not publish a lane delivery until the expiry gate is green.");
console.log(`\nPASS N-13 H2 artifact verification at ${new Date().toISOString()} - ${passedGroups} grouped checks, 0 verifier failures; repository delivery remains blocked by proof-expiry.`);
