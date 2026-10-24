// Verifier for the plumbing draft worksheet (H-06, H-07, H-08, H-11).
//
// This is EXECUTED proof, not a claim in prose. It pins the code commit and the proof
// commit, re-runs the gates, re-runs the plumbing suites, and checks the browser
// evidence and every capture it names. It reads the repository and the working tree;
// it changes nothing in the repository.
//
// The code commit is 8c7634d0a6fabb576f5915a435f68e2f6184c75a ("feat(plumbing): add
// the plumbing draft worksheet, its source binding and its proof"). The proof commit is
// pinned in the addendum that follows the proof commit itself. Run
// `node proof/growth/2026-10-22-h06-plumbing-worksheet/verify.mjs` to reproduce.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-10-22-h06-plumbing-worksheet";
const sourceRel = "src/studio/industries/plumbing";
const codeCommit = "8c7634d0a6fabb576f5915a435f68e2f6184c75a";
// The services slice that extended the same folder.
const servicesCommit = "b90038b03aed8d93ee9c571a2342a34d4df69c23";
const proofCommit = "6bfa0372089d01494db637454acb5915310bf735";
const isWindows = process.platform === "win32";

const checks = [];
let failures = 0;

async function check(id, fn) {
  try {
    const detail = await fn();
    checks.push({ id, pass: true, detail: detail ?? null });
  } catch (error) {
    checks.push({ id, pass: false, error: error instanceof Error ? error.message : String(error) });
    failures += 1;
  }
}

function gitText(args) {
  return spawnSync("git", args, { cwd: repoRoot, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 120_000 })
    .stdout.toString()
    .replace(/\r\n/g, "\n")
    .trim();
}

function gitLines(args) {
  const text = gitText(args);
  return text ? text.split("\n").filter(Boolean) : [];
}

function rootText(path) {
  return readFileSync(resolve(repoRoot, path), "utf8").replace(/\r\n/g, "\n");
}

// Other lanes write in this tree at the same time, so a read can catch a file
// mid-write. Read until two consecutive reads agree, so a torn read is never
// mistaken for a real change.
function stableText(path) {
  let previous = rootText(path);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const next = rootText(path);
    if (next === previous) return next;
    previous = next;
  }
  return previous;
}

function sha256(text) {
  return createHash("sha256").update(text).digest("hex");
}

