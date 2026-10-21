import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-10-21-e03-price-book-revisions";
const codeCommit = "3f7a8a1252635bd5945f10bf5833ab0c63b5e9f0";
const proofCommit = "5dfb78c72617c93fe36fd0fb45bf883ea06f103b";
const testPath = "src/studio/pricing/priceBookRevision.test.ts";
const manifestPath = "scripts/src-test-files.json";
const fixtureOne = packageRel + "/fixtures/e03-r1.csv";
const fixtureTwo = packageRel + "/fixtures/e03-r2.csv";
const stepsPath = packageRel + "/steps/E-03.md";
const registerPaths = [
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "planning/professional-coverage/validation.json",
  "planning/professional-coverage/audit-crosswalk.test.mjs",
  "public/industry-coverage/index.html",
  "public/industry-coverage/catalogue.json",
  "public/industry-coverage/requirements.csv",
];
const expectedCodeFiles = [manifestPath, testPath].sort();
const expectedProofFiles = [
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "planning/professional-coverage/audit-crosswalk.test.mjs",
  "planning/professional-coverage/validation.json",
  packageRel + "/browser/e03-price-book-revisions.json",
  packageRel + "/browser/e03-price-book-revisions.log",
  packageRel + "/browser/e03-price-book-revisions.mjs",
  fixtureOne,
  fixtureTwo,
  packageRel + "/runs/desktop-1280x800/01-library-revisions.png",
  packageRel + "/runs/desktop-1280x800/02-worksheet-line.png",
  packageRel + "/runs/desktop-1280x800/03-issued-quote.png",
  packageRel + "/runs/tablet-834x1112/01-library-revisions.png",
  packageRel + "/runs/tablet-834x1112/02-worksheet-line.png",
  packageRel + "/runs/tablet-834x1112/03-issued-quote.png",
  stepsPath,
  packageRel + "/tests/coverage-tests.log",
  packageRel + "/tests/price-book-tests.log",
  packageRel + "/tests/typecheck-and-build.log",
  "public/industry-coverage/catalogue.json",
  "public/industry-coverage/index.html",
  "public/industry-coverage/requirements.csv",
  "walkthrough.md",
].sort();
const expectedShots = [
  { file: "runs/desktop-1280x800/01-library-revisions.png", kind: "named price book with two supplier revisions", width: 1280, height: 800 },
  { file: "runs/desktop-1280x800/02-worksheet-line.png", kind: "priced line still on revision 1 with the newer revision reported", width: 1280, height: 800 },
  { file: "runs/desktop-1280x800/03-issued-quote.png", kind: "issued estimate frozen against price book revision 1", width: 1280, height: 800 },
  { file: "runs/tablet-834x1112/01-library-revisions.png", kind: "named price book with two supplier revisions", width: 834, height: 1112 },
  { file: "runs/tablet-834x1112/02-worksheet-line.png", kind: "priced line still on revision 1 with the newer revision reported", width: 834, height: 1112 },
  { file: "runs/tablet-834x1112/03-issued-quote.png", kind: "issued estimate frozen against price book revision 1", width: 834, height: 1112 },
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

const evidence = JSON.parse(showText(proofCommit, packageRel + "/browser/e03-price-book-revisions.json"));
const browserLog = showText(proofCommit, packageRel + "/browser/e03-price-book-revisions.log");
const harness = showText(proofCommit, packageRel + "/browser/e03-price-book-revisions.mjs");
const testLog = showText(proofCommit, packageRel + "/tests/price-book-tests.log");
const buildLog = showText(proofCommit, packageRel + "/tests/typecheck-and-build.log");
const coverageLog = showText(proofCommit, packageRel + "/tests/coverage-tests.log");
const proofRecord = showText(proofCommit, stepsPath);
const checklist = showText(proofCommit, "PROFESSIONAL-A-Z-CHECKLIST.md");
const validation = JSON.parse(showText(proofCommit, "planning/professional-coverage/validation.json"));
const crosswalk = showText(proofCommit, "planning/professional-coverage/audit-crosswalk.test.mjs");
const report = showText(proofCommit, "public/industry-coverage/index.html");
const catalogue = JSON.parse(showText(proofCommit, "public/industry-coverage/catalogue.json"));
const requirementsCsv = showText(proofCommit, "public/industry-coverage/requirements.csv");
const h1Walkthrough = showText(proofCommit, "walkthrough.md");
const codeTest = showText(codeCommit, testPath);
const codeTestBytes = showBytes(codeCommit, testPath);
const codeManifest = showText(codeCommit, manifestPath);
const fixtureOneBytes = showBytes(proofCommit, fixtureOne);
const fixtureTwoBytes = showBytes(proofCommit, fixtureTwo);
const fixtureOneText = showText(proofCommit, fixtureOne);
const fixtureTwoText = showText(proofCommit, fixtureTwo);
const currentSteps = rootText(stepsPath);
const currentWalkthrough = rootText("walkthrough.md");
const catalogueItems = catalogue.categories.flatMap((category) => category.items);
const checklistRows = [
  ...checklist.matchAll(/^- \[( |x)\] \*\*([A-Z]{1,2}-\d{2})\b[^\n]*?State: ([a-z-]+)/gm),
].map((match) => ({ checked: match[1] === "x", id: match[2], state: match[3] }));

check("code-commit-test-only", () => {
  assert.equal(subject(codeCommit), "test(e03): assert an old estimate reproduces against its original price book revision");
  assert.deepEqual(names(codeCommit), expectedCodeFiles);
  assert.ok(names(codeCommit).every((path) => path === testPath || path === manifestPath));
  assert.match(codeManifest, /"src\/studio\/pricing\/priceBookRevision\.test\.ts"/);
});

check("proof-commit-scope", () => {
  assert.equal(subject(proofCommit), "proof(e03): tick old estimate reproducibility with browser evidence");
  assert.equal(parent(proofCommit), codeCommit);
  assert.deepEqual(names(proofCommit), expectedProofFiles);
  assert.ok(names(proofCommit).every((path) => !path.startsWith("src/")));
  assert.ok(names(proofCommit).every((path) => !/LEDGER|master-plan/.test(path)));
});

check("source-blobs", () => {
  assert.equal(codeTestBytes.length, 7570);
  assert.equal(sha256(codeTestBytes), "ab124b2481a5656eb93a1ee51df668542feaf49d7cbedbc0368f6946b72a0029");
  assert.match(codeTest, /an old estimate reproduces against its original price book revision after a newer revision and a reload/);
  assert.match(codeTest, /supplier revisions coexist and the earlier revision keeps its original rates/);
  assert.match(codeTest, /a new estimate priced from the newer revision differs while the old estimate is untouched/);
  assert.equal(fixtureOneBytes.length, 136);
  assert.equal(sha256(fixtureOneBytes), "ec7e6a50031093d7a69efed645ad8007f375b28732fd11eb4b0adb578631d807");
  assert.equal(fixtureTwoBytes.length, 136);
  assert.equal(sha256(fixtureTwoBytes), "231f4ced34c12af93ca6317943c0620dd24ee1627a7b32e61e3284a61462c02d");
  assert.match(fixtureOneText, /18\.50/);
  assert.match(fixtureTwoText, /24\.00/);
  assert.equal(fixtureOneText.includes("@"), false);
  assert.equal(fixtureTwoText.includes("@"), false);
});

check("h0-price-book-tests-log", () => {
  assert.match(testLog, /^E-03 H0 price book tests$/m);
  assert.match(testLog, /^source\.commit: 3f7a8a1252635bd5945f10bf5833ab0c63b5e9f0$/m);
  assert.match(testLog, /^source\.changes: \(clean\)$/m);
  assert.match(testLog, /^fixture: proof\/growth\/2026-10-21-e03-price-book-revisions\/fixtures\/e03-r1\.csv ec7e6a50031093d7a69efed645ad8007f375b28732fd11eb4b0adb578631d807 \(136 bytes\)$/m);
  assert.match(testLog, /^fixture: proof\/growth\/2026-10-21-e03-price-book-revisions\/fixtures\/e03-r2\.csv 231f4ced34c12af93ca6317943c0620dd24ee1627a7b32e61e3284a61462c02d \(136 bytes\)$/m);
  assert.match(testLog, /^test: src\/studio\/pricing\/priceBookRevision\.test\.ts ab124b2481a5656eb93a1ee51df668542feaf49d7cbedbc0368f6946b72a0029 \(7570 bytes\)$/m);
  assert.match(testLog, /^# tests 21$/m);
  assert.match(testLog, /^# pass 21$/m);
  assert.match(testLog, /^# fail 0$/m);
  assert.match(testLog, /^exit: 0$/m);
  assert.equal(asciiOnly(testLog), true);
});

check("h0-typecheck-and-build-log", () => {
  const currentBuildLog = rootText(packageRel + "/tests/typecheck-and-build.log");
  assert.match(currentBuildLog, /^E-03 H0 typecheck and build$/m);
  assert.match(currentBuildLog, /^source\.commit: 3f7a8a1252635bd5945f10bf5833ab0c63b5e9f0$/m);
  assert.match(currentBuildLog, /^source\.changes: \(clean\)$/m);
  assert.match(currentBuildLog, /^\$ npm run typecheck$/m);
  assert.match(currentBuildLog, /^\$ npm run build$/m);
  assert.match(currentBuildLog, /^exit: 0$/m);
  assert.match(currentBuildLog, /vite v8\.2\.2 building client environment/);
  assert.match(currentBuildLog, /DATABASE_URL not set/);
  assert.equal(asciiOnly(currentBuildLog), true);
  // The H1 proof commit captured this log before a whitespace-trimming pass
  // restored the "$ " prefix on the typecheck command line. The two blobs must
  // differ by that one character and nothing else.
  assert.equal(buildLog.replace("\n npm run typecheck\n", "\n$ npm run typecheck\n"), currentBuildLog);
  assert.equal(buildLog, showText(proofCommit, packageRel + "/tests/typecheck-and-build.log"));
});

check("h1-coverage-log", () => {
  assert.match(coverageLog, /^E-03 H1 coverage suite$/m);
  assert.match(coverageLog, /^code commit: 3f7a8a1252635bd5945f10bf5833ab0c63b5e9f0 \(H0\)$/m);
  assert.match(coverageLog, /^exit: 0$/m);
  assert.match(coverageLog, /^# tests 29$/m);
  assert.match(coverageLog, /^# pass 29$/m);
  assert.match(coverageLog, /^# fail 0$/m);
  assert.equal(asciiOnly(coverageLog), true);
});

check("evidence-envelope", () => {
  assert.equal(evidence.schema, "xray.e03.price-book-revisions/v1");
  assert.equal(evidence.result, "PASS");
  assert.equal(evidence.baseUrl, "http://127.0.0.1:8080/");
  assert.equal(evidence.source.commit, codeCommit);
  assert.equal(evidence.source.codeCommit, codeCommit);
  assert.equal(evidence.source.subject, subject(codeCommit));
  assert.equal(evidence.source.changes, "");
  assert.equal(evidence.runs.length, 2);
  assert.equal(evidence.screenshots.length, 6);
  assert.deepEqual(evidence.browserErrors, []);
  assert.equal(evidence.fixtures.revisionOne.sha256, sha256(fixtureOneBytes));
  assert.equal(evidence.fixtures.revisionTwo.sha256, sha256(fixtureTwoBytes));
  assert.equal(evidence.test.sha256, sha256(codeTestBytes));
  assert.match(evidence.startedAt, /^2026-10-21T/);
  assert.match(evidence.finishedAt, /^2026-10-21T/);
  assert.equal(asciiOnly(JSON.stringify(evidence)), true);
});

check("browser-runs", () => {
  for (const run of evidence.runs) {
    assert.ok(["desktop-1280x800", "tablet-834x1112"].includes(run.name));
    assert.equal(run.viewport.width, run.name.startsWith("desktop") ? 1280 : 834);
    assert.equal(run.viewport.height, run.name.startsWith("desktop") ? 800 : 1112);
    assert.match(run.reviewOne, /Create QA supplier rates \| 2 rates/);
    assert.match(run.reviewTwo, /Append revision to QA supplier rates \| 2 rates/);
    assert.deepEqual(run.revisionOptions, ["Revision 2 | 2026-10-22", "Revision 1 | 2026-10-21"]);
    const stored = run.stored;
    assert.equal(stored.blocked, false);
    assert.equal(stored.error, null);
    assert.equal(stored.books.length, 1);
    assert.equal(stored.books[0].name, "QA supplier rates");
    assert.equal(stored.books[0].revisions.length, 2);
    assert.equal(stored.books[0].revisions[0].revision, 1);
    assert.equal(stored.books[0].revisions[0].rates[0].rate, 18.5);
    assert.equal(stored.books[0].revisions[0].sha256, sha256(fixtureOneBytes));
    assert.equal(stored.books[0].revisions[1].revision, 2);
    assert.equal(stored.books[0].revisions[1].rates[0].rate, 24);
    assert.equal(stored.books[0].revisions[1].sha256, sha256(fixtureTwoBytes));
    assert.equal(stored.worksheet[0].bookRevision, 1);
    assert.equal(stored.worksheet[0].sourceLine, 2);
    assert.equal(stored.worksheet[0].quantity, "3");
    assert.equal(stored.issuedQuote.reference, "Q-E03-R1");
    assert.equal(stored.issuedQuote.lines[0].rate, "18.50");
    assert.equal(stored.issuedQuote.lines[0].amount, "55.50");
    assert.equal(stored.issuedQuote.totals[0].amount, "55.50");
    assert.equal(stored.issuedQuote.totals[0].taxAmount, "5.55");
    assert.equal(stored.issuedQuote.totals[0].totalWithTax, "61.05");
    assert.equal(stored.issuedQuote.pricingBasis.books[0].revision, 1);
    assert.equal(stored.issuedQuote.pricingBasis.books[0].sha256, sha256(fixtureOneBytes));
    assert.deepEqual(run.browserErrors, []);
  }
});

check("screenshots", () => {
  assert.equal(evidence.screenshots.length, 6);
  assert.equal(new Set(evidence.screenshots.map((shot) => shot.file)).size, 6);
  assert.deepEqual(
    evidence.screenshots.map((shot) => shot.file).sort(),
    expectedShots.map((shot) => shot.file).sort(),
  );
  for (const expected of expectedShots) {
    const record = evidence.screenshots.find((candidate) => candidate.file === expected.file);
    assert.ok(record, "missing screenshot " + expected.file);
    assert.equal(record.kind, expected.kind);
    assert.equal(record.width, expected.width);
    assert.equal(record.height, expected.height);
    const bytes = showBytes(proofCommit, packageRel + "/" + expected.file);
    assert.equal(record.bytes, bytes.length);
    assert.equal(record.sha256, sha256(bytes));
    assert.deepEqual(pngDimensions(bytes), { width: expected.width, height: expected.height });
  }
  const runShots = evidence.runs.flatMap((run) => run.screenshots).sort();
  assert.deepEqual(runShots, expectedShots.map((shot) => shot.file).sort());
});

check("browser-log", () => {
  assert.match(browserLog, /^E-03 H0 browser proof$/m);
  assert.match(browserLog, /^source\.commit: 3f7a8a1252635bd5945f10bf5833ab0c63b5e9f0$/m);
  assert.match(browserLog, /^source\.changes: \(clean\)$/m);
  assert.match(browserLog, /^result: PASS$/m);
  assert.match(browserLog, /^schema: xray\.e03\.price-book-revisions\/v1$/m);
  assert.match(browserLog, /^exit: 0$/m);
  assert.match(browserLog, /^E-03 PASS: an old estimate reproduced against its original price book revision after a newer revision and a reload; 6 captures written for inspection$/m);
  assert.match(browserLog, /^\[desktop-1280x800\].*revisions=2; issued=Q-E03-R1 basis revision 1; line revision 1; rate 18\.50; total 61\.05; errors=0; 3 screenshots$/m);
  assert.match(browserLog, /^\[tablet-834x1112\].*revisions=2; issued=Q-E03-R1 basis revision 1; line revision 1; rate 18\.50; total 61\.05; errors=0; 3 screenshots$/m);
  assert.match(browserLog, /^browserErrors: 0$/m);
  for (const shot of expectedShots) {
    const record = evidence.screenshots.find((candidate) => candidate.file === shot.file);
    assert.ok(browserLog.includes(`${shot.file} ${shot.width}x${shot.height} ${record.bytes} bytes ${record.sha256}`));
  }
  assert.equal(asciiOnly(browserLog), true);
});

check("harness-integrity", () => {
  assert.match(harness, /Supplier price file/);
  assert.match(harness, /setInputFiles/);
  assert.match(harness, /Review import/);
  assert.match(harness, /Save reviewed price book/);
  assert.match(harness, /Use rate/);
  assert.match(harness, /Add reviewed priced line/);
  assert.match(harness, /Review quote for issue/);
  assert.match(harness, /Mark quote as issued/);
  assert.match(harness, /page\.reload/);
  assert.match(harness, /readStoredLibrary/);
  assert.match(harness, /Newer pricing is available/);
  assert.match(harness, /QA synthetic customer/);
  assert.equal(harness.includes("tap("), false);
  assert.equal(asciiOnly(harness), true);
});

check("h1-proof-record", () => {
  assert.match(proofRecord, /^# E-03 - an old estimate reproduces against its original price book revision$/m);
  assert.match(proofRecord, /3f7a8a1252635bd5945f10bf5833ab0c63b5e9f0/);
  assert.match(proofRecord, /21\/21/);
  assert.match(proofRecord, /tests\/coverage-tests\.log/);
  assert.match(proofRecord, /17 verified \+ 91 partial/);
  assert.match(proofRecord, /108 \/ 375 state coverage/);
  assert.match(proofRecord, /17 \/ 375 = 4\.5%/);
  assert.match(proofRecord, /six inspected captures/i);
  assert.match(proofRecord, /Jev review remains pending/);
  assert.match(currentSteps, /29\/29/);
  assert.match(currentSteps, /5dfb78c72617c93fe36fd0fb45bf883ea06f103b/);
  assert.match(currentSteps, /Commit-pinned verification/);
  assert.match(currentSteps, /verify\.mjs/);
  assert.match(currentSteps, /verification\.log/);
  assert.equal(asciiOnly(proofRecord), true);
  assert.equal(asciiOnly(currentSteps), true);
});

check("h1-checklist-row", () => {
  const row = checklist.match(/^- \[( |x)\] \*\*E-03\b[^\n]*$/m);
  assert.ok(row, "missing E-03 row");
  assert.equal(row[1], "x");
  assert.match(row[0], /State: verified/);
  assert.match(row[0], /reviewed by Codex 2026-10-21/);
  assert.match(row[0], /Jev review pending/);
  assert.match(row[0], /proof\/growth\/2026-10-21-e03-price-book-revisions\/steps\/E-03\.md/);
  assert.match(row[0], /Code commit `3f7a8a12`/);
  assert.match(row[0], /3 ea x 18\.50 = AUD 55\.50/);
  assert.match(row[0], /AUD 61\.05/);
  assert.match(row[0], /21\/21/);
  assert.match(row[0], /npx tsc --noEmit/);
  assert.match(row[0], /npm run build/);
  assert.equal(row[0].includes("Remaining:"), false);
});

check("register-counts", () => {
  assert.equal(checklistRows.length, 375);
  assert.equal(checklistRows.filter((row) => row.state === "verified").length, 17);
  assert.equal(checklistRows.filter((row) => row.state === "partial").length, 91);
  assert.equal(checklistRows.filter((row) => row.checked).length, 17);
  assert.equal(checklistRows.find((row) => row.id === "E-03").checked, true);
  assert.equal(checklistRows.find((row) => row.id === "E-03").state, "verified");
  assert.match(checklist, /^\| verified \| 17 \|/m);
  assert.match(checklist, /^\| partial \| 91 \|/m);
  assert.match(checklist, /108 \/ 375 state coverage = 17 verified \+ 91 partial/);
  assert.match(checklist, /^\*\*17 A.Z rows carry a verified state, and 17 rows are ticked:/m);
  assert.match(checklist, /`E-03`/);
  assert.equal(validation.verifiedRequirements, 17);
  assert.match(crosswalk, /assert\.equal\(verified\.length, 17\)/);
  assert.match(crosswalk, /"E-03"/);
  assert.match(crosswalk, /assert\.equal\(validation\.verifiedRequirements, 17\)/);
  assert.match(crosswalk, /<strong>17<\/strong><span>Acceptance rows checked<\/span>/);
  assert.equal(catalogueItems.length, 375);
  assert.equal(catalogueItems.filter((item) => item.state === "verified").length, 17);
  assert.equal(catalogueItems.filter((item) => item.state === "partial").length, 91);
  assert.equal(catalogueItems.filter((item) => item.checked).length, 17);
  const e03 = catalogueItems.find((item) => item.id === "E-03");
  assert.equal(e03.state, "verified");
  assert.equal(e03.checked, true);
  assert.ok(e03.evidence.includes(stepsPath));
  const q05 = catalogueItems.find((item) => item.id === "Q-05");
  assert.equal(q05.state, "planned");
  assert.equal(q05.checked, false);
  assert.match(report, /<strong>17<\/strong><span>Acceptance rows checked<\/span>/);
  assert.match(report, /<strong>17<\/strong><span>Rows assessed as verified<\/span>/);
  assert.match(report, /<div class="state-count" data-state="partial"><div><strong>91<\/strong><span>Partial<\/span>/);
  assert.ok(
    requirementsCsv.includes(
      '"E-03","Estimation, pricing and commercial work","Named price books and revisions","Supplier revisions coexist and old estimates remain reproducible","verified"',
    ),
  );
});

check("h1-walkthrough-and-addendum", () => {
  assert.match(h1Walkthrough, /E-03 old estimate reproducibility proven, 16 to 17 verified/);
  assert.match(h1Walkthrough, /Code\/test commit `3f7a8a12`/);
  assert.match(h1Walkthrough, /17 \/ 375 \(4\.5%\)/);
  assert.match(h1Walkthrough, /proof\/growth\/2026-10-21-e03-price-book-revisions/);
  assert.match(h1Walkthrough, /Jev review remains pending/);
  assert.match(currentWalkthrough, /Proof commit: `5dfb78c72617c93fe36fd0fb45bf883ea06f103b`/);
  assert.match(currentWalkthrough, /verification\.log/);
});

check("addendum-scope", () => {
  for (const path of registerPaths) {
    assert.equal(rootText(path), showText(proofCommit, path), "addendum changed " + path);
  }
  const changed = gitText(["diff", "--name-only", proofCommit, "--", stepsPath, "walkthrough.md"])
    .split("\n")
    .filter(Boolean)
    .sort();
  assert.deepEqual(changed, [stepsPath, "walkthrough.md"].sort());
  const scoped = gitText([
    "diff",
    "--name-only",
    proofCommit,
    "--",
    packageRel,
    "PROFESSIONAL-A-Z-CHECKLIST.md",
    "planning/professional-coverage",
    "public/industry-coverage",
    "walkthrough.md",
    "src",
    "scripts",
  ])
    .split("\n")
    .filter(Boolean);
  const untracked = gitText(["ls-files", "--others", "--exclude-standard", "--", packageRel])
    .split("\n")
    .filter(Boolean);
  const addendumPaths = [...new Set([...scoped, ...untracked])].sort();
  assert.deepEqual(addendumPaths, [
    packageRel + "/tests/typecheck-and-build.log",
    packageRel + "/verification.log",
    packageRel + "/verify.mjs",
    stepsPath,
    "walkthrough.md",
  ].sort());
  assert.equal(existsSync(resolve(repoRoot, packageRel, "verify.mjs")), true);
  assert.equal(gitText(["status", "--porcelain", "--", "src", "scripts"]), "");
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
    ["fixture revision 1", fixtureOneText],
    ["fixture revision 2", fixtureTwoText],
  ]) {
    assert.equal(asciiOnly(text), true, label + " contains non-ASCII");
  }
  assert.equal(fixtureOneText.includes("Annie Street"), false);
  assert.equal(fixtureTwoText.includes("Annie Street"), false);
  assert.match(fixtureOneText, /Synthetic treated pine post/);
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
  fixtures: {
    revisionOne: { bytes: fixtureOneBytes.length, sha256: sha256(fixtureOneBytes) },
    revisionTwo: { bytes: fixtureTwoBytes.length, sha256: sha256(fixtureTwoBytes) },
  },
  test: { bytes: codeTestBytes.length, sha256: sha256(codeTestBytes) },
  browser: {
    runs: evidence.runs.length,
    screenshots: evidence.screenshots.length,
    errors: evidence.browserErrors.length,
    channel: evidence.browser.channel,
    version: evidence.browser.version,
  },
  register: {
    verified: checklistRows.filter((row) => row.state === "verified").length,
    partial: checklistRows.filter((row) => row.state === "partial").length,
    checked: checklistRows.filter((row) => row.checked).length,
    coverage: "108 / 375",
    completion: "17 / 375 (4.5%)",
  },
  checksList: checks,
};
console.log(JSON.stringify(summary, null, 2));
process.exitCode = failures ? 1 : 0;
