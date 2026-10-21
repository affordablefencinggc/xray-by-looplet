import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const proofDir = "proof/growth/2026-10-21-c09-connected-geometry";
const codeCommit = "bb796bd1efa4966063a2982d2c31c6f5b6e639a0";
const proofCommit = "3819ee2785bda428c6d44e45896065a1c934bafa";
const fixturePath = "src/studio/architect/precisionSession.fixture.ts";
const testPath = "src/studio/architect/architect.test.ts";
const stepsPath = proofDir + "/steps/C-09.md";
const registerPaths = [
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "planning/professional-coverage/validation.json",
  "planning/professional-coverage/audit-crosswalk.test.mjs",
  "public/industry-coverage/index.html",
  "public/industry-coverage/catalogue.json",
  "public/industry-coverage/requirements.csv",
];
const expectedCodeFiles = [fixturePath, testPath].sort();
const expectedProofFiles = [
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "planning/professional-coverage/audit-crosswalk.test.mjs",
  "planning/professional-coverage/validation.json",
  proofDir + "/browser/c09-connected-geometry.json",
  proofDir + "/browser/c09-connected-geometry.log",
  proofDir + "/browser/c09-connected-geometry.mjs",
  proofDir + "/runs/desktop-1280x800/01-workspace.png",
  proofDir + "/runs/desktop-1280x800/02-connected-plan.png",
  proofDir + "/runs/tablet-834x1112/01-workspace.png",
  proofDir + "/runs/tablet-834x1112/02-fillet-zoom.png",
  proofDir + "/steps/C-09.md",
  proofDir + "/tests/architect-tests.log",
  proofDir + "/tests/coverage-tests.log",
  proofDir + "/tests/typecheck-and-build.log",
  "public/industry-coverage/catalogue.json",
  "public/industry-coverage/index.html",
  "public/industry-coverage/requirements.csv",
  "walkthrough.md",
].sort();
const expectedViewports = {
  "desktop-1280x800": { width: 1280, height: 800 },
  "tablet-834x1112": { width: 834, height: 1112 },
};
const expectedShots = [
  {
    file: "runs/desktop-1280x800/01-workspace.png",
    kind: "workspace before scrolling the plan",
    viewport: expectedViewports["desktop-1280x800"],
  },
  {
    file: "runs/desktop-1280x800/02-connected-plan.png",
    kind: "connected geometry plan after scrolling",
    viewport: expectedViewports["desktop-1280x800"],
  },
  {
    file: "runs/tablet-834x1112/01-workspace.png",
    kind: "workspace with restored connected geometry",
    viewport: expectedViewports["tablet-834x1112"],
  },
  {
    file: "runs/tablet-834x1112/02-fillet-zoom.png",
    kind: "fillet arc after wheel zoom",
    viewport: expectedViewports["tablet-834x1112"],
  },
];
const checks = [];
let failures = 0;

function check(id, fn) {
  try {
    fn();
    checks.push({ id, pass: true });
  } catch (error) {
    checks.push({ id, pass: false, error: error instanceof Error ? error.message : String(error) });
    failures += 1;
  }
}

function gitText(args) {
  return execFileSync("git", args, {
    cwd: repoRoot,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    timeout: 120_000,
  })
    .replace(/\r\n/g, "\n")
    .trim();
}

function gitBytes(args) {
  return execFileSync("git", args, {
    cwd: repoRoot,
    maxBuffer: 64 * 1024 * 1024,
    timeout: 120_000,
  });
}

function showText(commit, path) {
  return gitText(["show", commit + ":" + path]);
}

function showBytes(commit, path) {
  return gitBytes(["show", commit + ":" + path]);
}

function subject(commit) {
  return gitText(["show", "-s", "--format=%s", commit]);
}

function parent(commit) {
  return gitText(["rev-parse", commit + "^"]);
}

function names(commit) {
  return gitText(["show", "--name-only", "--format=", commit])
    .split("\n")
    .filter(Boolean)
    .sort();
}

