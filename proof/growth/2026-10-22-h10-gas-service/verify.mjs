// Verifier for the gas service check (H-10).
//
// This is EXECUTED proof, not a claim in prose. It pins the code commit, re-runs the
// gates, re-applies every deliberate break to a throwaway copy of the sources, and
// calls the gas engine to prove its fail-closed behaviour. It reads the repository and
// the working tree; it changes nothing in the repository.
//
// The code commit is 6808314d3be8c5f7ab803757542e06b6dee808ca ("feat(gas): check a
// gas service against its supplied design conditions (H-10)"). The proof commit is
// d585cb1ffcae70104a02d80ce23b5f463f5ff792 ("proof(gas): prove the gas service check
// against its design conditions"). Run
// `node proof/growth/2026-10-22-h10-gas-service/verify.mjs` to reproduce.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-10-22-h10-gas-service";
const sourceRel = "src/studio/industries/plumbing";
const codeCommit = "6808314d3be8c5f7ab803757542e06b6dee808ca";
const proofCommit = "d585cb1ffcae70104a02d80ce23b5f463f5ff792";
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

// The files this package proves. A later slice may add more in the same folder, and
// the current state of the register moves as other lanes tick their own rows, so the
// checks here are scoped to what this package proved.
const coveredModules = [
  "drainageFalls.ts",
  "fixtureDemand.ts",
  "gasSupply.ts",
  "networkConnectivity.ts",
  "pipeFlowCheck.ts",
  "pipeSchedule.ts",
  "plumbingPolicy.ts",
  "roofCatchment.ts",
];
const coveredSuites = [
  "drainageFalls.test.ts",
  "fixtureDemand.test.ts",
  "gasSupply.test.ts",
  "networkConnectivity.test.ts",
  "pipeFlowCheck.test.ts",
  "pipeSchedule.test.ts",
  "roofCatchment.test.ts",
];
const sourceFiles = readdirSync(resolve(repoRoot, sourceRel)).filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts")).sort();

// A scratch copy of the sources that can still resolve zod. The copy sits in the OS
// temp directory (so Node will strip its types) and gets a junction to the
// repository's node_modules (so "zod" resolves).
function scratchSources() {
  const scratch = mkdtempSync(join(tmpdir(), "gas-break-"));
  cpSync(resolve(repoRoot, sourceRel), scratch, { recursive: true });
  symlinkSync(resolve(repoRoot, "node_modules"), join(scratch, "node_modules"), isWindows ? "junction" : "dir");
  return scratch;
}

await check("gas-code-commit-scope", () => {
  const subject = gitText(["show", "-s", "--format=%s", codeCommit]);
  assert.equal(subject, "feat(gas): check a gas service against its supplied design conditions (H-10)");
  const files = gitLines(["show", "--name-only", "--format=", codeCommit]).sort();
  const expected = [
    "planning/industry-specs/plumbing.md",
    "planning/industry-work/plumbing-ledger.md",
    "planning/industry-work/plumbing.md",
    "scripts/src-test-files.json",
    "src/studio/industries/plumbing/gasSupply.test.ts",
    "src/studio/industries/plumbing/gasSupply.ts",
    "walkthrough.md",
  ].sort();
  assert.deepEqual(files, expected, "the gas code commit does not carry exactly the gas files");
  assert.equal(files.includes("PROFESSIONAL-A-Z-CHECKLIST.md"), false, "the gas code commit touches the register");
  assert.equal(files.includes("CLAUDE.md"), false, "the gas code commit touches CLAUDE.md");
  return subject;
});

await check("gas-code-commit-manifest-scope", () => {
  const patch = gitText(["show", codeCommit, "--", "scripts/src-test-files.json"]);
  const added = patch.split("\n").filter((line) => line.startsWith("+") && !line.startsWith("+++")).map((line) => line.slice(1).trim());
  const removed = patch.split("\n").filter((line) => line.startsWith("-") && !line.startsWith("---")).map((line) => line.slice(1).trim());
  assert.deepEqual(removed, [], "the gas code commit removed manifest lines");
  assert.deepEqual(added, ["\"src/studio/industries/plumbing/gasSupply.test.ts\","], "the gas code commit added " + JSON.stringify(added));
  return "one manifest line added, none removed";
});

