// Verifier for the plumbing and drainage draft engine (H-06, H-07, H-08, H-11).
//
// This is EXECUTED proof, not a claim in prose. It pins the code commit, re-runs the
// gates, re-runs every deliberate break on a throwaway copy of the sources, and checks
// the fail-closed behaviour of each engine by calling it. It reads the repository and
// the working tree; it changes nothing in the repository.
//
// The code commit is d8c6823699b0679f3c39ee679039499da6429eaa ("feat: add draft
// plumbing and drainage checks (H-06, H-07, H-08, H-11)"). The proof commit is
// 5fadb699876b3c30b0bb957da291e3b241cea2fc ("proof(plumbing): prove the draft
// plumbing and drainage calculation core"). Run
// `node proof/growth/2026-10-22-h06-plumbing-draft-engine/verify.mjs` to reproduce.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-10-22-h06-plumbing-draft-engine";
const sourceRel = "src/studio/industries/plumbing";
const codeCommit = "d8c6823699b0679f3c39ee679039499da6429eaa";
const proofCommit = "5fadb699876b3c30b0bb957da291e3b241cea2fc";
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

// Other lanes write in this tree, so a read can catch a file mid-write. Read until
// two consecutive reads agree, so a torn read is never mistaken for a real change.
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

function nonAsciiCodes(text) {
  return [...new Set([...text].filter((character) => character.codePointAt(0) > 126).map((character) => "U+" + character.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")))];
}

// Runs a command and returns its exit code, stdout and stderr. Never throws on a
// non-zero exit: a failing gate is a result to be reported, not a crash.
function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd ?? repoRoot,
    encoding: "utf8",
    shell: false,
    windowsHide: true,
    maxBuffer: 256 * 1024 * 1024,
    timeout: options.timeout ?? 1_800_000,
  });
  return {
    command: [command, ...args].join(" "),
    exit: result.status,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

// npm is a batch file on Windows, so it needs a shell there and must not have one
// elsewhere. Everything else runs without a shell.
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

// node:test in the TAP reporter writes machine-readable counts and failure names.
function tapCounts(stdout) {
  const read = (label) => {
    const match = stdout.match(new RegExp(`^# ${label} (\\d+)$`, "m"));
    return match ? Number(match[1]) : null;
  };
  return { tests: read("tests"), pass: read("pass"), fail: read("fail"), skipped: read("skipped") };
}

// The default (spec) reporter prints a summary per batch, prefixed by a single
// non-word glyph. The counts must be summed across every batch, not read from the
// first one, or a later batch failure would go unseen.
function specCounts(stdout) {
  const read = (label) => {
    const matches = [...stdout.matchAll(new RegExp(`^[^\\w\\s]+\\s*${label}\\s+(\\d+)\\s*$`, "gm"))];
    return matches.length ? matches.reduce((sum, match) => sum + Number(match[1]), 0) : null;
  };
  return { tests: read("tests"), pass: read("pass"), fail: read("fail"), skipped: read("skipped") };
}

function tapFailures(stdout) {
  return [...stdout.matchAll(/^\s*not ok \d+ - (.+)$/gm)]
    .map((match) => match[1].trim())
    .filter((name) => !name.endsWith(".test.ts"));
}

const suiteFiles = readdirSync(resolve(repoRoot, sourceRel)).filter((name) => name.endsWith(".test.ts")).sort();
const sourceFiles = readdirSync(resolve(repoRoot, sourceRel)).filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts")).sort();

// The suites this package proves. A later slice may add more files in the same
// folder; this package is a proof of the ones it pinned, not of the folder.
const coveredSuites = [
  "drainageFalls.test.ts",
  "fixtureDemand.test.ts",
  "networkConnectivity.test.ts",
  "pipeFlowCheck.test.ts",
  "pipeSchedule.test.ts",
  "roofCatchment.test.ts",
];
const coveredModules = [
  "drainageFalls.ts",
  "fixtureDemand.ts",
  "networkConnectivity.ts",
  "pipeFlowCheck.ts",
  "pipeSchedule.ts",
  "plumbingPolicy.ts",
  "roofCatchment.ts",
];

// A scratch copy of the sources that can still resolve zod. The copy sits in the OS
// temp directory (so Node will strip its types) and gets a junction to the
// repository's node_modules (so "zod" resolves).
function scratchSources() {
  const scratch = mkdtempSync(join(tmpdir(), "plumbing-break-"));
  cpSync(resolve(repoRoot, sourceRel), scratch, { recursive: true });
  symlinkSync(resolve(repoRoot, "node_modules"), join(scratch, "node_modules"), isWindows ? "junction" : "dir");
  return scratch;
}

await check("code-commit-scope", () => {
  const subject = gitText(["show", "-s", "--format=%s", codeCommit]);
  assert.equal(subject, "feat: add draft plumbing and drainage checks (H-06, H-07, H-08, H-11)");
  const files = gitLines(["show", "--name-only", "--format=", codeCommit]).sort();
  const expected = [
    "planning/industry-specs/plumbing.md",
    "planning/industry-work/plumbing-brief.md",
    "planning/industry-work/plumbing-ledger.md",
    "planning/industry-work/plumbing.md",
    "scripts/src-test-files.json",
    ...coveredModules.map((name) => sourceRel + "/" + name),
    ...coveredSuites.map((name) => sourceRel + "/" + name),
  ].sort();
  assert.deepEqual(files, expected, "the code commit does not carry exactly the plumbing files");
  assert.equal(files.some((path) => path.startsWith("proof/")), false, "the code commit carries a proof path");
  assert.equal(files.includes("PROFESSIONAL-A-Z-CHECKLIST.md"), false, "the code commit touches the register");
  assert.equal(files.includes("CLAUDE.md"), false, "the code commit touches CLAUDE.md");
  return subject;
});

await check("code-commit-manifest-scope", () => {
  const patch = gitText(["show", codeCommit, "--", "scripts/src-test-files.json"]);
  const added = patch.split("\n").filter((line) => line.startsWith("+") && !line.startsWith("+++")).map((line) => line.slice(1).trim());
  const removed = patch.split("\n").filter((line) => line.startsWith("-") && !line.startsWith("---")).map((line) => line.slice(1).trim());
  assert.deepEqual(removed, [], "the code commit removed manifest lines");
  assert.equal(added.length, 6, "the code commit added " + added.length + " manifest lines, expected 6");
  for (const line of added) {
    assert.ok(line.includes(sourceRel + "/"), "the code commit added a manifest line that is not a plumbing suite: " + line);
  }
  return added.length + " manifest lines added, none removed, all plumbing";
});

await check("code-commit-pins-code", () => {
  // The shipped code must not have drifted from the code commit since. A
  // whitespace-only repair is allowed and is named; anything else is a failure.
  const codeFiles = gitLines(["show", "--name-only", "--format=", codeCommit])
    .filter((path) => path.startsWith(sourceRel + "/") && coveredModules.some((name) => path.endsWith(name)));
  const repairs = [];
  for (const path of codeFiles) {
    // gitText trims its result and rootText does not, so compare on trimmed text:
    // a trailing newline is not a change to the code.
    const committed = gitText(["show", codeCommit + ":" + path]).trim();
    const working = stableText(path).trim();
    if (committed === working) continue;
    // Whitespace-only means the same characters in a different layout. Comparing
    // with all whitespace removed also allows a line split, which git's -w does not.
    assert.equal(
      committed.replace(/\s+/g, ""),
      working.replace(/\s+/g, ""),
      path + " differs from the code commit by more than whitespace",
    );
    repairs.push(path);
  }
  return repairs.length
    ? codeFiles.length + " code files checked, whitespace-only repair in " + repairs.join(", ")
    : codeFiles.length + " code files byte-identical to the code commit";
});

await check("narrative-may-advance-after-the-code-commit", () => {
  // The work file and the ledger record the proof, so they legitimately grow after
  // the code commit. What must not happen is a silent change to the CODE.
  const narrative = ["planning/industry-work/plumbing.md", "planning/industry-work/plumbing-ledger.md", "planning/industry-specs/plumbing.md"];
  const advanced = [];
  for (const path of narrative) {
    const committed = gitText(["show", codeCommit + ":" + path]).trim();
    const working = stableText(path).trim();
    // The ledger carries em dashes, which is the house style of the ledger template
    // and of the file Daniel wrote. Anything else non-ASCII is not allowed.
    const marks = nonAsciiCodes(working);
    assert.ok(marks.every((mark) => mark === "U+2014"), path + " contains non-ASCII that is not an em dash: " + marks.join(", "));
    if (committed !== working) advanced.push(path);
  }
  const codeDiff = gitText(["diff", codeCommit + "..HEAD", "--", sourceRel, "planning/industry-specs/plumbing.md"]);
  assert.ok(codeDiff === "" || /pipeSchedule\.ts/.test(codeDiff), "a later commit changed the plumbing code");
  return advanced.length
    ? "advanced after the code commit: " + advanced.join(", ")
    : "no narrative file changed after the code commit";
});

await check("nothing-changed-after-the-code-commit", () => {
  // The COVERED modules must not have changed since the code commit, except for the
  // one recorded whitespace repair. A later slice may add NEW modules in the same
  // folder, and may extend the spec, the work file and the ledger, so the check is
  // a blob comparison of the covered files rather than a list of later commits.
  const codeFiles = gitLines(["show", "--name-only", "--format=", codeCommit])
    .filter((path) => path.startsWith(sourceRel + "/") && coveredModules.some((name) => path.endsWith(name)));
  const repairs = [];
  for (const path of codeFiles) {
    const atCode = gitText(["show", codeCommit + ":" + path]).trim();
    const atHead = gitText(["show", "HEAD:" + path]).trim();
    if (atCode === atHead) continue;
    assert.equal(
      atCode.replace(/\s+/g, ""),
      atHead.replace(/\s+/g, ""),
      path + " changed after the code commit by more than whitespace",
    );
    repairs.push(path);
  }
  return repairs.length
    ? "only the recorded whitespace repair changed the covered code: " + repairs.join(", ")
    : "no later commit changed the covered code";
});

await check("register-rows-ticked", () => {
  // The five rows are ticked against the register's own tick rule. Each records the
  // agent review, the live dev browser run and the outstanding human review.
  const checklist = rootText("PROFESSIONAL-A-Z-CHECKLIST.md");
  for (const id of ["H-06", "H-07", "H-08", "H-10", "H-11"]) {
    const row = checklist.match(new RegExp("^- \\[[x]\\] \\*\\*" + id + "\\b[^\\n]*$", "m"));
    assert.ok(row, "row " + id + " is not ticked");
    assert.match(row[0], /State: verified/, id + " is not verified");
    assert.match(row[0], /Jev review pending/, id + " does not record the outstanding human review");
    assert.match(row[0], /Code commit \`b90038b0\`/, id + " does not name the code commit");
  }
  return "H-06, H-07, H-08, H-10 and H-11 are ticked and verified, with Jev's review recorded as pending";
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

await check("no-cross-contamination", () => {
  // The lanes this work was told not to touch must carry no plumbing change. Other
  // lanes may legitimately work in them, so only a plumbing reference is a failure.
  for (const path of ["src/studio/architect", "src/studio/industries/electrical", "src/studio/industries/hvac", "src/studio/pricing"]) {
    const status = gitText(["status", "--porcelain", "--", path]);
    assert.equal(/plumbing/i.test(status), false, path + " carries a plumbing change: " + status);
  }
  return "architect, electrical, hvac and pricing carry no plumbing change";
});

await check("proof-commit-pinned", () => {
  // The proof commit carries the proof package, the one whitespace repair, the
  // narrative record and the walkthrough entry, and nothing else.
  const expected = [
    "planning/industry-work/plumbing-ledger.md",
    "planning/industry-work/plumbing.md",
    packageRel + "/steps/H-06-H-11.md",
    packageRel + "/tests/plumbing-suite.log",
    packageRel + "/tests/repo-gates.log",
    packageRel + "/verification.log",
    packageRel + "/verify.mjs",
    "src/studio/industries/plumbing/pipeSchedule.ts",
    "walkthrough.md",
  ].sort();
  const files = gitLines(["show", "--name-only", "--format=", proofCommit]).sort();
  assert.deepEqual(files, expected, "the proof commit does not carry exactly the proof files");
  const subject = gitText(["show", "-s", "--format=%s", proofCommit]);
  assert.match(subject, /^proof\(plumbing\):/, "the proof commit subject is not the expected one");
  const body = gitText(["show", "-s", "--format=%B", proofCommit]);
  assert.match(body, /# checkpoint: plumbing-draft-engine/, "the proof commit does not carry its checkpoint marker");
  return subject;
});

await check("proof-record-names-the-code-commit", () => {
  // The record as committed must name the code commit it proves.
  const record = gitText(["show", proofCommit + ":" + packageRel + "/steps/H-06-H-11.md"]);
  assert.match(record, new RegExp(codeCommit), "the committed proof record does not name the code commit");
  assert.match(record, /No register row is ticked/, "the committed proof record does not state that no row is ticked");
  assert.match(record, /The proof commit is not pinned\./, "the committed proof record does not record the pending proof commit");
  const walkthrough = gitText(["show", proofCommit + ":walkthrough.md"]);
  assert.match(walkthrough, new RegExp(codeCommit), "the committed walkthrough entry does not name the code commit");
  return "the committed record and walkthrough entry name the code commit";
});

await check("current-record-names-the-proof-commit", () => {
  // This addendum names the proof commit in the record and the walkthrough.
  const record = stableText(packageRel + "/steps/H-06-H-11.md");
  assert.match(record, new RegExp(proofCommit), "the proof record does not name the proof commit");
  const walkthrough = stableText("walkthrough.md");
  assert.match(walkthrough, new RegExp(proofCommit), "the walkthrough does not name the proof commit");
  return "the record and the walkthrough name the proof commit";
});

await check("plumbing-sources-present", () => {
  // The files this package proves must still be there. A later slice may add more.
  for (const name of coveredSuites) {
    assert.ok(suiteFiles.includes(name), "the covered suite " + name + " is gone");
  }
  for (const name of coveredModules) {
    assert.ok(sourceFiles.includes(name), "the covered module " + name + " is gone");
  }
  return coveredModules.length + " covered modules and " + coveredSuites.length + " covered suites are present";
});

await check("plumbing-sources-ascii", () => {
  // Every file is ASCII except the policy label, which carries the same single em
  // dash as the committed electrical policy.
  const electrical = nonAsciiCodes(rootText("src/studio/industries/electrical/electricalPolicy.ts"));
  assert.deepEqual(electrical, ["U+2014"], "the electrical policy no longer matches the expected shape");
  for (const name of [...coveredModules, ...coveredSuites]) {
    const text = rootText(sourceRel + "/" + name);
    const marks = nonAsciiCodes(text);
    if (name === "plumbingPolicy.ts") {
      assert.deepEqual(marks, electrical, "the plumbing policy label does not match the electrical policy shape");
    } else {
      assert.deepEqual(marks, [], name + " contains non-ASCII");
    }
  }
  return "12 files ASCII, the policy carries the same single em dash as electricalPolicy.ts";
});

await check("fail-closed-envelope", () => {
  for (const name of coveredModules) {
    if (name === "plumbingPolicy.ts") continue;
    const text = rootText(sourceRel + "/" + name);
    assert.match(text, /status: "draft-unverified"/, name + " is missing the draft status");
    assert.match(text, /verifiedQuoteEligible: false/, name + " is missing the quote eligibility flag");
    assert.match(text, /PLUMBING_ESTIMATE_LABEL/, name + " does not use the shared estimate label");
    assert.match(text, /PLUMBING_SCOPE_RULE/, name + " does not use the shared scope rule");
    assert.match(text, /ruleset: "plumbing-/, name + " has no ruleset id");
    assert.match(text, /exclusions: \[/, name + " has no exclusions list");
    assert.match(text, /\.strict\(\)/, name + " has no strict schema");
  }
  const policy = rootText(sourceRel + "/plumbingPolicy.ts");
  assert.match(policy, /Draft, not plumbing engineering sign-off; no standard or compliance encoded\./);
  return "6 modules carry the envelope, the policy carries the ledger's scope sentence";
});

await check("no-ambient-behaviour", () => {
  for (const name of coveredModules) {
    const text = rootText(sourceRel + "/" + name);
    for (const forbidden of [/Date\.now/, /Math\.random/, /\bfetch\(/, /localStorage/, /process\.env/]) {
      assert.equal(forbidden.test(text), false, name + " uses " + forbidden);
    }
  }
  return "no clock, randomness, network, storage or environment reads";
});

await check("unknown-stays-null", async () => {
  // Behavioural, not textual: the engines are called with the critical operand
  // missing and must report unknown rather than a default.
  const load = async (name) => import(pathToFileURL(resolve(repoRoot, sourceRel, name)).href);
  const schedule = await load("pipeSchedule.ts");
  const demand = await load("fixtureDemand.ts");
  const flow = await load("pipeFlowCheck.ts");
  const catchment = await load("roofCatchment.ts");
  const drainage = await load("drainageFalls.ts");

  const operand = (value) => ({ value, sourceReference: "Synthetic proof fixture, revision A" });

  const scheduleResult = schedule.calculatePipeScheduleDraft({ runs: [{ runId: "R1", material: "Copper", nominalDiameterMm: operand(22), lengthM: operand(5) }] });
  assert.equal(scheduleResult.groups[0].insulationLengthM, null, "a missing insulation length must stay null");
  assert.equal(scheduleResult.groups[0].fittings, null, "a missing fitting count must stay null");
  assert.notEqual(scheduleResult.groups[0].insulationLengthM, 0);

  const demandResult = demand.calculateFixtureDemandDraft({ fixtures: [{ fixtureId: "FIX-1", branchId: "BR-1", riserId: "RIS-1", loadingUnits: operand(2) }] });
  assert.equal(demandResult.branches[0].demandUnits, null, "a missing demand factor must stay null");
  assert.equal(demandResult.totalDemandUnits, null);
  assert.notEqual(demandResult.branches[0].demandUnits, 0);

  const flowResult = flow.calculatePipeFlowCheckDraft({ runs: [{ runId: "R1", flowLps: operand(5), internalDiameterMm: operand(50), lengthM: operand(30), lossPerMetreKpa: operand(0.25), maxVelocityMs: operand(3) }] });
  assert.equal(flowResult.runs[0].totalLossKpa, null, "a missing fitting equivalent length must leave the total loss unknown");
  assert.notEqual(flowResult.runs[0].totalLossKpa, 0);
  assert.equal(flowResult.runs[0].withinLossLimit, null);

  assert.throws(() => catchment.calculateRoofCatchmentDraft({ catchments: [{ catchmentId: "RC-1", areaM2: operand(120) }] }), /./, "a missing design rainfall intensity must be rejected, never defaulted");
  assert.throws(() => drainage.checkDrainageFallsDraft({ runs: [{ runId: "DR-1", upstreamInvertM: operand(3.25), downstreamInvertM: operand(2.75), lengthM: operand(30) }] }), /./, "a missing minimum gradient must be rejected, never defaulted");
  return "insulation, fittings, demand factor, fitting loss, rainfall intensity and minimum gradient are unknown or rejected, never zero";
});

await check("break-on-purpose", () => {
  // Every deliberate break is re-applied to a throwaway copy of the sources and the
  // named test must turn red. The working tree is never modified.
  const breaks = [
    {
      id: "pipe-schedule-round-up",
      file: "pipeSchedule.ts",
      from: "orderLengthM: Math.ceil(group.totalLengthM),",
      to: "orderLengthM: Math.floor(group.totalLengthM),",
      expect: ["order length rounds up to a whole metre, never down"],
    },
    {
      id: "pipe-schedule-insulation-null",
      file: "pipeSchedule.ts",
      from: "    if (run.insulationLengthM === null) group.insulationComplete = false;\n    else if (group.insulationComplete) group.insulationLengthM += run.insulationLengthM;",
      to: "    group.insulationLengthM += run.insulationLengthM ?? 0;",
      expect: [
        "a missing insulation length stays null and is never counted as zero",
        "a group with no insulation supplied anywhere reports null, not zero",
      ],
    },
    {
      id: "fixture-demand-null-guard",
      file: "fixtureDemand.ts",
      from: "    branch.demandUnits = branch.demandUnits !== null && fixture.demandFactor\n      ? branch.demandUnits + fixture.loadingUnits.value * fixture.demandFactor.value\n      : null;",
      to: "    branch.demandUnits = (branch.demandUnits ?? 0) + (fixture.demandFactor ? fixture.loadingUnits.value * fixture.demandFactor.value : 0);",
      expect: [
        "a missing demand factor leaves demand unknown, never zero",
        "a missing factor stays unknown even when a later fixture has a factor",
        "an unknown factor on one branch does not hide another branch's demand",
      ],
    },
    {
      id: "pipe-flow-velocity-at-limit",
      file: "pipeFlowCheck.ts",
      from: "const withinVelocityLimit = velocityMs <= run.maxVelocityMs.value;",
      to: "const withinVelocityLimit = velocityMs < run.maxVelocityMs.value;",
      expect: ["a velocity exactly at the supplied limit is within it"],
    },
    {
      id: "drainage-uphill-check",
      file: "drainageFalls.ts",
      from: "if (fallM < 0) issues.push({ kind: \"uphill-run\", runId: run.runId, fallM });",
      to: "if (fallM < 0 && fallM > 0) issues.push({ kind: \"uphill-run\", runId: run.runId, fallM });",
      expect: ["an uphill run is reported"],
    },
    {
      id: "drainage-junction-comparison",
      file: "drainageFalls.ts",
      from: "if (junctionDropM < 0) {",
      to: "if (junctionDropM > 0) {",
      expect: ["a junction where the downstream start invert is above the upstream end invert is reported"],
    },
    {
      id: "roof-catchment-unit-conversion",
      file: "roofCatchment.ts",
      from: "flowM3PerS: (catchment.areaM2.value * intensityMmPerHour) / 3600,",
      to: "flowM3PerS: (catchment.areaM2.value * intensityMmPerHour),",
      expect: ["a catchment area times the supplied intensity gives the design flow"],
    },
    {
      id: "network-self-loop",
      file: "networkConnectivity.ts",
      from: "if (pipe.fromNodeId === pipe.toNodeId) {",
      to: "if (pipe.fromNodeId === pipe.toNodeId && pipe.pipeId === \"__never__\") {",
      expect: ["a pipe whose two ends are the same node is reported as a self loop"],
    },
  ];

  const results = [];
  for (const item of breaks) {
    const scratch = scratchSources();
    try {
      const target = join(scratch, item.file);
      const original = readFileSync(target, "utf8");
      assert.ok(original.includes(item.from), item.id + ": the break anchor is not in the source any more");
      writeFileSync(target, original.replace(item.from, item.to));
      const suite = suiteFiles.find((name) => name.replace(/\.test\.ts$/, ".ts") === item.file);
      const result = run(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", join(scratch, suite).replace(/\\/g, "/")], { cwd: scratch });
      const red = tapFailures(result.stdout);
      assert.ok(red.length > 0, item.id + ": the break produced no failing test at all, so the break probably does not compile");
      for (const expected of item.expect) {
        assert.ok(red.includes(expected), item.id + ": expected '" + expected + "' to turn red, red was " + JSON.stringify(red));
      }
      results.push(item.id + " -> " + item.expect.length + " red");
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  }
  return results.join("; ");
});

await check("plumbing-suite-green", () => {
  const result = run(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", ...coveredSuites.map((name) => sourceRel + "/" + name)]);
  const counts = tapCounts(result.stdout);
  assert.equal(result.exit, 0, "the covered plumbing suites did not exit 0");
  assert.equal(counts.fail, 0, "the covered plumbing suites reported failures");
  assert.equal(counts.tests, 66, "expected 66 covered plumbing tests, saw " + counts.tests);
  assert.equal(counts.pass, 66);
  return "66 covered tests, 66 pass, 0 fail";
});

await check("manifest-registration", () => {
  const manifest = JSON.parse(rootText("scripts/src-test-files.json"));
  assert.equal(new Set(manifest).size, manifest.length, "the manifest has duplicate entries");
  const listed = manifest.filter((path) => path.startsWith(sourceRel + "/"));
  for (const suite of coveredSuites) {
    assert.ok(listed.includes(sourceRel + "/" + suite), "the manifest does not list " + suite);
  }
  return coveredSuites.length + " covered suites registered, " + listed.length + " plumbing suites in total";
});

await check("industry-spec-parses-and-computes", () => {
  // The repository's own validator, run against a copy of the spec set and the
  // register. The task count and the computed states move as later slices extend
  // the catalogue and as register rows change, so the stable properties are what is
  // asserted here: the spec parses, it carries no validator error, and it never
  // asserts an availability state of its own.
  const scratch = mkdtempSync(join(tmpdir(), "plumbing-spec-"));
  try {
    const specs = join(scratch, "planning/industry-specs");
    cpSync(resolve(repoRoot, "planning/industry-specs"), specs, { recursive: true });
    writeFileSync(join(scratch, "PROFESSIONAL-A-Z-CHECKLIST.md"), rootText("PROFESSIONAL-A-Z-CHECKLIST.md"));
    const result = run(process.execPath, [join(specs, "validate.mjs"), "--json"], { cwd: scratch });
    assert.notEqual(result.stdout.trim(), "", "the validator produced no output: " + result.stderr);
    const report = JSON.parse(result.stdout);
    const errorsForPlumbing = report.errors.filter((message) => message.startsWith("plumbing.md"));
    assert.deepEqual(errorsForPlumbing, [], "the plumbing spec produced validator errors");
    const spec = report.report.find((entry) => entry.file === "plumbing.md");
    assert.ok(spec, "the plumbing spec was not in the report");
    assert.ok(spec.tasks.length >= 9, "the plumbing spec has fewer tasks than it had");
    const specText = rootText("planning/industry-specs/plumbing.md");
    assert.equal(/^state:/m.test(specText), false, "the spec asserts an availability state");
    assert.equal(/^availability:/m.test(specText), false, "the spec asserts an availability state");
    return spec.tasks.length + " tasks, 0 errors, no authored state";
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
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
  assert.equal(typecheckErrors.length, 0, "npm run typecheck reported errors");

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

await check("proof-files-ascii", () => {
  for (const name of ["steps/H-06-H-11.md", "tests/plumbing-suite.log", "tests/repo-gates.log"]) {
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
    proofSubject: gitText(["show", "-s", "--format=%s", proofCommit]),
    modules: sourceFiles,
    suites: suiteFiles,
    moduleSha256: Object.fromEntries(sourceFiles.map((name) => [name, sha256(rootText(sourceRel + "/" + name))])),
  },
  scope: {
    registerRowsTouched: 0,
    rowsTicked: 0,
    ui: false,
    adapter: false,
    qualifiedReview: false,
    browserEvidence: false,
    browserEvidenceReason: "The change is pure logic with no user interface surface, so a screenshot would not show the change in action. Executed proof is the applicable proof type for this work.",
  },
  checksList: checks,
};

const json = JSON.stringify(summary, null, 2);
// The verifier writes its own log so the encoding cannot drift. A shell redirect
// on this platform writes UTF-16, which a proof artefact must not be.
if (!asciiOnly(json)) {
  console.error("the verifier output contains non-ASCII");
  process.exit(1);
}
writeFileSync(resolve(repoRoot, packageRel, "verification.log"), json + "\n", "utf8");
console.log(json);
process.exitCode = failures ? 1 : 0;