function rootText(path) {
  return readFileSync(resolve(repoRoot, path), "utf8").replace(/\r\n/g, "\n").trim();
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function pngDimensions(bytes) {
  assert.ok(bytes.length >= 24, "PNG is too short");
  assert.equal(bytes[0], 0x89, "PNG signature");
  assert.equal(bytes.toString("ascii", 1, 4), "PNG", "PNG signature");
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

function asciiOnly(text) {
  return [...text].every((character) => character.codePointAt(0) <= 126);
}

const evidence = JSON.parse(showText(proofCommit, proofDir + "/browser/c09-connected-geometry.json"));
const browserLog = showText(proofCommit, proofDir + "/browser/c09-connected-geometry.log");
const harness = showText(proofCommit, proofDir + "/browser/c09-connected-geometry.mjs");
const testLog = showText(proofCommit, proofDir + "/tests/architect-tests.log");
const buildLog = showText(proofCommit, proofDir + "/tests/typecheck-and-build.log");
const coverageLog = showText(proofCommit, proofDir + "/tests/coverage-tests.log");
const proofRecord = showText(proofCommit, stepsPath);
const checklist = showText(proofCommit, "PROFESSIONAL-A-Z-CHECKLIST.md");
const validation = JSON.parse(showText(proofCommit, "planning/professional-coverage/validation.json"));
const crosswalk = showText(proofCommit, "planning/professional-coverage/audit-crosswalk.test.mjs");
const report = showText(proofCommit, "public/industry-coverage/index.html");
const catalogue = JSON.parse(showText(proofCommit, "public/industry-coverage/catalogue.json"));
const requirementsCsv = showText(proofCommit, "public/industry-coverage/requirements.csv");
const h1Walkthrough = showText(proofCommit, "walkthrough.md");
const h0Fixture = showText(codeCommit, fixturePath);
const h0Test = showText(codeCommit, testPath);
const h0FixtureBytes = showBytes(codeCommit, fixturePath);
const h0TestBytes = showBytes(codeCommit, testPath);
const currentSteps = rootText(stepsPath);
const currentWalkthrough = rootText("walkthrough.md");
const catalogueItems = catalogue.categories.flatMap((category) => category.items);
const stateCounts = (rows) =>
  Object.fromEntries(
    ["verified", "partial", "planned", "gap", "dependency-blocked", "failed", "in-progress", "not-assessed"].map((state) => [
      state,
      rows.filter((row) => row.state === state).length,
    ]),
  );
const checklistRows = [
  ...checklist.matchAll(/^- \[( |x)\] \*\*([A-Z]{1,2}-\d{2})\b[^\n]*?State: ([a-z-]+)/gm),
].map((match) => ({ checked: match[1] === "x", id: match[2], state: match[3] }));
const checklistCounts = stateCounts(checklistRows);
const checklistChecked = checklistRows.filter((row) => row.checked).length;

check("code-commit-test-only", () => {
  assert.equal(subject(codeCommit), "test(c09): assert connected precision geometry and refusals");
  assert.deepEqual(names(codeCommit), expectedCodeFiles);
});

check("proof-commit-scope", () => {
  assert.equal(subject(proofCommit), "proof(c09): tick connected precision geometry with browser evidence");
  assert.equal(parent(proofCommit), codeCommit);
  assert.deepEqual(names(proofCommit), expectedProofFiles);
  assert.ok(names(proofCommit).every((path) => !path.startsWith("src/")));
  assert.ok(names(proofCommit).every((path) => !/LEDGER|master-plan/.test(path)));
});

check("source-blobs", () => {
  assert.equal(evidence.fixture.path, fixturePath);
  assert.equal(evidence.test.path, testPath);
  assert.equal(evidence.fixture.bytes, h0FixtureBytes.length);
  assert.equal(evidence.fixture.sha256, sha256(h0FixtureBytes));
  assert.equal(evidence.test.bytes, h0TestBytes.length);
  assert.equal(evidence.test.sha256, sha256(h0TestBytes));
  assert.equal(h0FixtureBytes.length, 2499);
  assert.equal(h0TestBytes.length, 21714);
  assert.equal(sha256(h0FixtureBytes), "ed8a7c869458725112449851916f94b8395b085d3939979e295f7b47a611cc3b");
  assert.equal(sha256(h0TestBytes), "d91055694f7b9ab8cabbd17683baa081c95f8f271dd954e5afb173509a079de5");
  assert.match(h0Fixture, /No customer plan, address, model/);
  assert.match(h0Fixture, /offsetSegment/);
  assert.match(h0Fixture, /extendSegment/);
  assert.match(h0Fixture, /trimSegment/);
  assert.match(h0Fixture, /mirrorPoint/);
  assert.match(h0Fixture, /fillet/);
  assert.match(h0Fixture, /project\.address = ""/);
  assert.match(h0Fixture, /project\.name = "C-09 connected precision fixture"/);
  assert.match(h0Test, /corner-arc/);
  assert.match(h0Test, /1e-6/);
});

check("h0-architect-tests-log", () => {
  assert.match(testLog, /^C-09 H0 architect tests$/m);
  assert.match(testLog, /^source\.commit: bb796bd1efa4966063a2982d2c31c6f5b6e639a0$/m);
  assert.match(testLog, /^source\.changes: \(clean\)$/m);
  assert.match(testLog, /^fixture: src\/studio\/architect\/precisionSession\.fixture\.ts ed8a7c869458725112449851916f94b8395b085d3939979e295f7b47a611cc3b \(2499 bytes\)$/m);
  assert.match(testLog, /^test: src\/studio\/architect\/architect\.test\.ts d91055694f7b9ab8cabbd17683baa081c95f8f271dd954e5afb173509a079de5 \(21714 bytes\)$/m);
  assert.match(testLog, /^# tests 25$/m);
  assert.match(testLog, /^# pass 25$/m);
  assert.match(testLog, /^# fail 0$/m);
  assert.match(testLog, /^exit: 0$/m);
  assert.equal(asciiOnly(testLog), true);
});

check("h0-typecheck-and-build-log", () => {
  assert.match(buildLog, /^C-09 H0 typecheck and build$/m);
  assert.match(buildLog, /^source\.changes: \(clean\)$/m);
  assert.match(buildLog, /^fixture: src\/studio\/architect\/precisionSession\.fixture\.ts ed8a7c869458725112449851916f94b8395b085d3939979e295f7b47a611cc3b \(2499 bytes\)$/m);
  assert.match(buildLog, /^test: src\/studio\/architect\/architect\.test\.ts d91055694f7b9ab8cabbd17683baa081c95f8f271dd954e5afb173509a079de5 \(21714 bytes\)$/m);
  assert.match(buildLog, /^\$ npm run typecheck$/m);
  assert.match(buildLog, /^\$ npm run build$/m);
  assert.match(buildLog, /^exit: 0$/m);
  assert.match(buildLog, /DATABASE_URL not set/);
  assert.equal(asciiOnly(buildLog), true);
});

check("h1-coverage-log", () => {
  assert.match(coverageLog, /^C-09 H1 coverage suite$/m);
  assert.match(coverageLog, /^code commit: bb796bd1efa4966063a2982d2c31c6f5b6e639a0 \(H0\)$/m);
  assert.match(coverageLog, /^exit: 0$/m);
  assert.match(coverageLog, /^# tests 29$/m);
  assert.match(coverageLog, /^# pass 29$/m);
  assert.match(coverageLog, /^# fail 0$/m);
  assert.equal(asciiOnly(coverageLog), true);
});

check("evidence-envelope", () => {
  assert.equal(evidence.schema, "xray.c09.connected-geometry/v1");
  assert.equal(evidence.result, "PASS");
  assert.equal(evidence.baseUrl, "http://127.0.0.1:8080/");
  assert.equal(evidence.source.commit, codeCommit);
  assert.equal(evidence.source.codeCommit, codeCommit);
  assert.equal(evidence.source.subject, subject(codeCommit));
  assert.equal(evidence.source.changes, "");
  assert.equal(evidence.runs.length, 2);
  assert.equal(evidence.screenshots.length, 4);
  assert.deepEqual(evidence.browserErrors, []);
  assert.match(evidence.startedAt, /^2026-10-21T/);
  assert.match(evidence.finishedAt, /^2026-10-21T/);
  assert.equal(evidence.viewports.length, 2);
  assert.equal(asciiOnly(JSON.stringify(evidence)), true);
});

check("browser-runs", () => {
  for (const [name, viewport] of Object.entries(expectedViewports)) {
    const run = evidence.runs.find((candidate) => candidate.name === name);
    assert.ok(run, `missing ${name}`);
    assert.deepEqual(run.viewport, viewport);
    assert.equal(run.seeded.lines, 8);
    assert.equal(run.seeded.arcs, 1);
    assert.equal(run.firstLoad.entities.length, 12);
    assert.equal(run.afterReload.entities.length, 12);
    assert.equal(run.afterReload.lines.length, 8);
    assert.equal(run.afterReload.arcs.length, 1);
    assert.equal(run.afterReload.blocked, false);
    assert.equal(run.afterReload.error, null);
    assert.equal(run.afterReload.recoveryText, false);
    assert.equal(run.afterReload.jobId, run.jobId);
    assert.equal(run.afterReload.projectId, run.jobId);
    for (const id of evidence.requiredEntities) {
      assert.ok(run.afterReload.entities.includes(id), `${name} is missing ${id}`);
    }
    assert.equal(run.connections.length, 10);
    for (const connection of run.connections) {
      assert.ok(connection.distance < 1e-6, `${name} ${connection.from}->${connection.to} is disconnected`);
    }
    assert.equal(run.afterReload.arcs[0].id, "corner-arc");
    assert.equal(run.afterReload.arcs[0].radius, 800);
    assert.deepEqual(run.browserErrors, []);
  }
});

check("viewports-and-scroll", () => {
  const desktop = evidence.runs.find((run) => run.name === "desktop-1280x800");
  const tablet = evidence.runs.find((run) => run.name === "tablet-834x1112");
  assert.ok(desktop && tablet);
  assert.equal(desktop.planSplit.layout, "split");
  assert.equal(desktop.planSplit.value, "75");
  assert.equal(desktop.planView.svg.viewBox, "-9200 -4200 17400 8400");
  assert.equal(desktop.visiblePlan.visibleBefore, false);
  assert.equal(desktop.visiblePlan.after.scrollTop, 367);
  assert.ok(desktop.visiblePlan.svgAfter.y >= 0);
  assert.ok(desktop.visiblePlan.svgAfter.y + desktop.visiblePlan.svgAfter.height <= desktop.visiblePlan.viewport.height + 1);
  assert.equal(desktop.visibleZoom, null);
  assert.equal(tablet.planSplit.layout, "stacked");
  assert.equal(tablet.planSplit.value, null);
  assert.equal(tablet.visiblePlan.visibleBefore, true);
  assert.equal(tablet.visiblePlan.after.scrollTop, 0);
  assert.ok(tablet.visibleZoom);
  assert.notEqual(tablet.visibleZoom.viewBox, tablet.visiblePlan.viewBox);
  const zoomWidth = Number(tablet.visibleZoom.viewBox.split(" ")[2]);
  assert.ok(zoomWidth < 17400, "tablet viewBox did not zoom in");
  assert.ok(tablet.visibleZoom.svgAfter.y + tablet.visibleZoom.svgAfter.height <= tablet.visibleZoom.viewport.height + 1);
});

check("screenshots", () => {
  assert.equal(evidence.screenshots.length, 4);
  assert.equal(new Set(evidence.screenshots.map((shot) => shot.file)).size, 4);
  assert.deepEqual(
    evidence.screenshots.map((shot) => shot.file).sort(),
    expectedShots.map((shot) => shot.file).sort(),
  );
  for (const expected of expectedShots) {
    const record = evidence.screenshots.find((candidate) => candidate.file === expected.file);
    assert.ok(record, `missing screenshot ${expected.file}`);
    assert.equal(record.kind, expected.kind);
    assert.deepEqual(record.viewport, expected.viewport);
    assert.deepEqual({ width: record.width, height: record.height }, expected.viewport);
    const bytes = showBytes(proofCommit, proofDir + "/" + expected.file);
    assert.equal(record.bytes, bytes.length);
    assert.equal(record.sha256, sha256(bytes));
    assert.deepEqual(pngDimensions(bytes), expected.viewport);
  }
  const runScreenshots = evidence.runs.flatMap((run) => run.screenshots).sort();
  assert.deepEqual(runScreenshots, expectedShots.map((shot) => shot.file).sort());
});

check("browser-log", () => {
  assert.match(browserLog, /^C-09 H0 browser proof$/m);
  assert.match(browserLog, /^source\.commit: bb796bd1efa4966063a2982d2c31c6f5b6e639a0$/m);
  assert.match(browserLog, /^source\.changes: \(clean\)$/m);
  assert.match(browserLog, /^fixture: ed8a7c869458725112449851916f94b8395b085d3939979e295f7b47a611cc3b \(2499 bytes\)$/m);
  assert.match(browserLog, /^test: d91055694f7b9ab8cabbd17683baa081c95f8f271dd954e5afb173509a079de5 \(21714 bytes\)$/m);
  assert.match(browserLog, /^exit: 0$/m);
  assert.match(browserLog, /^C-09 PASS: connected geometry restored after reload at both viewports; 4 captures written for inspection$/m);
  assert.match(browserLog, /^\[desktop-1280x800\].*12 rendered entities; 10 connections; split=split\/75; .*errors=0; 2 screenshots$/m);
  assert.match(browserLog, /^\[tablet-834x1112\].*12 rendered entities; 10 connections; split=stacked\/n\/a; .*errors=0; 2 screenshots$/m);
  assert.match(browserLog, /^runs\/desktop-1280x800\/01-workspace\.png 1280x800 104546 bytes 93e513228bdc24b82d50db2b776086f76e451c4978b7bd94303a857201186895$/m);
  assert.match(browserLog, /^runs\/tablet-834x1112\/02-fillet-zoom\.png 834x1112 103114 bytes f2e753d4e6f7e61c52a97b6fa8d6c57cafcf47822728d6412d8100f6191c6726$/m);
  assert.match(browserLog, /^browserErrors: 0$/m);
  assert.equal(asciiOnly(browserLog), true);
});

check("harness-integrity", () => {
  assert.match(harness, /connectedPrecisionFixture/);
  assert.match(harness, /saveArchitect/);
  assert.match(harness, /loadArchitect/);
  assert.match(harness, /page\.reload/);
  assert.match(harness, /fitPlan/);
  assert.match(harness, /widenPlan/);
  assert.match(harness, /showPlan/);
  assert.match(harness, /page\.mouse\.wheel/);
  assert.match(harness, /01-workspace\.png/);
  assert.match(harness, /02-fillet-zoom\.png/);
  assert.equal(harness.includes("tap("), false);
  assert.equal(asciiOnly(harness), true);
});

check("h1-proof-record", () => {
  assert.match(proofRecord, /^# C-09 - connected offset, trim, extend and fillet geometry$/m);
  assert.match(proofRecord, /bb796bd1efa4966063a2982d2c31c6f5b6e639a0/);
  assert.match(proofRecord, /25\/25/);
  assert.match(proofRecord, /29\/29/);
  assert.match(proofRecord, /\| rendered entities \| 12 \| 12 \|/);
  assert.match(proofRecord, /\| connections checked \| 10 \| 10 \|/);
  assert.match(proofRecord, /four inspected/);
  assert.match(proofRecord, /desktop wheel/);
  assert.match(proofRecord, /Synthetic fixture only/);
  assert.match(proofRecord, /Jev review remains pending/);
  assert.match(currentSteps, /3819ee2785bda428c6d44e45896065a1c934bafa/);
  assert.match(currentSteps, /Commit-pinned verification/);
  assert.match(currentSteps, /verify\.mjs/);
  assert.match(currentSteps, /verification\.log/);
  assert.equal(asciiOnly(proofRecord), true);
  assert.equal(asciiOnly(currentSteps), true);
});

check("h1-checklist-row", () => {
  const row = checklist.match(/^- \[( |x)\] \*\*C-09\b[^\n]*$/m);
  assert.ok(row, "missing C-09 row");
  assert.equal(row[1], "x");
  assert.match(row[0], /State: verified/);
  assert.match(row[0], /reviewed by Codex 2026-10-21/);
  assert.match(row[0], /Jev review pending/);
  assert.match(row[0], /proof\/growth\/2026-10-21-c09-connected-geometry\/steps\/C-09\.md/);
  assert.match(row[0], /Code commit `bb796bd1`/);
  assert.match(row[0], /12 entities with 10 connected endpoints/);
  assert.match(row[0], /25\/25/);
  assert.match(row[0], /npx tsc --noEmit/);
  assert.match(row[0], /npm run build/);
  assert.equal(row[0].includes("Remaining:"), false);
});

check("checklist-counts", () => {
  assert.equal(checklistRows.length, 375);
  assert.equal(checklistCounts.verified, 16);
  assert.equal(checklistCounts.partial, 92);
  assert.equal(checklistChecked, 16);
  assert.equal(checklistRows.find((row) => row.id === "C-09").checked, true);
  assert.equal(checklistRows.find((row) => row.id === "C-09").state, "verified");
  assert.match(checklist, /^\| verified \| 16 \|/m);
  assert.match(checklist, /^\| partial \| 92 \|/m);
  assert.match(checklist, /108 \/ 375 state coverage = 16 verified \+ 92 partial/);
  assert.match(checklist, /^\*\*16 A.Z rows carry a verified state, and 16 rows are ticked:/m);
  assert.match(checklist, /`C-09`/);
});

check("generated-register", () => {
  assert.equal(validation.verifiedRequirements, 16);
  assert.match(crosswalk, /assert\.equal\(verified\.length, 16\)/);
  assert.match(crosswalk, /"C-09"/);
  assert.match(crosswalk, /assert\.equal\(validation\.verifiedRequirements, 16\)/);
  assert.match(crosswalk, /<strong>16<\/strong><span>Acceptance rows checked<\/span>/);
  assert.equal(catalogueItems.length, 375);
  assert.equal(catalogueItems.filter((item) => item.state === "verified").length, 16);
  assert.equal(catalogueItems.filter((item) => item.state === "partial").length, 92);
  assert.equal(catalogueItems.filter((item) => item.checked).length, 16);
  const c09 = catalogueItems.find((item) => item.id === "C-09");
  assert.equal(c09.state, "verified");
  assert.equal(c09.checked, true);
  assert.ok(c09.evidence.includes(proofDir + "/steps/C-09.md"));
  const q05 = catalogueItems.find((item) => item.id === "Q-05");
  assert.equal(q05.state, "planned");
  assert.equal(q05.checked, false);
  const z12 = catalogueItems.find((item) => item.id === "Z-12");
  assert.equal(z12.state, "partial");
  assert.equal(z12.checked, false);
  assert.match(report, /<strong>16<\/strong><span>Acceptance rows checked<\/span>/);
  assert.match(report, /<strong>16<\/strong><span>Rows assessed as verified<\/span>/);
  assert.match(report, /<div class="state-count" data-state="partial"><div><strong>92<\/strong><span>Partial<\/span>/);
  assert.match(report, /C-09/);
  assert.ok(
    requirementsCsv.includes(
      '"C-09","CAD precision and drawing tools","Offset, trim, extend and fillet","Edge cases retain valid connected geometry","verified"',
    ),
  );
});

check("h1-walkthrough-and-addendum", () => {
  assert.match(h1Walkthrough, /C-09 connected precision geometry proven, 15 to 16 verified/);
  assert.match(h1Walkthrough, /Code\/test commit `bb796bd1`/);
  assert.match(h1Walkthrough, /16 \/ 375 \(4\.3%\)/);
  assert.match(h1Walkthrough, /proof\/growth\/2026-10-21-c09-connected-geometry/);
  assert.match(h1Walkthrough, /Jev review remains pending/);
  assert.match(currentWalkthrough, /Proof commit: `3819ee2785bda428c6d44e45896065a1c934bafa`/);
  assert.match(currentWalkthrough, /verification\.log/);
});

check("addendum-scope", () => {
  // The scope of the addendum is checked against the commit that introduced
  // this verifier, not against the current working tree: later A-Z rows move
  // the register on, and the C-09 evidence stays bound to its own commits.
  const addendumCommit = gitText([
    "log",
    "--format=%H",
    "--diff-filter=A",
    "--",
    proofDir + "/verify.mjs",
  ])
    .split("\n")
    .filter(Boolean)[0];
  assert.ok(addendumCommit, "the addendum commit must exist");
  assert.deepEqual(names(addendumCommit), [
    proofDir + "/steps/C-09.md",
    proofDir + "/verification.log",
    proofDir + "/verify.mjs",
    "walkthrough.md",
  ].sort());
  const changed = gitText(["diff", "--name-only", proofCommit, "--", stepsPath, "walkthrough.md"])
    .split("\n")
    .filter(Boolean)
    .sort();
  assert.deepEqual(changed, [stepsPath, "walkthrough.md"].sort());
  assert.equal(existsSync(resolve(repoRoot, proofDir, "verify.mjs")), true);
  assert.equal(gitText(["status", "--porcelain", "--", "src"]), "");
  assert.equal(evidence.source.changes, "");
});

check("ascii-and-synthetic", () => {
  for (const [label, text] of [
    ["proof record", proofRecord],
    ["browser log", browserLog],
    ["browser json", JSON.stringify(evidence)],
    ["browser harness", harness],
    ["unit log", testLog],
    ["build log", buildLog],
    ["coverage log", coverageLog],
    ["addendum record", currentSteps],
  ]) {
    assert.equal(asciiOnly(text), true, label + " contains non-ASCII");
  }
  assert.match(h0Fixture, /No customer plan, address, model/);
  assert.equal(h0Fixture.includes("address: \""), false);
});

const summary = {
  result: failures ? "FAIL" : "PASS",
  checks: checks.length,
  failures,
  source: {
    codeCommit,
    codeSubject: subject(codeCommit),
    proofCommit,
    proofSubject: subject(proofCommit),
  },
  fixture: {
    bytes: h0FixtureBytes.length,
    sha256: sha256(h0FixtureBytes),
  },
  browser: {
    runs: evidence.runs.length,
    screenshots: evidence.screenshots.length,
    errors: evidence.browserErrors.length,
    channel: evidence.browser.channel,
    version: evidence.browser.version,
  },
  register: {
    verified: checklistCounts.verified,
    partial: checklistCounts.partial,
    checked: checklistChecked,
    coverage: "108 / 375",
    completion: "16 / 375 (4.3%)",
  },
  checksList: checks,
};
console.log(JSON.stringify(summary, null, 2));
process.exitCode = failures ? 1 : 0;