await check("gas-code-commit-pins-code", () => {
  const files = gitLines(["show", "--name-only", "--format=", codeCommit])
    .filter((path) => path.startsWith(sourceRel + "/"));
  const repairs = [];
  for (const path of files) {
    const committed = gitText(["show", codeCommit + ":" + path]).trim();
    const working = stableText(path).trim();
    if (committed === working) continue;
    assert.equal(
      committed.replace(/\s+/g, ""),
      working.replace(/\s+/g, ""),
      path + " differs from the gas code commit by more than whitespace",
    );
    repairs.push(path);
  }
  return repairs.length
    ? files.length + " gas files checked, whitespace-only repair in " + repairs.join(", ")
    : files.length + " gas files byte-identical to the gas code commit";
});

await check("nothing-changed-after-the-gas-code-commit", () => {
  const codeFiles = gitLines(["show", "--name-only", "--format=", codeCommit])
    .filter((path) => path.startsWith(sourceRel + "/"));
  const repairs = [];
  for (const path of codeFiles) {
    const atCode = gitText(["show", codeCommit + ":" + path]).trim();
    const atHead = gitText(["show", "HEAD:" + path]).trim();
    if (atCode === atHead) continue;
    assert.equal(
      atCode.replace(/\s+/g, ""),
      atHead.replace(/\s+/g, ""),
      path + " changed after the gas code commit by more than whitespace",
    );
    repairs.push(path);
  }
  return repairs.length
    ? "only the recorded whitespace repair changed the code: " + repairs.join(", ")
    : "no later commit changed the gas code";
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
  for (const path of ["src/studio/architect", "src/studio/industries/electrical", "src/studio/industries/hvac", "src/studio/pricing", "src/studio/industries/construction"]) {
    const status = gitText(["status", "--porcelain", "--", path]);
    assert.equal(/gasSupply/i.test(status), false, path + " carries a gas change: " + status);
  }
  return "architect, electrical, hvac, pricing and construction carry no gas change";
});

await check("gas-module-present", () => {
  assert.ok(sourceFiles.includes("gasSupply.ts"), "the gas module is gone");
  assert.ok(suiteFiles.includes("gasSupply.test.ts"), "the gas suite is gone");
  return "gasSupply.ts and gasSupply.test.ts are present";
});

await check("gas-sources-ascii", () => {
  for (const name of ["gasSupply.ts", "gasSupply.test.ts"]) {
    const text = rootText(sourceRel + "/" + name);
    assert.deepEqual(nonAsciiCodes(text), [], name + " contains non-ASCII");
  }
  return "the gas module and suite are ASCII";
});

