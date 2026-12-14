// Z-05: the third-party inventory counts what the app ships and carries every notice; a package that cannot be accounted for is named.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { buildInventory, licenceReviewed, renderNotices } from "./licence-inventory.mjs";

function fixtureRoot() {
  const root = mkdtempSync(join(tmpdir(), "xray-licences-"));
  const pkg = (name, manifest, files = {}) => {
    const dir = join(root, "node_modules", name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name, ...manifest }));
    for (const [file, body] of Object.entries(files)) { mkdirSync(join(dir, file, ".."), { recursive: true }); writeFileSync(join(dir, file), body); }
  };
  pkg("left-pad", { version: "1.0.0", license: "MIT" }, { LICENSE: "MIT licence of left-pad, Copyright (c) Pad Author" });
  pkg("dev-only", { version: "2.0.0", license: "MIT" }, { LICENSE: "dev" });
  pkg("readme-only", { version: "3.0.0", license: "MIT", author: "Readme Author" }, { "README.md": "# readme-only\n\nUse it.\n\n## License\n\nMIT\n\n## Other\n\nnot this" });
  pkg("copyleft", { version: "4.0.0", license: "GPL-3.0" }, { LICENSE: "GPL text" });
  pkg("apache-bare", { version: "5.0.0", license: "Apache-2.0" });
  pkg("engine", { version: "6.0.0", license: "MIT", optionalDependencies: { "engine-win32": "6.0.0", "engine-linux": "6.0.0" } }, { LICENSE: "engine licence" });
  pkg("engine-win32", { version: "6.0.0", license: "MIT" });
  pkg("vendors", { version: "7.0.0", license: "MIT AND ISC", author: "Vendor Co" }, { "lib-vendor/tiny/LICENSE": "ISC licence of tiny" });
  pkg("peer-types", { version: "8.0.0", license: "MIT" }, { LICENSE: "MIT licence of peer-types" });
  // An optional package that is not a platform binary (no os or cpu): installed on every system, so it is read like any other.
  pkg("canvas-like", { version: "9.0.0", license: "MIT" }, { LICENSE: "MIT licence of canvas-like" });
  const lock = { lockfileVersion: 3, packages: {
    "": { name: "app" },
    "node_modules/left-pad": { version: "1.0.0", license: "MIT" },
    "node_modules/dev-only": { version: "2.0.0", license: "MIT", dev: true },
    "node_modules/readme-only": { version: "3.0.0", license: "MIT" },
    "node_modules/copyleft": { version: "4.0.0", license: "GPL-3.0" },
    "node_modules/apache-bare": { version: "5.0.0", license: "Apache-2.0" },
    "node_modules/engine": { version: "6.0.0", license: "MIT", optionalDependencies: { "engine-win32": "6.0.0", "engine-linux": "6.0.0", "engine-wasm": "6.0.0", "canvas-like": "9.0.0" } },
    "node_modules/engine-win32": { version: "6.0.0", license: "MIT", optional: true, os: ["win32"], cpu: ["x64"] },
    "node_modules/engine-linux": { version: "6.0.0", license: "MIT", optional: true, os: ["linux"] },
    // A platform package whose licence differs from the package that installs it, and a package bundled inside a platform package.
    "node_modules/engine-wasm": { version: "6.0.0", license: "Apache-2.0", optional: true, cpu: ["wasm32"] },
    "node_modules/engine-wasm/node_modules/wasm-helper": { version: "1.0.0", license: "MIT", optional: true },
    "node_modules/canvas-like": { version: "9.0.0", license: "MIT", optional: true },
    "node_modules/vendors": { version: "7.0.0", license: "MIT AND ISC" },
    // An optional peer of a production package that a dev dependency also needs: npm installs it with production (npm ls --omit=dev).
    "node_modules/peer-types": { version: "8.0.0", license: "MIT", devOptional: true },
  } };
  writeFileSync(join(root, "package-lock.json"), JSON.stringify(lock));
  return root;
}

