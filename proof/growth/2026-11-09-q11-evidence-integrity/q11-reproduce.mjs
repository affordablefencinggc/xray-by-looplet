// Q-11 (with Z-01): reproduce a build from its record. Each step writes to --out (a folder OUTSIDE the repository, so the tree the next
// build is made from is not changed by this script's own output); the files are copied into this package afterwards.
//
//   node q11-reproduce.mjs build <label> --out=<dir>            measure the tree, run `npm run build` exactly, then record the build
//   node q11-reproduce.mjs verify <record label> --out=<dir>     verify the build now in .vercel/output against <label>-identity.json
//   node q11-reproduce.mjs flip <record label> --out=<dir>       change one byte of one built file, verify (must fail and name it),
//                                                                put the byte back, verify again (must pass)
//   node q11-reproduce.mjs compare <label a> <label b> --out=<dir>  the two records, byte for byte and field by field
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { measureTree } from "../2026-10-29-z01-build-identity/browser/measure-tree.mjs";

const root = resolve(import.meta.dirname, "..", "..", "..");
const out = resolve((process.argv.find((a) => a.startsWith("--out=")) ?? "").slice(6) || ".");
const [step, a, b] = process.argv.slice(2).filter((x) => !x.startsWith("--"));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const save = (name, value) => writeFileSync(join(out, name), typeof value === "string" ? value : JSON.stringify(value, null, 2) + "\n");
const run = (command, args, options = {}) => {
  const started = Date.now();
  const r = spawnSync(command, args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, ...options });
  return { command: [command, ...args].join(" "), status: r.status, seconds: Math.round((Date.now() - started) / 100) / 10, output: (r.stdout ?? "") + (r.stderr ?? "") };
};

if (step === "build") {
  const tree = { measuredAt: new Date().toISOString(), ...measureTree(root) };
  save(`${a}-tree.json`, tree);
  // Exactly the project's build: the npm script runs scripts/with-app-env.mjs vite build (which now puts the source identity in as
  // VITE_ variables and lowers its own priority on Windows), then db:migrate (which skips without DATABASE_URL).
  const build = run("npm", ["run", "build"], { shell: true });
  save(`${a}-build.log`, `$ ${build.command}\nexit ${build.status} after ${build.seconds} s\n\n${build.output.replace(/[^\t\n\r -~]/g, "?")}`);
  const record = run(process.execPath, ["scripts/build-identity.mjs", "record", "--to", join(out, `${a}-identity.json`)]);
  save(`${a}-record.log`, `$ ${record.command}\nexit ${record.status}\n${record.output}`);
  const identity = JSON.parse(readFileSync(join(out, `${a}-identity.json`), "utf8"));
  const sameSource = identity.source.commit === tree.commit && identity.source.changedFiles === tree.changedFiles && identity.source.diffSha256 === tree.diffSha256;
  console.log(`${a}: build exit ${build.status} in ${build.seconds} s; ${identity.files} files, ${identity.bytes} bytes, artifacts SHA-256 ${identity.artifactsSha256}; source ${identity.source.commit.slice(0, 12)} with ${identity.source.changedFiles} changed files; the record's source ${sameSource ? "matches" : "DOES NOT match"} the tree measured before the build`);
  process.exit(build.status === 0 && record.status === 0 && sameSource ? 0 : 1);
}
if (step === "verify") {
  const v = run(process.execPath, ["scripts/build-identity.mjs", "verify", join(out, `${a}-identity.json`)]);
  save(`verify-against-${a}${b ? "-" + b : ""}.log`, `$ ${v.command}\nexit ${v.status}\n${v.output}`);
  console.log(`verify against ${a}: exit ${v.status}\n${v.output}`);
  process.exit(0);
}
if (step === "flip") {
  const record = JSON.parse(readFileSync(join(out, `${a}-identity.json`), "utf8"));
  const target = record.artifacts.find((x) => x.path.startsWith("static/assets/") && x.path.endsWith(".js") && x.bytes > 1000);
  const file = join(root, ".vercel/output", target.path), original = readFileSync(file);
  const changed = Buffer.from(original);
  const at = Math.floor(changed.length / 2);
  changed[at] = changed[at] === 0x20 ? 0x09 : 0x20;
  let flipped, restored;
  try {
    writeFileSync(file, changed);
    flipped = run(process.execPath, ["scripts/build-identity.mjs", "verify", join(out, `${a}-identity.json`)]);
  } finally { writeFileSync(file, original); }
  restored = run(process.execPath, ["scripts/build-identity.mjs", "verify", join(out, `${a}-identity.json`)]);
  const result = { file: target.path, byteOffset: at, before: original[at], after: changed[at], recordedSha256: target.sha256, flippedSha256: sha(changed), restoredSha256: sha(readFileSync(file)),
    flippedVerify: { exit: flipped.status, output: JSON.parse(flipped.output) }, restoredVerify: { exit: restored.status, identical: JSON.parse(restored.output).identical } };
  save(`flip-one-byte.json`, result);
  console.log(`one byte at ${at} of ${target.path}: verify exit ${flipped.status} (changed: ${result.flippedVerify.output.changed.join(", ")}); put back: verify exit ${restored.status}`);
  process.exit(flipped.status === 1 && restored.status === 0 && result.restoredSha256 === target.sha256 ? 0 : 1);
}
if (step === "compare") {
  const ra = readFileSync(join(out, `${a}-identity.json`)), rb = readFileSync(join(out, `${b}-identity.json`));
  const ja = JSON.parse(ra), jb = JSON.parse(rb);
  const pa = new Map(ja.artifacts.map((x) => [x.path, x])), pb = new Map(jb.artifacts.map((x) => [x.path, x]));
  const changed = [...pa.keys()].filter((p) => pb.has(p) && pb.get(p).sha256 !== pa.get(p).sha256);
  const result = { a, b, recordSha256: { [a]: sha(ra), [b]: sha(rb) }, recordsByteIdentical: ra.equals(rb), source: { [a]: ja.source, [b]: jb.source }, artifactsSha256: { [a]: ja.artifactsSha256, [b]: jb.artifactsSha256 },
    files: { [a]: ja.files, [b]: jb.files }, onlyIn: { [a]: [...pa.keys()].filter((p) => !pb.has(p)), [b]: [...pb.keys()].filter((p) => !pa.has(p)) }, changed, buildTimeFields: ja.buildTimeFields };
  save(`compare-${a}-${b}.json`, result);
  console.log(`${a} vs ${b}: records byte-identical ${result.recordsByteIdentical}; artifacts SHA-256 ${ja.artifactsSha256 === jb.artifactsSha256 ? "equal" : "differ"}; ${changed.length} files differ, ${result.onlyIn[a].length} only in ${a}, ${result.onlyIn[b].length} only in ${b}`);
  process.exit(0);
}
console.error("usage: see the top of this file"); process.exit(2);
