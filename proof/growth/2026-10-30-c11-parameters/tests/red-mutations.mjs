// C-11 parameters: deliberate breaks. Break one thing at a time in where a constrained wall lies (a rectangle room, an offset wall), the rules between records, the operations (add, set, delete a parameter; make a room or an
// offset wall; remove a constraint), the places a constraint has to be known (revise, validateProject, delete, removeEntity, the Undo wording, the restore preview) and run the two C-11 suites after each; each must go red.
// The Parameters panel (ParametersSection.tsx) is proved by the browser journey's own breaks, not here.
// Usage: node proof/growth/2026-10-30-c11-parameters/tests/red-mutations.mjs [out.json]   (--check only verifies that every mutation applies)
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const A = "src/studio/architect/";
const PS = A + "parameterSchema.ts", P = A + "parameters.ts", MO = A + "model.ts", BE = A + "batchEdit.ts", EF = A + "editingFeedback.ts", IP = A + "importPreview.ts";
const suites = ["parameters", "parametersIntegration"].map((n) => A + n + ".test.ts");
/** Apply one break to a file's text: a text replaced exactly once. */
function applyBreak(m, text) {
  const count = text.split(m.from).length - 1;
  if (count !== 1) throw new Error(`${m.name}: expected exactly 1 match in ${m.file}, found ${count}`);
  return text.replace(m.from, () => m.to);
}

const mutations = [
  // where a constrained wall lies
  { name: "a room's width and depth are swapped", file: PS, from: "const corners: Point[] = [[x, y], [x + w, y], [x + w, y + d], [x, y + d]];", to: "const corners: Point[] = [[x, y], [x + d, y], [x + d, y + w], [x, y + w]];" },
  { name: "a room's last corner is one millimetre off", file: PS, from: "[x + w, y + d], [x, y + d]];", to: "[x + w, y + d], [x, y + d + 1]];" },
  { name: "a room's walls run to the wrong corner", file: PS, from: "b: corners[(i + 1) % 4]!", to: "b: corners[(i + 2) % 4]!" },
  { name: "an offset wall is on the wrong side", file: PS, from: 's = c.side === "left" ? 1 : -1', to: 's = c.side === "left" ? -1 : 1' },
  { name: "an offset wall is at half the distance", file: PS, from: "const d = value(c.distanceParam), s =", to: "const d = value(c.distanceParam) / 2, s =" },
  { name: "an offset from a driven wall uses the base wall as stored, not as regenerated", file: PS, from: "const from = out.get(c.baseWallId) ?? baseWall,", to: "const from = baseWall," },
  { name: "a loop of offsets is not refused", file: PS, from: 'if (next.length === pending.length) throw Error("Offset walls depend on each other in a circle.");', to: "if (next.length === pending.length) break;" },
  { name: "a constraint's missing parameter is not named", file: PS, from: "if (!v) throw Error(`A constraint uses the parameter ${name}, which is not in the design.`); return v.value;", to: "return v?.value ?? 1;" },
  // the rules between records
  { name: "two parameter names that differ only in case are accepted", file: PS, from: "new Set(params.map((x) => x.name.toLowerCase())).size !== params.length", to: "new Set(params.map((x) => x.name)).size !== params.length" },
  { name: "a wall may be driven by two constraints", file: PS, from: "if (driven.has(wallId)) throw Error(", to: "if (false) throw Error(" },
  { name: "a stored wall that is not where its constraint puts it is accepted", file: PS, from: "    if (!near(w.a, d.a) || !near(w.b, d.b)) throw Error(drivenSentence(w.name, d.by));\n", to: "" },
  { name: "deleting an offset's base wall leaves its constraint", file: PS, from: "gone.has(c.wallId) || gone.has(c.baseWallId)", to: "gone.has(c.wallId)" },
  { name: "an empty constraint list is kept when a wall goes", file: PS, from: "  if (!q.constraints.length) delete q.constraints;\n  return q;", to: "  return q;" },
  { name: "a typed end of a driven wall is quietly put back", file: PS, from: "    if (was && (!near(was.a, w.a) || !near(was.b, w.b))) throw Error(drivenSentence(w.name, d.by));\n", to: "" },
  { name: "a driven wall does not follow what it depends on", file: PS, from: "    w.a = d.a;\n    w.b = d.b;\n  }\n}", to: "  }\n}" },
  { name: "a parameter is found by its name with the same case only", file: PS, from: "const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();", to: "const sameName = (a: string, b: string) => a === b;" },
  // the operations
  { name: "a parameter changed is checked for doors before the walls follow", file: P, from: "  regenerate(q);\n  refuseDisplacedOpenings(q, `Making ${param.name} ${mm(value)}`);", to: "  refuseDisplacedOpenings(q, `Making ${param.name} ${mm(value)}`);" },
  { name: "a door beyond the end of its wall is not refused", file: P, from: "if (o.offset - o.width / 2 < -0.001 || o.offset + o.width / 2 > length + 0.001)", to: "if (o.offset - o.width / 2 < -0.001)" },
  { name: "a value above the largest is accepted", file: P, from: "value < PARAMETER_MIN || value > PARAMETER_MAX", to: "value < PARAMETER_MIN" },
  { name: "a parameter a constraint uses can be deleted", file: P, from: "  if (uses) throw Error(", to: "  if (false) throw Error(" },
  { name: "a shared parameter takes the value given", file: P, from: "  if (existing) return existing.name;", to: "  if (existing) { existing.value = value; return existing.name; }" },
  { name: "a room's width and depth may be one parameter", file: P, from: "if (input.widthName.trim().toLowerCase() === input.depthName.trim().toLowerCase()) throw Error(", to: "if (false) throw Error(" },
  { name: "a room may be put on a level the design does not have", file: P, from: 'if (!p.levels.some((l) => l.id === input.levelId)) throw Error("Choose a level', to: 'if (false) throw Error("Choose a level' },
  { name: "an offset wall shares its base wall's layer identities", file: P, from: "base.layers.map((l) => ({ ...structuredClone(l), id: makeId() }))", to: "structuredClone(base.layers)" },
  { name: "an offset wall does not take its base wall's height", file: P, from: "  wall.height = base.height;\n", to: "" },
  { name: "Remove constraint leaves the constraint", file: P, from: "  q.constraints = q.constraints!.filter((c) => c.id !== constraintId);\n", to: "" },
  { name: "a parameter name that is not allowed is accepted", file: P, from: "  if (!PARAMETER_NAME.test(name)) throw Error(", to: "  if (false) throw Error(" },
  // the places a constraint has to be known
  { name: "revise does not settle the constraints", file: MO, from: "  settleConstraints(previous, p);\n", to: "" },
  { name: "the rules between parameters are not checked when a design is read", file: MO, from: "  validateParameters(p);\n", to: "" },
  { name: "a design cannot hold its parameters", file: MO, from: "    parameters: z.array(parameterSchema).max(PARAMETER_LIMIT).optional(),\n", to: "" },
  { name: "a parameter's revision is not kept or bumped", file: MO, from: '"blockDefinitions", "parameters", "constraints"] as const)', to: '"blockDefinitions", "constraints"] as const)' },
  { name: "removing an entity leaves the constraints on it", file: MO, from: "  withoutConstraintsOn(q, new Set([id]));\n", to: "" },
  { name: "deleting a selection leaves the constraints on it", file: BE, from: "  withoutConstraintsOn(q, gone);\n", to: "" },
  { name: "Undo does not name an added constraint", file: EF, from: '  if (constraintsAfter > constraintsBefore) return "add constraint";\n', to: "" },
  { name: "Undo does not name a removed constraint", file: EF, from: 'JSON.stringify(before.walls) === JSON.stringify(after.walls)) return "remove constraint";', to: 'JSON.stringify(before.walls) === JSON.stringify(after.walls)) return "change design settings";' },
  { name: "Undo does not name a change of parameters", file: EF, from: 'return "change parameters";', to: 'return "change design settings";' },
  { name: "the restore preview does not count parameters", file: IP, from: '    { label: "parameters", count: project.parameters?.length ?? 0, one: "parameter" },\n', to: "" },
  { name: "the restore preview does not count constraints", file: IP, from: '    { label: "constraints", count: project.constraints?.length ?? 0, one: "constraint" },\n', to: "" },
];

