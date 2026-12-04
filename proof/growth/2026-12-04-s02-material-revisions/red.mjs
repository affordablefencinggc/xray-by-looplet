import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

const engine = new URL("../../../src/studio/industries/structural/sectionRevisionLibrary.ts", import.meta.url);
const suite = new URL("../../../src/studio/industries/structural/sectionRevisionLibrary.test.ts", import.meta.url);
const changes = {
  conversion: ['if (record.unit === "lb/ft")', "if (false)", "imperial source spelling"],
  unit: ["return { record, scheduleKgPerM, rounded, sourceReference }", 'return { record: { ...record, unit: "kg/m" }, scheduleKgPerM, rounded, sourceReference }', "imperial source spelling"],
  latest: ["const entry = library.entries.find(item => sectionRevisionKey(item) === sectionRevisionKey(link.record));", "const entry = library.entries.at(-1);", "a new revision never retargets"],
  rounding: ["(2n * scaled + denominator) / (2n * denominator)", "scaled / denominator", "drafts can be incomplete"],
};
const choice = process.env.S02_LOCAL_MUTATION;
if (choice) {
  const [from, to] = changes[choice];
  registerHooks({ load(url, context, next) {
    const module = next(url, context);
    if (url !== engine.href) return module;
    const source = Buffer.from(module.source).toString();
    assert.equal(source.split(from).length, 2, "Mutation anchor changed");
    return { ...module, source: source.replace(from, to) };
  } });
} else {
  const digest = () => createHash("sha256").update(readFileSync(engine)).digest("hex");
  const before = digest();
  for (const [name, [, , predicted]] of Object.entries(changes)) {
    const run = spawnSync(process.execPath, ["--import", import.meta.url, "--test", "--test-reporter=tap", fileURLToPath(suite)], {
      encoding: "utf8", env: { ...process.env, S02_LOCAL_MUTATION: name },
    });
    assert.equal(run.status, 1, run.stderr || run.stdout);
    const failures = [...run.stdout.matchAll(/^not ok \d+ - (.*)$/gm)].map(match => match[1]);
    assert.ok(failures.some(title => title.startsWith(predicted)), name + " missed its prediction: " + failures.join(", "));
    console.log(name + ": test suite exit 1; " + failures.length + " failing test(s), including " + predicted);
  }
  assert.equal(digest(), before);
  console.log("Engine SHA-256 before and after: " + before);
}