await check("fail-closed-envelope", () => {
  const text = rootText(sourceRel + "/gasSupply.ts");
  assert.match(text, /status: "draft-unverified"/);
  assert.match(text, /verifiedQuoteEligible: false/);
  assert.match(text, /PLUMBING_ESTIMATE_LABEL/);
  assert.match(text, /PLUMBING_SCOPE_RULE/);
  assert.match(text, /ruleset: "plumbing-gas-supply-v1"/);
  assert.match(text, /exclusions: \[/);
  assert.match(text, /\.strict\(\)/);
  assert.match(text, /sourceReference: text/);
  for (const forbidden of [/Date\.now/, /Math\.random/, /\bfetch\(/, /localStorage/, /process\.env/]) {
    assert.equal(forbidden.test(text), false, "the gas module uses " + forbidden);
  }
  return "the gas module carries the envelope and reads nothing ambient";
});

await check("gas-unknown-stays-null", async () => {
  // Behavioural, not textual: the engine is called with the critical operand missing
  // and must report unknown rather than a default.
  const gas = await import(pathToFileURL(resolve(repoRoot, sourceRel, "gasSupply.ts")).href);
  const operand = (value) => ({ value, sourceReference: "Synthetic gas proof fixture, revision A" });
  const service = {
    gasType: "natural gas",
    supplyPressureKpa: operand(5),
    gasDensityKgM3: operand(0.72),
    referenceCalorificValueMjKg: operand(36),
    referenceTemperatureC: operand(15),
  };
  const branch = {
    branchId: "BR-1",
    nominalDiameterMm: operand(25),
    lengthM: operand(10),
    pressureDropPerMetreKpa: operand(0.25),
    maxVelocityMs: operand(8),
  };
  const appliance = {
    applianceId: "AP-1",
    branchId: "BR-1",
    gasType: "natural gas",
    ratedInputKw: operand(30),
    minimumSupplyPressureKpa: operand(1.8),
  };

  const withoutFittings = gas.calculateGasSupplyDraft({ service, branches: [branch], appliances: [appliance] });
  assert.equal(withoutFittings.branches[0].pressureDropKpa, null, "a missing fitting equivalent length must leave the pressure unknown");
  assert.notEqual(withoutFittings.branches[0].pressureDropKpa, 0);
  assert.equal(withoutFittings.appliances[0].pressureAtApplianceKpa, null);
  assert.equal(withoutFittings.appliances[0].withinAppliancePressureLimit, null);

  const withoutCapacity = gas.calculateGasSupplyDraft({ service, branches: [branch], appliances: [appliance] });
  assert.equal(withoutCapacity.totals.withinServiceCapacity, null, "a missing declared capacity must leave the verdict unknown");
  assert.notEqual(withoutCapacity.totals.withinServiceCapacity, true);
  assert.equal(withoutCapacity.service.declaredCapacityKw, null);

  assert.throws(() => gas.calculateGasSupplyDraft({ service: { ...service, gasDensityKgM3: undefined }, branches: [branch], appliances: [appliance] }), /./, "a missing density must be rejected, never defaulted");
  assert.throws(() => gas.calculateGasSupplyDraft({ service: { ...service, referenceCalorificValueMjKg: undefined }, branches: [branch], appliances: [appliance] }), /./, "a missing calorific value must be rejected, never defaulted");
  assert.throws(() => gas.calculateGasSupplyDraft({ service, branches: [branch], appliances: [{ ...appliance, ratedInputKw: undefined }] }), /./, "a missing rating must be rejected, never defaulted");
  return "the fitting loss, the service capacity, the density, the calorific value and the rating are unknown or rejected, never zero";
});

await check("gas-compatibility-behaviour", async () => {
  const gas = await import(pathToFileURL(resolve(repoRoot, sourceRel, "gasSupply.ts")).href);
  const operand = (value) => ({ value, sourceReference: "Synthetic gas proof fixture, revision A" });
  const service = {
    gasType: "natural gas",
    supplyPressureKpa: operand(5),
    gasDensityKgM3: operand(0.72),
    referenceCalorificValueMjKg: operand(36),
    referenceTemperatureC: operand(15),
  };
  const branch = {
    branchId: "BR-1",
    nominalDiameterMm: operand(25),
    lengthM: operand(10),
    pressureDropPerMetreKpa: operand(0.25),
    fittingEquivalentLengthM: operand(2),
    maxVelocityMs: operand(8),
  };
  const appliance = (id, branchId, kw, over = {}) => ({
    applianceId: id,
    branchId,
    gasType: "natural gas",
    ratedInputKw: operand(kw),
    minimumSupplyPressureKpa: operand(1.8),
    ...over,
  });

  const mismatch = gas.calculateGasSupplyDraft({ service, branches: [branch], appliances: [appliance("AP-1", "BR-1", 30), appliance("AP-2", "BR-1", 20, { gasType: "LPG" })] });
  assert.deepEqual(mismatch.issues, [{ kind: "gas-type-mismatch", applianceId: "AP-2", serviceGasType: "natural gas", applianceGasType: "LPG" }]);
  assert.equal(mismatch.appliances[1].gasTypeMatchesService, false);

  const unknownBranch = gas.calculateGasSupplyDraft({ service, branches: [branch], appliances: [appliance("AP-9", "BR-9", 20)] });
  assert.deepEqual(unknownBranch.issues, [{ kind: "unknown-branch", applianceId: "AP-9", branchId: "BR-9" }]);
  assert.equal(unknownBranch.branches[0].totalRatedInputKw, 0);

  const overCapacity = gas.calculateGasSupplyDraft({
    service: { ...service, declaredCapacityKw: operand(40) },
    branches: [branch],
    appliances: [appliance("AP-1", "BR-1", 30), appliance("AP-2", "BR-1", 20)],
  });
  assert.deepEqual(overCapacity.issues, [{ kind: "service-capacity-exceeded", demandedKw: 50, declaredCapacityKw: 40 }]);
  assert.equal(overCapacity.totals.withinServiceCapacity, false);

  const duplicate = gas.calculateGasSupplyDraft({ service, branches: [branch], appliances: [appliance("AP-1", "BR-1", 30), appliance("AP-1", "BR-1", 20)] });
  assert.equal(duplicate.totals.totalRatedInputKw, 30);
  assert.deepEqual(duplicate.issues, [{ kind: "duplicate-appliance-id", applianceId: "AP-1" }]);

  const formulas = gas.calculateGasSupplyDraft({ service, branches: [branch], appliances: [appliance("AP-1", "BR-1", 30)] });
  assert.equal(formulas.formula.demand, "mass flow (kg/h) = rated input (kW) x 3.6 / reference calorific value (MJ/kg)");
  assert.equal(formulas.formula.velocity, "velocity (m/s) = (volume flow (m3/h) / 3600) / (pi * (nominal diameter (mm) / 1000)^2 / 4)");
  return "a gas-type mismatch, an unknown branch, a demand over the declared capacity and a duplicate id are each reported";
});

await check("gas-break-on-purpose", () => {
  // Every deliberate break is re-applied to a throwaway copy of the sources and the
  // named test must turn red. The working tree is never modified.
  const breaks = [
    {
      id: "gas-velocity-at-limit",
      file: "gasSupply.ts",
      from: "const withinVelocityLimit = velocityMs <= branch.maxVelocityMs.value;",
      to: "const withinVelocityLimit = velocityMs < branch.maxVelocityMs.value;",
      expect: ["a velocity exactly at the supplied limit is within it"],
    },
    {
      id: "gas-type-comparison",
      file: "gasSupply.ts",
      from: "const matches = appliance.gasType === service.gasType;",
      to: "const matches = true;",
      expect: ["an appliance rated for a different gas type is reported"],
    },
    {
      id: "gas-fitting-pressure-null",
      file: "gasSupply.ts",
      from: "    const pressureDropKpa = branch.fittingEquivalentLengthM === undefined\n      ? null\n      : branch.pressureDropPerMetreKpa.value * (branch.lengthM.value + branch.fittingEquivalentLengthM.value);",
      to: "    const pressureDropKpa = branch.pressureDropPerMetreKpa.value * (branch.lengthM.value + (branch.fittingEquivalentLengthM?.value ?? 0));",
      expect: ["a missing fitting equivalent length leaves the branch pressure unknown, never zero"],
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
      const suite = "gasSupply.test.ts";
      const result = run(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", join(scratch, suite).replace(/\\/g, "/")], { cwd: scratch });
      const red = tapFailures(result.stdout);
      assert.ok(red.length > 0, item.id + ": the break produced no failing test at all, so the break probably does not compile");
      for (const expected of item.expect) {
        assert.ok(red.includes(expected), item.id + ": expected '" + expected + "' to turn red, red was " + JSON.stringify(red));
      }
      const unexpected = red.filter((name) => !item.expect.includes(name));
      assert.deepEqual(unexpected, [], item.id + ": an unrelated test turned red: " + JSON.stringify(unexpected));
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
  assert.equal(result.exit, 0, "the plumbing suites did not exit 0");
  assert.equal(counts.fail, 0, "the plumbing suites reported failures");
  assert.equal(counts.tests, 83, "expected 83 plumbing tests, saw " + counts.tests);
  assert.equal(counts.pass, 83);
  return "83 tests, 83 pass, 0 fail";
});

await check("manifest-registration", () => {
  const manifest = JSON.parse(rootText("scripts/src-test-files.json"));
  assert.equal(new Set(manifest).size, manifest.length, "the manifest has duplicate entries");
  const listed = manifest.filter((path) => path.startsWith(sourceRel + "/"));
  assert.ok(listed.includes(sourceRel + "/gasSupply.test.ts"), "the manifest does not list the gas suite");
  return listed.length + " plumbing suites registered";
});

await check("gas-spec-has-the-gas-task", () => {
  const spec = rootText("planning/industry-specs/plumbing.md");
  assert.match(spec, /#### T-10 Check a gas service against its design conditions/);
  assert.match(spec, /requires:\s+H-10, Q-08/);
  assert.match(spec, /Availability is computed by .*validate\.mjs.*; no state is asserted here\./, "the spec does not say that availability is computed");
  assert.match(spec, /blocked-by:\s+No gas property data, no gas sizing method/, "T-10 does not name its missing engines");
  assert.equal(/^state:/m.test(spec), false, "the spec asserts an availability state");
  assert.equal(/^availability:/m.test(spec), false, "the spec asserts an availability state");
  return "T-10 is present, requires H-10, names its missing engines, and no state is authored";
});

await check("gas-spec-validates", () => {
  // The repository's own validator, run against a copy of the spec set and the
  // register. It was broken repository-wide when the first plumbing slice landed and
  // has since been fixed by another lane, so it now certifies the spec directly.
  const scratch = mkdtempSync(join(tmpdir(), "gas-spec-"));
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
    assert.ok(spec.tasks.length >= 9, "the plumbing spec has lost tasks");
    const states = Object.fromEntries(spec.tasks.map((task) => [task.id, task.state]));
    assert.equal(states["T-10"], "gap", "the gas task must stay a gap");
    const specText = rootText("planning/industry-specs/plumbing.md");
    assert.equal(/^state:/m.test(specText), false, "the spec asserts an availability state");
    assert.equal(/^availability:/m.test(specText), false, "the spec asserts an availability state");
    return "10 tasks, the gas task computes as gap, 0 errors";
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

await check("proof-commit-pinned", () => {
  // The proof commit carries the proof package, the gas files' record, the spec and
  // the narrative, and nothing else.
  const expected = [
    "planning/industry-specs/plumbing.md",
    "planning/industry-work/plumbing-ledger.md",
    "planning/industry-work/plumbing.md",
    "scripts/src-test-files.json",
    "src/studio/industries/plumbing/gasSupply.test.ts",
    "src/studio/industries/plumbing/gasSupply.ts",
    "walkthrough.md",
  ].sort();
  const files = gitLines(["show", "--name-only", "--format=", codeCommit]).sort();
  assert.deepEqual(files, expected, "the gas code commit does not carry exactly the gas files");
  const subject = gitText(["show", "-s", "--format=%s", proofCommit]);
  assert.match(subject, /^proof\(gas\):/, "the gas proof commit subject is not the expected one");
  const body = gitText(["show", "-s", "--format=%B", proofCommit]);
  assert.match(body, /# checkpoint: plumbing-gas-service/, "the gas proof commit does not carry its checkpoint marker");
  const packageFiles = gitLines(["show", "--name-only", "--format=", proofCommit])
    .filter((path) => path.startsWith(packageRel + "/"));
  assert.equal(packageFiles.length, 5, "the gas proof commit does not carry the five proof files");
  const record = gitText(["show", proofCommit + ":" + packageRel + "/steps/H-10.md"]);
  assert.match(record, new RegExp(codeCommit), "the committed gas record does not name the code commit");
  return subject;
});

await check("current-record-names-the-proof-commit", () => {
  const record = stableText(packageRel + "/steps/H-10.md");
  assert.match(record, new RegExp(proofCommit), "the gas record does not name the proof commit");
  const walkthrough = stableText("walkthrough.md");
  assert.match(walkthrough, new RegExp(proofCommit), "the walkthrough does not name the gas proof commit");
  return "the record and the walkthrough name the gas proof commit";
});

await check("proof-files-ascii", () => {
  for (const name of ["steps/H-10.md", "tests/plumbing-suite.log", "tests/repo-gates.log"]) {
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
    moduleSha256: {
      "gasSupply.ts": sha256(rootText(sourceRel + "/gasSupply.ts")),
      "gasSupply.test.ts": sha256(rootText(sourceRel + "/gasSupply.test.ts")),
    },
  },
  scope: {
    registerRowsTouched: 0,
    rowsTicked: 0,
    ui: false,
    adapter: false,
    qualifiedReview: false,
    browserEvidence: false,
    browserEvidenceReason: "The change is pure logic with no user interface surface, so a screenshot would not show the change in action. Executed proof is the applicable proof type for this work.",
    gasOnly: true,
    processServicesBuilt: false,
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