if (process.argv.includes("--check")) {
  for (const m of mutations) {
    try { applyBreak(m, fs.readFileSync(path.join(root, m.file), "utf8")); console.log(`ok    ${m.name}`); } catch (error) { console.log(`FAIL  ${error.message}`); process.exitCode = 1; }
  }
  process.exit();
}

function runSuites() {
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", ...suites], { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  const out = `${r.stdout}\n${r.stderr}`;
  const failed = [...new Set([...out.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((m) => m[1]))];
  return { pass: Number((out.match(/^# pass (\d+)/m) ?? [])[1] ?? NaN), fail: Number((out.match(/^# fail (\d+)/m) ?? [])[1] ?? NaN), failed };
}

const baseline = runSuites();
console.log(`baseline: pass ${baseline.pass}, fail ${baseline.fail}`);
if (baseline.fail !== 0) throw new Error("the suites must be green before the red runs");
const results = [];
let allRed = true;
for (const m of mutations) {
  const file = path.join(root, m.file), bytes = fs.readFileSync(file), text = bytes.toString("utf8");
  const broken = applyBreak(m, text);
  try {
    fs.writeFileSync(file, broken);
    const run = runSuites();
    results.push({ mutation: m.name, file: m.file, ...run });
    console.log(`${run.failed.length > 0 ? "RED  " : "GREEN (not caught!) "}${m.name}: ${run.failed.length} tests failing`);
    for (const f of run.failed) console.log(`      - ${f.slice(0, 150)}`);
    if (!run.failed.length) allRed = false;
  } finally {
    fs.writeFileSync(file, bytes);
  }
}
const after = runSuites();
console.log(`restored: pass ${after.pass}, fail ${after.fail}`);
if (after.fail !== 0) throw new Error("the suites are not green after the files were put back");
const outFile = process.argv[2];
if (outFile) fs.writeFileSync(path.join(root, outFile), JSON.stringify({ baseline, mutations: results, restored: after, allRed }, null, 2) + "\n");
console.log(allRed ? `all ${mutations.length} mutations were caught` : "SOME MUTATIONS WERE NOT CAUGHT");
process.exitCode = allRed ? 0 : 1;
