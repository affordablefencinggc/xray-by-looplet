// Q-05 deliberate breaks. Each break is applied to the working tree, the guard runs (the unit test file, or the browser journey with
// --expect-red), and the file is put back with git checkout; the tree is checked clean before and after. Writes tests/breaks.json.
//   node breaks.mjs [--unit-only]
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
const here = import.meta.dirname, root = resolve(here, "..", "..", "..", ".."), journey = "proof/growth/2026-10-29-exchange-q05/browser/q05-information-requirements.mjs";
const git = (...a) => spawnSync("git", a, { cwd: root, encoding: "utf8" });
const clean = () => { const s = git("status", "--porcelain", "--", "src").stdout.trim(); if (s) throw Error("tree not clean: " + s); };
const edit = (file, old, neu) => { const t = readFileSync(join(root, file), "utf8"); if (t.split(old).length !== 2) throw Error("pattern not found once in " + file + ": " + old.slice(0, 70)); writeFileSync(join(root, file), t.replace(old, neu)); };
const R = "src/studio/architect/informationRequirements.ts", P = "src/studio/InformationRequirementsPanel.tsx", M = "src/studio/ModelCheckPanel.tsx";
const breaks = [
  { kind: "browser", tag: "not-mounted", what: "the panel is not shown in the model check", file: M, old: "<InformationRequirementsPanel projectId={projectId} design={state.design} />", neu: "{null /* DELIBERATE BREAK (red run) */}" },
  { kind: "browser", tag: "blank-counts-as-present", what: "an empty property counts as present", file: R, old: '(typeof value === "string" && value.trim() === "")', neu: "false" },
  { kind: "browser", tag: "choice-not-kept", what: "the chosen rule set is not stored", file: P, old: "setUnsaved(!writeSelection(localStorage, projectId, next));", neu: "setUnsaved(false); // DELIBERATE BREAK (red run)" },
  { kind: "browser", tag: "void-layers-checked", what: "void (cavity) layers are required to carry a rate", file: R, old: 'w.layers.filter((l) => l.kind !== "void")', neu: "w.layers" },
  { kind: "unit", what: "an empty property counts as present", file: R, old: '(typeof value === "string" && value.trim() === "")', neu: "false" },
  { kind: "unit", what: "a blank (whitespace) address counts as present", file: R, old: "value.trim() === \"\"", neu: "value === \"\"" },
  { kind: "unit", what: "void (cavity) layers are required to carry a rate", file: R, old: 'w.layers.filter((l) => l.kind !== "void")', neu: "w.layers" },
  { kind: "unit", what: "the finding does not name its rule", file: R, old: "is missing (${r.id}, ${ruleSetLabel(ruleSet)}).", neu: "is missing." },
  { kind: "unit", what: "a selection for another project is adopted", file: R, old: "|| value.projectId !== projectId ", neu: "" },
  { kind: "unit", what: "a selection of an unknown version is adopted as the first rule set", file: R, old: "return findRuleSet(value.ruleSet, value.version);", neu: "return findRuleSet(value.ruleSet, value.version) ?? RULE_SETS[0];" },
  { kind: "unit", what: "a refused write throws instead of being reported", file: R, old: "  } catch { return false; }", neu: "  } finally { /* DELIBERATE BREAK */ }" },
  { kind: "unit", what: "the alteration record does not require the status of openings", file: R, old: '{ id: "IR-AR-02", category: "opening", property: "status", label: "existing/new status" },', neu: "" },
  { kind: "unit", what: "the panel is not mounted in the model check", file: M, old: "<InformationRequirementsPanel projectId={projectId} design={state.design} />", neu: "{null}" },
];
const unitOnly = process.argv.includes("--unit-only");
const results = [];
clean();
for (const b of breaks) {
  if (unitOnly && b.kind === "browser") continue;
  clean();
  try {
    edit(b.file, b.old, b.neu);
    const r = b.kind === "unit"
      ? spawnSync(process.execPath, ["--experimental-strip-types", "--test", "src/studio/architect/informationRequirements.test.ts"], { cwd: root, encoding: "utf8" })
      : spawnSync(process.execPath, [journey, "--expect-red", "--tag=" + b.tag], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26, timeout: 1500000 });
    const out = (r.stdout ?? "") + (r.stderr ?? "");
    const red = b.kind === "unit" ? r.status !== 0 : r.status === 0;
    const said = b.kind === "unit" ? (out.match(/^\u2716 (?!failing tests)(.+?) \(\d/m)?.[1] ?? "") : out.trim().split("\n").at(-1).slice(0, 500);
    results.push({ kind: b.kind, tag: b.tag ?? null, file: b.file, what: b.what, red, said });
    console.log((red ? "RED " : "NOT RED ") + b.kind + " " + (b.tag ?? "") + " " + b.what + " -> " + said.slice(0, 300));
  } finally { git("checkout", "--", b.file); }
  clean();
}
writeFileSync(join(here, unitOnly ? "breaks-unit.json" : "breaks.json"), JSON.stringify({ tip: git("rev-parse", "HEAD").stdout.trim(), results, summary: { breaks: results.length, red: results.filter((r) => r.red).length } }, null, 2) + "\n");
console.log(JSON.stringify({ breaks: results.length, red: results.filter((r) => r.red).length, notRed: results.filter((r) => !r.red).map((r) => r.what) }));