test("Z-05 production packages are counted, dev ones are not, and platform binaries are described from the lockfile alone", () => {
  const root = fixtureRoot();
  try {
    const inventory = buildInventory(root);
    const names = inventory.packages.map((p) => p.name);
    assert.ok(!names.includes("dev-only"));
    assert.deepEqual(names, ["apache-bare", "canvas-like", "copyleft", "engine", "engine-linux", "engine-wasm", "wasm-helper", "engine-win32", "left-pad", "peer-types", "readme-only", "vendors"]);
    const canvas = inventory.packages.find((p) => p.name === "canvas-like");
    assert.deepEqual([canvas.optional, canvas.platform, canvas.installed, canvas.notices], [true, false, true, ["LICENSE"]], "an optional package with no os or cpu is read from node_modules");
    assert.equal(inventory.packages.find((p) => p.name === "wasm-helper").platform, true, "a package inside a platform package is described from the lockfile");
    assert.equal(inventory.packages.find((p) => p.name === "peer-types").installed, true, "a dev-and-optional package npm installs with production is counted and read");
    assert.match(renderNotices(root, inventory), /---- peer-types 8\.0\.0 \(MIT\)\n\[LICENSE\]\nMIT licence of peer-types/);
    const linux = inventory.packages.find((p) => p.name === "engine-linux");
    assert.equal(linux.installed, false);
    assert.equal(linux.platform, true, "a platform binary is described from the lockfile, the same on every operating system");
    assert.equal(inventory.packages.find((p) => p.name === "engine-win32").installed, false, "even the one installed here is not read from node_modules");
    assert.equal(linux.licence, "MIT", "its lockfile licence is kept");
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("Z-05 every notice is carried: licence files, vendored licences, README sections with the standard MIT text, and a platform binary's parent", () => {
  const root = fixtureRoot();
  try {
    const inventory = buildInventory(root);
    const text = renderNotices(root, inventory);
    assert.match(text, /MIT licence of left-pad, Copyright \(c\) Pad Author/);
    assert.match(text, /\[lib-vendor\/tiny\/LICENSE\]\nISC licence of tiny/);
    assert.match(text, /---- readme-only 3\.0\.0 \(MIT\)\n\[README\.md, licence section\]\n## License\n\nMIT\n\[standard MIT licence text/);
    assert.match(text, /Copyright \(c\) Readme Author\n\nPermission is hereby granted/);
    assert.doesNotMatch(text, /not this/, "the README section stops at the next heading");
    assert.match(text, /---- engine-win32 6\.0\.0 \(MIT\)\nPlatform binary of engine, installed only on the systems that need it and described from the lockfile, so this file is the same on every operating system\. Licence from the lockfile: MIT, the same as engine, whose notice is in this file\./);
    assert.match(text, /---- canvas-like 9\.0\.0 \(MIT\)\n\[LICENSE\]\nMIT licence of canvas-like/, "an optional package that is not a platform binary carries its own notice");
    assert.doesNotMatch(text, /canvas-like[^\n]*\nPlatform binary/, "and is not called a platform binary of the package that installs it");
    assert.match(text, /Copyright \(c\) Vendor Co/, "a package whose only licence files are vendored still gets its own MIT notice");
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("Z-05 what cannot be accounted for is named under Needs review", () => {
  const root = fixtureRoot();
  try {
    const { problems } = buildInventory(root);
    assert.deepEqual(problems, [
      "apache-bare@5.0.0: Apache-2.0 asks for its notice to be carried; the package has no licence file",
      "copyleft@4.0.0: licence \"GPL-3.0\" is not in the reviewed list",
      "engine-wasm@6.0.0: a platform package whose licence (Apache-2.0) differs from engine's (MIT); its own notice ships inside the package and is not in this file",
    ]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("Z-05 licence expressions: an OR needs one reviewed choice, an AND needs every part", () => {
  assert.equal(licenceReviewed("MIT"), true);
  assert.equal(licenceReviewed("Apache-2.0 OR MIT"), true);
  assert.equal(licenceReviewed("GPL-3.0 OR MIT"), true);
  assert.equal(licenceReviewed("(MIT AND Zlib)"), true);
  assert.equal(licenceReviewed("MIT AND GPL-3.0"), false);
  assert.equal(licenceReviewed("GPL-3.0"), false);
  assert.equal(licenceReviewed(""), false);
  assert.equal(licenceReviewed(null), false);
});

test("Z-05 every file served from public/ is accounted for: our own, a third-party group with its licence, or named under Needs review", () => {
  const root = fixtureRoot();
  try {
    const put = (path, body = "x") => { mkdirSync(join(root, path, ".."), { recursive: true }); writeFileSync(join(root, path), body); };
    put("public/favicon.svg");
    put("public/pdfjs/wasm/openjpeg.wasm"); put("public/pdfjs/wasm/LICENSE_OPENJPEG", "OpenJPEG licence text");
    put("public/assets/walkthrough/arms.glb"); put("public/assets/walkthrough/LICENSE.txt", "CC0 declaration of the arms rig");
    put("public/models/crown-wharf/source.pdf"); put("public/models/crown-wharf/README.md");
    put("public/stray/unknown.bin");
    const inventory = buildInventory(root);
    assert.deepEqual(inventory.assets.map((a) => [a.dir, a.files.length, a.notices]), [
      ["public/pdfjs", 2, ["public/pdfjs/wasm/LICENSE_OPENJPEG"]],
      ["public/assets/walkthrough", 2, ["public/assets/walkthrough/LICENSE.txt"]],
    ]);
    assert.ok(inventory.problems.some((p) => /^public\/models\/crown-wharf\/: .*\(2 files\): .*no redistribution licence/.test(p)), inventory.problems.join("\n"));
    assert.ok(inventory.problems.includes("public/stray/unknown.bin: served from public/ and not accounted for (our own, a third-party group with its licence, or named for review)"));
    assert.ok(!inventory.problems.some((p) => p.startsWith("public/favicon.svg")), "our own files are not problems");
    const text = renderNotices(root, inventory);
    assert.match(text, /\[public\/assets\/walkthrough\/LICENSE\.txt\]\nCC0 declaration of the arms rig/);
    assert.match(text, /== Files served from public\/ ==\n/);
    assert.match(text, /public\/favicon\.svg \| made for X-Ray \| 1 file/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("Z-05 the notices shipped in public/ are current for this repository's lockfile, node_modules and public/, and nothing in public/ is unaccounted for", () => {
  const script = fileURLToPath(new URL("./licence-inventory.mjs", import.meta.url));
  const result = spawnSync(process.execPath, [script, "--check"], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /Third-party notices current: \d+ packages, 4 asset groups, \d+ needing review\./);
  const inventory = JSON.parse(readFileSync(fileURLToPath(new URL("../public/third-party-inventory.json", import.meta.url)), "utf8"));
  assert.deepEqual(inventory.problems.filter((p) => /not accounted for/.test(p)), []);
  assert.deepEqual(inventory.problems.filter((p) => !p.startsWith("public/")), [], "every package is accounted for");
});

test("Z-05 the notices file starts with a UTF-8 byte order mark, so a browser reads its curly quotes and dashes as written whatever content type it is served with", () => {
  const bytes = readFileSync(fileURLToPath(new URL("../public/third-party-notices.txt", import.meta.url)));
  assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  assert.equal(bytes.subarray(3, 3 + 46).toString("utf8"), "X-Ray by Looplet: third-party software notices");
});
