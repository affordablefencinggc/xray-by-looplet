// R-12 GLB federation: deliberate breaks. Break one thing at a time in the GLB reader (node transforms and their order, the scale and rotation of a node, the checks that refuse a file, the identity and the id of a supplied model,
// its units and its bounds); run the suites after each; each must go red.
// Usage: node proof/growth/2026-10-30-review3d-R-12-glb/tests/red-mutations.mjs [out.json]   (--check only verifies that every mutation applies)
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const G = "src/studio/glbFederation.ts";
const suites = ["glbFederation", "modelFederation"].map((n) => "src/studio/" + n + ".test.ts");
/** Apply one break to a file's text: a text replaced exactly once, or an edit function that must change the text. */
function applyBreak(m, text) {
  if (m.edit) { const out = m.edit(text); if (out === text) throw new Error(`${m.name}: the edit changed nothing`); return out; }
  const count = text.split(m.from).length - 1;
  if (count !== 1) throw new Error(`${m.name}: expected exactly 1 match in ${m.file}, found ${count}`);
  return text.replace(m.from, () => m.to);
}

const mutations = [
  { name: "a node's x translation is not applied", file: G, from: "world[8]! * z + world[12]!;", to: "world[8]! * z;" },
  { name: "a node's y translation is not applied", file: G, from: "world[9]! * z + world[13]!;", to: "world[9]! * z;" },
  { name: "a node's z translation is not applied", file: G, from: "world[10]! * z + world[14]!;", to: "world[10]! * z;" },
  { name: "a parent's transform is applied before the child's", file: G, from: "sum += a[k * 4 + row]! * b[column * 4 + k]!;", to: "sum += b[k * 4 + row]! * a[column * 4 + k]!;" },
  { name: "a node's scale is ignored", file: G, from: "(1 - 2 * (qy * qy + qz * qz)) * s[0], (2 * (qx * qy + qz * qw)) * s[0], (2 * (qx * qz - qy * qw)) * s[0], 0,", to: "(1 - 2 * (qy * qy + qz * qz)), (2 * (qx * qy + qz * qw)), (2 * (qx * qz - qy * qw)), 0," },
  { name: "a node's rotation is turned the other way", file: G, from: "(2 * (qx * qz + qy * qw)) * s[2], (2 * (qy * qz - qx * qw)) * s[2]", to: "(2 * (qx * qz - qy * qw)) * s[2], (2 * (qy * qz + qx * qw)) * s[2]" },
  { name: "a rotation of no length is accepted", file: G, from: "if (length < 1e-9) throw Error(", to: "if (false) throw Error(" },
  { name: "a matrix is read row by row", file: G, from: "return node.matrix.slice();", to: "return node.matrix.slice().map((_: number, i: number, m: number[]) => m[(i % 4) * 4 + Math.floor(i / 4)]);" },
  { name: "a triangle that uses a missing point is accepted", file: G, from: "if (indices.some((v) => v >= count)) throw Error(", to: "if (false) throw Error(" },
  { name: "indices that are not whole triangles are accepted", file: G, from: "if (indices.length % 3) throw Error(", to: "if (false) throw Error(" },
  { name: "a file with a wrong length is accepted", file: G, from: "if (view.getUint32(8, true) !== bytes.byteLength) throw Error(", to: "if (false) throw Error(" },
  { name: "a file that is not a GLB is accepted past the first check", file: G, from: "if (view.getUint32(0, true) !== MAGIC) throw Error(", to: "if (false) throw Error(" },
  { name: "another version is accepted", file: G, from: "if (view.getUint32(4, true) !== 2) throw Error(", to: "if (false) throw Error(" },
  { name: "a file that refers to another file is accepted", file: G, from: "if (buffers.some((b) => b.uri !== undefined)) throw Error(", to: "if (false) throw Error(" },
  { name: "mesh compression is not named", file: G, from: "if (compressed.length) throw Error(", to: "if (false) throw Error(" },
  { name: "a sparse accessor is accepted", file: G, from: "if (accessor.sparse) throw Error(", to: "if (false) throw Error(" },
  { name: "data past the end of the file is read", file: G, from: "if (count > 0 && base + (count - 1) * stride + component.size * shape > bin.byteLength) throw Error(", to: "if (false) throw Error(" },
  { name: "lines and points are read as triangles", file: G, from: "if ((primitive.mode ?? 4) !== 4) { skipped++; return; }", to: "if (false) { skipped++; return; }" },
  { name: "a loop of nodes is followed", file: G, from: "if (visited.has(index)) throw Error(", to: "if (false) throw Error(" },
  { name: "a missing node is not named", file: G, from: 'if (!node) throw Error("The scene of this GLB refers to a node that is not in the file.");', to: "" },
  { name: "the identity is not of the file's bytes", file: G, from: "sceneSha256 = await sha256Hex(bytes), name", to: "sceneSha256 = await sha256Hex(new ArrayBuffer(8)), name" },
  { name: "a changed file of the same name has another id", file: G, from: "id: glbModelId(fileName), sceneSha256,", to: "id: glbModelId(fileName) + sceneSha256.slice(0, 8), sceneSha256," },
  { name: "the file's directory is part of its id", file: G, from: 'export const glbModelId = (fileName: string) => `glb:${fileName.replace(/^.*[\\\\/]/, "").slice(0, 190)}`;', to: 'export const glbModelId = (fileName: string) => `glb:${fileName.slice(0, 190)}`;' },
  { name: "the units are taken as millimetres", file: G, from: 'model: { units: "m", bounds: parsed.bounds', to: 'model: { units: "mm", bounds: parsed.bounds' },
  { name: "the bounds leave out the last vertex of each mesh", file: G, from: "for (const object of objects) for (let i = 0; i < object.positions.length; i += 3) for (let axis = 0; axis < 3; axis++) {", to: "for (const object of objects) for (let i = 0; i < object.positions.length - 3; i += 3) for (let axis = 0; axis < 3; axis++) {" },
  { name: "the title keeps the extension", file: G, from: 'title: name.replace(/\\.glb$/i, "") || name', to: "title: name" },
  { name: "the data stride is ignored", file: G, from: "const stride = bufferView.byteStride ?? component.size * shape, count", to: "const stride = component.size * shape, count" },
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