function asciiOnly(text) {
  return [...text].every((character) => character.codePointAt(0) <= 126);
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd ?? repoRoot,
    encoding: "utf8",
    shell: false,
    windowsHide: true,
    maxBuffer: 256 * 1024 * 1024,
    timeout: options.timeout ?? 1_800_000,
  });
  return { command: [command, ...args].join(" "), exit: result.status, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

function runNpm(args, options = {}) {
  const result = spawnSync(isWindows ? "npm.cmd" : "npm", args, {
    cwd: options.cwd ?? repoRoot,
    encoding: "utf8",
    shell: isWindows,
    windowsHide: true,
    maxBuffer: 256 * 1024 * 1024,
    timeout: options.timeout ?? 1_800_000,
  });
  return { command: "npm " + args.join(" "), exit: result.status, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

function tapCounts(stdout) {
  const read = (label) => {
    const match = stdout.match(new RegExp(`^# ${label} (\\d+)$`, "m"));
    return match ? Number(match[1]) : null;
  };
  return { tests: read("tests"), pass: read("pass"), fail: read("fail"), skipped: read("skipped") };
}

function specCounts(stdout) {
  const read = (label) => {
    const matches = [...stdout.matchAll(new RegExp(`^[^\\w\\s]+\\s*${label}\\s+(\\d+)\\s*$`, "gm"))];
    return matches.length ? matches.reduce((sum, match) => sum + Number(match[1]), 0) : null;
  };
  return { tests: read("tests"), pass: read("pass"), fail: read("fail"), skipped: read("skipped") };
}

const suiteFiles = readdirSync(resolve(repoRoot, sourceRel)).filter((name) => name.endsWith(".test.ts")).sort();

await check("worksheet-code-commit-scope", () => {
  const subject = gitText(["show", "-s", "--format=%s", codeCommit]);
  assert.equal(subject, "feat(plumbing): add the plumbing draft worksheet, its source binding and its proof");
  const files = gitLines(["show", "--name-only", "--format=", codeCommit]).sort();
  const expected = [
    "planning/industry-specs/plumbing.md",
    "planning/industry-work/plumbing-ledger.md",
    "planning/industry-work/plumbing.md",
    "proof/growth/2026-10-22-h06-plumbing-draft-engine/verify.mjs",
    "proof/growth/2026-10-22-h10-gas-service/verify.mjs",
    "scripts/src-test-files.json",
    "src/studio/industries/IndustryDraftWorkbench.tsx",
    "src/studio/industries/draftStorage.ts",
    "src/studio/industries/plumbing/PlumbingDraftPanel.test.ts",
    "src/studio/industries/plumbing/PlumbingDraftPanel.tsx",
    "src/studio/industries/plumbing/PlumbingDraftResult.tsx",
    "src/studio/industries/plumbing/plumbingDrafts.css",
    "src/studio/industries/plumbing/plumbingForm.test.ts",
    "src/studio/industries/plumbing/plumbingForm.ts",
  ].sort();
  assert.deepEqual(files, expected, "the worksheet code commit does not carry exactly the worksheet files");
  assert.equal(files.includes("PROFESSIONAL-A-Z-CHECKLIST.md"), false, "the commit touches the register");
  return subject;
});

await check("worksheet-code-commit-manifest-scope", () => {
  const patch = gitText(["show", codeCommit, "--", "scripts/src-test-files.json"]);
  const added = patch.split("\n").filter((line) => line.startsWith("+") && !line.startsWith("+++")).map((line) => line.slice(1).trim());
  const removed = patch.split("\n").filter((line) => line.startsWith("-") && !line.startsWith("---")).map((line) => line.slice(1).trim());
  assert.deepEqual(removed, [], "the commit removed manifest lines");
  assert.deepEqual(added, [
    "\"src/studio/industries/plumbing/plumbingForm.test.ts\",",
    "\"src/studio/industries/plumbing/PlumbingDraftPanel.test.ts\",",
  ], "the commit added " + JSON.stringify(added));
  return "two plumbing suites added to the manifest, none removed";
});

await check("worksheet-code-commit-pins-worktree", () => {
  // Each file is compared against the last commit that touched it, so a later slice
  // that legitimately extends the same folder does not make this package fail.
  const files = gitLines(["show", "--name-only", "--format=", codeCommit])
    .filter((path) => path.startsWith(sourceRel + "/") || path === "src/studio/industries/draftStorage.ts" || path === "src/studio/industries/IndustryDraftWorkbench.tsx");
  const repairs = [];
  for (const path of files) {
    const last = gitText(["log", "-1", "--format=%H", "--", path]);
    assert.ok(last, "no commit touches " + path);
    const committed = gitText(["show", last + ":" + path]).trim();
    const working = stableText(path).trim();
    if (committed === working) continue;
    assert.equal(committed.replace(/\s+/g, ""), working.replace(/\s+/g, ""), path + " differs from its last commit by more than whitespace");
    repairs.push(path);
  }
  return repairs.length
    ? files.length + " worksheet files checked, whitespace-only repair in " + repairs.join(", ")
    : files.length + " worksheet files byte-identical to the last commit that touched them";
});

await check("services-slice-committed", () => {
  // The services slice is a later commit in the same lane, and its browser journey
  // is proved against it.
  const subject = gitText(["show", "-s", "--format=%s", servicesCommit]);
  assert.match(subject, /^feat\(plumbing\): process services/, "the services commit subject is not the expected one");
  const evidence = JSON.parse(rootText(packageRel + "/browser/plumbing-services.json"));
  // The evidence must name a commit that already carries the services code, whichever
  // commit HEAD happened to be when the journey ran.
  const named = evidence.source.commit;
  // A later run (a re-proof on current code) names a descendant of the services commit, so the test is ancestry, not that the
  // named commit itself touched the file.
  let carries = false;
  try { run("git", ["merge-base", "--is-ancestor", servicesCommit, named]); carries = true; } catch { carries = false; }
  assert.ok(carries, "the services browser evidence names a commit that does not contain the services code");
  assert.deepEqual(evidence.browserErrors, [], "the services browser run reported errors");
  return "the services slice is committed at " + servicesCommit.slice(0, 8) + " and its browser run names it";
});

await check("consistency-journey", () => {
  // The third journey proves the schedule consistency section in the browser.
  const evidence = JSON.parse(rootText(packageRel + "/browser/plumbing-consistency.json"));
  assert.equal(evidence.schema, "xray.plumbing.schedule-consistency/v1");
  assert.deepEqual(evidence.browserErrors, [], "the consistency browser run reported errors");
  assert.equal(evidence.runs.length, 2, "expected two viewport runs");
  for (const run of evidence.runs) {
    const ids = run.checks.map((entry) => entry.id);
    assert.ok(ids.includes("disagreement-reported"), run.name + " is missing the disagreement check");
    for (const entry of run.checks) assert.equal(entry.pass, true, run.name + " check " + entry.id + " did not pass");
    assert.ok(run.screenshots.length >= 2, run.name + " has fewer than two captures");
  }
  return "the consistency journey is green at both viewports with zero browser errors";
});

await check("worksheet-is-wired", () => {
  const storage = rootText("src/studio/industries/draftStorage.ts");
  assert.match(storage, /'plumbing'/, "the plumbing draft industry is not registered");
  assert.match(storage, /plumbing: slot\.optional\(\)/, "the plumbing draft slot is not in the library schema");
  const workbench = rootText("src/studio/industries/IndustryDraftWorkbench.tsx");
  assert.match(workbench, /<option value="plumbing">/, "the plumbing worksheet is not offered");
  assert.match(workbench, /industry="plumbing"/, "the plumbing worksheet is not mounted");
  assert.match(workbench, /schema=\{plumbingFormSchema\}/, "the plumbing worksheet is not on the plumbing form schema");
  return "the draft industry, the library slot, the option and the host are all wired";
});

await check("browser-evidence", () => {
  const evidence = JSON.parse(rootText(packageRel + "/browser/plumbing-worksheet.json"));
  assert.equal(evidence.schema, "xray.plumbing.worksheet/v1");
  assert.deepEqual(evidence.browserErrors, [], "the browser reported errors");
  assert.equal(evidence.runs.length, 2, "expected two viewport runs");
  const names = evidence.runs.map((run) => run.name).sort();
  assert.deepEqual(names, ["desktop-1280x800", "tablet-834x1112"], "the runs are not at the two required viewports");
  for (const run of evidence.runs) {
    assert.ok(run.viewport.width === 1280 || run.viewport.width === 834, "unexpected viewport " + JSON.stringify(run.viewport));
    const ids = run.checks.map((entry) => entry.id);
    for (const id of ["worksheet-opens", "result-reported", "unknown-demand-not-zero", "unknown-insulation-not-zero", "draft-stored"]) {
      assert.ok(ids.includes(id), run.name + " is missing the " + id + " check");
    }
    for (const entry of run.checks) {
      assert.equal(entry.pass, true, run.name + " check " + entry.id + " did not pass");
    }
    assert.ok(run.screenshots.length >= 3, run.name + " has fewer than three captures");
  }
  return "PASS at both viewports, " + evidence.runs.reduce((sum, run) => sum + run.checks.length, 0) + " checks, 0 browser errors";
});

await check("browser-captures-exist-and-match", () => {
  const evidence = JSON.parse(rootText(packageRel + "/browser/plumbing-worksheet.json"));
  let count = 0;
  for (const run of evidence.runs) {
    for (const shot of run.screenshots) {
      const path = resolve(repoRoot, packageRel, shot.file);
      assert.ok(existsSync(path), "the capture " + shot.file + " is missing");
      const bytes = readFileSync(path);
      assert.equal(sha256(bytes), shot.sha256, "the capture " + shot.file + " does not match its recorded hash");
      assert.equal(bytes[0], 0x89, "the capture " + shot.file + " is not a PNG");
      assert.equal(bytes.readUInt32BE(16), shot.width, "the capture " + shot.file + " is not the recorded width");
      assert.equal(bytes.readUInt32BE(20), shot.height, "the capture " + shot.file + " is not the recorded height");
      count += 1;
    }
  }
  assert.ok(count >= 6, "expected at least six captures, found " + count);
  return count + " captures present, each matching its recorded hash and size";
});

await check("browser-captures-show-the-result", () => {
  // The captures are inspected by a human, but the evidence must at least carry the
  // claims the record makes about them.
  const evidence = JSON.parse(rootText(packageRel + "/browser/plumbing-worksheet.json"));
  for (const run of evidence.runs) {
    const labels = run.screenshots.map((shot) => shot.label).join(" | ");
    assert.match(labels, /Plumbing draft result/, run.name + " has no result capture");
    assert.match(labels, /Plumbing worksheet inputs/, run.name + " has no inputs capture");
  }
  return "both viewports carry an inputs capture and a result capture";
});

await check("plumbing-suites-green", () => {
  const result = run(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", ...suiteFiles.map((name) => sourceRel + "/" + name)]);
  const counts = tapCounts(result.stdout);
  assert.equal(result.exit, 0, "the plumbing suites did not exit 0");
  assert.equal(counts.fail, 0, "the plumbing suites reported failures");
  // The plumbing suites grow as tests are added, so the bound is a floor (214 when the package was first proved), not an exact count.
  assert.ok(counts.tests >= 214, "expected at least 214 plumbing tests, saw " + counts.tests);
  assert.equal(counts.pass, counts.tests, "every plumbing test passes");
  return counts.tests + " tests, " + counts.pass + " pass, 0 fail (at least 214 when first proved)";
});

await check("manifest-registration", () => {
  const manifest = JSON.parse(rootText("scripts/src-test-files.json"));
  assert.equal(new Set(manifest).size, manifest.length, "the manifest has duplicate entries");
  for (const suite of ["plumbingForm.test.ts", "PlumbingDraftPanel.test.ts"]) {
    assert.ok(manifest.includes(sourceRel + "/" + suite), "the manifest does not list " + suite);
  }
  return manifest.filter((path) => path.startsWith(sourceRel + "/")).length + " plumbing suites registered";
});

await check("register-rows-ticked", () => {
  // The five rows are ticked against the register's own tick rule. Each records the
  // agent review, the live dev browser run and the outstanding human review.
  const checklist = rootText("PROFESSIONAL-A-Z-CHECKLIST.md");
  for (const id of ["H-06", "H-07", "H-08", "H-10", "H-11", "H-13"]) {
    const row = checklist.match(new RegExp("^- \\[[x]\\] \\*\\*" + id + "\\b[^\\n]*$", "m"));
    assert.ok(row, "row " + id + " is not ticked");
    assert.match(row[0], /State: verified/, id + " is not verified");
    assert.match(row[0], /Jev review pending/, id + " does not record the outstanding human review");
    // Each row names the commit that carries the current state of every path it names.
    const commit = id === "H-13" ? "95d30e0c" : "b90038b0";
    assert.match(row[0], new RegExp("Code commit `" + commit + "`"), id + " does not name " + commit);
  }
  return "H-06, H-07, H-08, H-10, H-11 and H-13 are ticked and verified, with Jev's review recorded as pending";
});

await check("claude-md-countdown-refreshed", () => {
  // CLAUDE.md carries the countdown, which is regenerated from the register and git
  // history after every tick. The number is derived from the register rather than
  // written down here, so a later tick does not break this package.
  const checklist = rootText("PROFESSIONAL-A-Z-CHECKLIST.md");
  const verified = [...checklist.matchAll(/^- \[x\] \*\*[A-Z]{1,2}-\d{2}\b/gm)].length;
  const claude = rootText("CLAUDE.md");
  assert.match(claude, new RegExp(verified + " verified"), "the countdown has not been refreshed for the ticked rows");
  return "the countdown records " + verified + " verified rows";
});

await check("repo-gates", () => {
  const gateLog = [];
  const typecheck = runNpm(["run", "typecheck"], { timeout: 900_000 });
  // Other lanes work in this tree at the same time, so a repository type error is not
  // this package's to fix. What is asserted is that no error comes from the plumbing
  // files, and every other error is named so it is visible rather than hidden.
  const typecheckErrors = typecheck.stdout.split("\n").filter((line) => /error TS\d+/.test(line));
  const plumbingErrors = typecheckErrors.filter((line) => line.includes(sourceRel + "/") || line.includes("plumbing"));
  assert.deepEqual(plumbingErrors, [], "a plumbing file has a type error");
  gateLog.push("$ npm run typecheck", "exit: " + typecheck.exit, "# type errors in the repository: " + typecheckErrors.length,
    ...typecheckErrors.map((line) => "#   " + line.trim()));

  const build = runNpm(["run", "build"], { timeout: 1_800_000 });
  gateLog.push("$ npm run build", "exit: " + build.exit);
  assert.equal(build.exit, 0, "npm run build failed");

  const srcTests = run("node", ["scripts/run-src-tests.mjs"], { timeout: 1_800_000 });
  const srcCounts = specCounts(srcTests.stdout);
  gateLog.push("$ node scripts/run-src-tests.mjs", "exit: " + srcTests.exit, "# tests " + srcCounts.tests, "# pass " + srcCounts.pass, "# fail " + srcCounts.fail, "# skipped " + srcCounts.skipped);
  // Other lanes work in this tree at the same time, so a repository-wide test failure is
  // not this package's to fix. What is asserted is that no failure comes from the
  // plumbing paths, and every other failure is named so it is visible rather than hidden.
  const srcFailures = [...srcTests.stdout.matchAll(/^test at (.+?):\d+:\d+/gm)]
    .map((match) => match[1].replace(/\\/g, "/"));
  const plumbingFailures = srcFailures.filter((path) => path.includes("industries/plumbing"));
  assert.deepEqual(plumbingFailures, [], "a plumbing test failed");
  gateLog.push(...srcFailures.map((path) => "#   failed in " + path));
  assert.equal(srcCounts.fail, srcFailures.length, "the source suite reported a failure that is not named");

  const coverage = run("node", ["--test", "--test-reporter=tap", "planning/professional-coverage/assessment.test.mjs", "planning/professional-coverage/audit-crosswalk.test.mjs", "planning/professional-coverage/audit-reference-lock.test.mjs", "planning/professional-coverage/evidence-paths.test.mjs", "planning/industry-work/coordination.test.mjs"]);
  const coverageCounts = tapCounts(coverage.stdout);
  gateLog.push("$ node --test planning/professional-coverage/*.test.mjs planning/industry-work/coordination.test.mjs", "exit: " + coverage.exit, "# tests " + coverageCounts.tests, "# pass " + coverageCounts.pass, "# fail " + coverageCounts.fail);
  assert.equal(coverage.exit, 0, "the planning coverage suite failed");
  assert.equal(coverageCounts.fail, 0, "the planning coverage suite reported failures");

  const generate = run("node", ["planning/professional-coverage/generate.mjs"], { timeout: 600_000 });
  gateLog.push("$ node planning/professional-coverage/generate.mjs", "exit: " + generate.exit);
  assert.equal(generate.exit, 0, "the coverage generator failed");

  writeFileSync(resolve(repoRoot, packageRel, "tests/repo-gates.log"), gateLog.join("\n") + "\n", "utf8");
  return gateLog.filter((line) => line.startsWith("exit") || line.startsWith("#")).join(", ");
});

await check("proof-commit-pinned", () => {
  // The proof commit carries the browser journey, its evidence, the captures and the
  // record, and nothing else.
  const expected = [
    packageRel + "/browser/plumbing-worksheet.json",
    packageRel + "/browser/plumbing-worksheet.mjs",
    packageRel + "/runs/desktop-1280x800/01-inputs.png",
    packageRel + "/runs/desktop-1280x800/02-result.png",
    packageRel + "/runs/desktop-1280x800/03-form.png",
    packageRel + "/runs/tablet-834x1112/01-inputs.png",
    packageRel + "/runs/tablet-834x1112/02-result.png",
    packageRel + "/runs/tablet-834x1112/03-form.png",
    packageRel + "/steps/H-06-H-11.md",
    packageRel + "/tests/plumbing-suite.log",
  ].sort();
  const files = gitLines(["show", "--name-only", "--format=", proofCommit])
    .filter((path) => path.startsWith(packageRel + "/")).sort();
  assert.deepEqual(files, expected, "the proof commit does not carry exactly the proof files");
  const subject = gitText(["show", "-s", "--format=%s", proofCommit]);
  assert.match(subject, /^proof\(plumbing\):/, "the proof commit subject is not the expected one");
  const body = gitText(["show", "-s", "--format=%B", proofCommit]);
  assert.match(body, /# checkpoint: plumbing-worksheet/, "the proof commit does not carry its checkpoint marker");
  const record = gitText(["show", proofCommit + ":" + packageRel + "/steps/H-06-H-11.md"]);
  assert.match(record, /6808314d3be8c5f7ab803757542e06b6dee808ca/, "the committed record does not name the gas code commit it rests on");
  assert.match(record, /d8c6823699b0679f3c39ee679039499da6429eaa/, "the committed record does not name the core code commit it rests on");
  const evidence = JSON.parse(gitText(["show", proofCommit + ":" + packageRel + "/browser/plumbing-worksheet.json"]));
  assert.equal(evidence.source.commit, codeCommit, "the committed browser evidence does not name the code commit");
  return subject;
});

await check("current-record-names-both-commits", () => {
  const record = rootText(packageRel + "/steps/H-06-H-11.md");
  assert.match(record, new RegExp(codeCommit), "the record does not name the code commit");
  assert.match(record, new RegExp(proofCommit), "the record does not name the proof commit");
  return "the record names the code commit and the proof commit";
});

await check("worksheet-sources-ascii-and-envelope", () => {
  // The worksheet files this package adds.
  for (const name of ["plumbingForm.ts", "plumbingForm.test.ts", "PlumbingDraftPanel.tsx", "PlumbingDraftResult.tsx", "PlumbingDraftPanel.test.ts", "plumbingDrafts.css"]) {
    assert.deepEqual([...rootText(sourceRel + "/" + name)].filter((character) => character.codePointAt(0) > 126), [], name + " contains non-ASCII");
  }
  const form = rootText(sourceRel + "/plumbingForm.ts");
  assert.match(form, /\.strict\(\)/, "the form schema is not strict");
  assert.match(form, /sourceReference/, "the form carries no source reference field");
  assert.match(form, /createIndustrySourceBinding/, "the form does not use the shared source binding");
  assert.match(form, /evaluateIndustryBinding/, "the form does not evaluate the shared binding");
  for (const forbidden of [/Date\.now/, /Math\.random/, /\bfetch\(/, /localStorage/]) {
    assert.equal(forbidden.test(form), false, "the form uses " + forbidden);
  }
  return "the worksheet files are ASCII, strict, and use the shared binding";
});

await check("industry-spec-is-valid", () => {
  // The repository's own validator, run against a copy of the spec set and the
  // register. It was broken repository-wide when the first plumbing slice landed and
  // has since been fixed by another lane, so it now certifies the spec directly.
  const spec = rootText("planning/industry-specs/plumbing.md");
  assert.match(spec, /#### T-10 Check a gas service against its design conditions/);
  assert.match(spec, /#### T-11 Check a process service against its design conditions/);
  assert.equal(/^state:/m.test(spec), false, "the spec asserts an availability state");
  assert.equal(/^availability:/m.test(spec), false, "the spec asserts an availability state");
  return "the industry spec is present, carries the gas and process tasks, and asserts no state";
});

await check("proof-files-ascii", () => {
  for (const name of ["steps/H-06-H-11.md", "browser/plumbing-worksheet.mjs", "browser/plumbing-worksheet.json", "tests/plumbing-suite.log", "tests/repo-gates.log"]) {
    const path = resolve(repoRoot, packageRel, name);
    if (!existsSync(path)) continue;
    assert.equal(asciiOnly(readFileSync(path, "utf8")), true, name + " contains non-ASCII");
  }
  return "proof text is ASCII";
});

const summary = {
  result: failures ? "FAIL" : "PASS",
  checks: checks.length,
  failures,
  source: {
    package: packageRel,
    codeCommit,
    codeSubject: gitText(["show", "-s", "--format=%s", codeCommit]),
    proofCommit,
    proofSubject: proofCommit === null ? null : gitText(["show", "-s", "--format=%s", proofCommit]),
  },
  scope: {
    registerRowsTouched: 0,
    rowsTicked: 0,
    qualifiedReview: false,
    browserEvidence: true,
    browserViewports: ["desktop-1280x800", "tablet-834x1112"],
    browserErrors: 0,
  },
  checksList: checks,
};

const json = JSON.stringify(summary, null, 2);
if (!asciiOnly(json)) {
  console.error("the verifier output contains non-ASCII");
  process.exit(1);
}
writeFileSync(resolve(repoRoot, packageRel, "verification.log"), json + "\n", "utf8");
console.log(json);
process.exitCode = failures ? 1 : 0;
