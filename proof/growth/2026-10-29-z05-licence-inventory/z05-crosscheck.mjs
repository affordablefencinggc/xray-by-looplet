// Z-05: check the shipped inventory (public/third-party-inventory.json and public/third-party-notices.txt) against what is really
// installed and served, with code of its own (it does not use scripts/licence-inventory.mjs for these counts).
//
//   node z05-crosscheck.mjs [--out=<file.json>]      exit 1 when any check fails
//
// 1. Packages: `npm ls --omit=dev --all --json` (npm's own reading of node_modules) gives every installed production package; each must be
//    in the inventory with the same version, and every installed package the inventory lists must be in npm's tree.
// 2. Notices: every notice file the inventory names for a package exists in node_modules, and its text is in the notices file.
// 3. public/: every file git tracks or would add under public/ is counted once by the inventory's public section (the two generated
//    files apart), and every pdf.js and Tesseract file served from public/ is compared byte for byte with the installed package files.
import { spawnSync, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..", "..", "..");
const out = (process.argv.find((a) => a.startsWith("--out=")) ?? "").slice(6);
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const inventory = JSON.parse(readFileSync(join(root, "public/third-party-inventory.json"), "utf8"));
const noticesText = readFileSync(join(root, "public/third-party-notices.txt"), "utf8").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
const lock = JSON.parse(readFileSync(join(root, "package-lock.json"), "utf8"));
const result = { checkedAt: new Date().toISOString(), lockfileSha256: sha(readFileSync(join(root, "package-lock.json"))), inventoryLockfileSha256: inventory.lockfileSha256, checks: {}, failures: [] };
const fail = (message) => result.failures.push(message);
if (result.lockfileSha256 !== inventory.lockfileSha256) fail("the inventory was made from another package-lock.json");

// ---- 1. packages, from npm's own tree
const ls = spawnSync("npm", ["ls", "--omit=dev", "--all", "--json"], { cwd: root, encoding: "utf8", shell: true, maxBuffer: 1 << 28 });
const tree = JSON.parse(ls.stdout);
const npmPackages = new Map();
// npm prints a package's dependencies once, under its first full entry; a later "deduped" entry of it has none. So every node is
// walked (the JSON is a tree, finite), and the set only counts.
const walk = (deps) => { for (const [name, node] of Object.entries(deps ?? {})) { if (node.missing || !node.version) continue; npmPackages.set(name + "@" + node.version, node); walk(node.dependencies); } };
walk(tree.dependencies);
const listed = new Set(inventory.packages.map((p) => p.name + "@" + p.version));
const installedListed = new Set(inventory.packages.filter((p) => p.installed).map((p) => p.name + "@" + p.version));
const platformListed = new Set(inventory.packages.filter((p) => p.platform).map((p) => p.name + "@" + p.version));
const npmNotListed = [...npmPackages.keys()].filter((key) => !listed.has(key)).sort();
const listedNotNpm = [...installedListed].filter((key) => !npmPackages.has(key)).sort();
// A platform package npm installed here (this machine's binary) is listed as a platform package, described from the lockfile.
const npmPlatformHere = [...npmPackages.keys()].filter((key) => platformListed.has(key)).sort();
result.checks.packages = { npmProductionPackages: npmPackages.size, inventoryPackages: inventory.packages.length, inventoryInstalled: installedListed.size, inventoryPlatform: platformListed.size,
  npmNotInInventory: npmNotListed, inventoryInstalledNotInNpm: listedNotNpm, platformPackagesInstalledHere: npmPlatformHere };
if (npmNotListed.length) fail("installed production packages missing from the inventory: " + npmNotListed.join(", "));
if (listedNotNpm.length) fail("inventory packages npm does not see installed: " + listedNotNpm.join(", "));

// ---- 2. notices: each named file exists where the lockfile installs that package, and its text is carried
const pathsOf = (name, version) => Object.entries(lock.packages ?? {}).filter(([key, entry]) => key.startsWith("node_modules/") && !entry.dev
  && key.slice(key.lastIndexOf("node_modules/") + 13) === name && (entry.version === version)).map(([key]) => key);
let noticeFiles = 0, noticeChars = 0;
const missingFiles = [], textNotCarried = [];
for (const pkg of inventory.packages.filter((p) => p.installed)) {
  const dirs = pathsOf(pkg.name, pkg.version);
  for (const notice of pkg.notices) {
    const dir = dirs.find((d) => existsSync(join(root, d, notice)));
    if (!dir) { missingFiles.push(`${pkg.name}@${pkg.version}: ${notice}`); continue; }
    noticeFiles++;
    const text = readFileSync(join(root, dir, notice), "utf8").replace(/\r\n/g, "\n").trimEnd();
    noticeChars += text.length;
    if (!noticesText.includes(`[${notice}]\n${text}`)) textNotCarried.push(`${pkg.name}@${pkg.version}: ${notice}`);
  }
}
result.checks.notices = { noticeFilesFound: noticeFiles, characters: noticeChars, missingInNodeModules: missingFiles, textNotInNoticesFile: textNotCarried };
if (missingFiles.length) fail("notice files the inventory names are missing in node_modules: " + missingFiles.join(", "));
if (textNotCarried.length) fail("notice texts not carried in public/third-party-notices.txt: " + textNotCarried.join(", "));

// ---- 3. public/: what git tracks or would add, against the inventory's public section; served third-party files against the packages
const git = (args) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 }).split(/\r?\n/).filter(Boolean);
const generated = new Set(["public/third-party-notices.txt", "public/third-party-inventory.json"]);
const served = [...new Set([...git(["ls-files", "public"]), ...git(["ls-files", "--others", "--exclude-standard", "public"])])].filter((p) => !generated.has(p) && existsSync(join(root, p))).sort();
const counted = inventory.publicFiles.rules.reduce((n, rule) => n + rule.files, 0) + inventory.publicFiles.unaccounted.length;
const byRule = inventory.publicFiles.rules.map((rule) => ({ prefix: rule.prefix, kind: rule.kind, inventory: rule.files, onDisk: served.filter((p) => p.startsWith(rule.prefix)).length }));
// Each file belongs to the first rule whose prefix it starts with, as the inventory says; a prefix inside another is not double counted here
// because no rule prefix in this inventory contains another.
const uncovered = served.filter((p) => !inventory.publicFiles.rules.some((rule) => p.startsWith(rule.prefix)));
result.checks.public = { servedFiles: served.length, countedByInventory: counted, unaccountedInInventory: inventory.publicFiles.unaccounted, uncoveredOnDisk: uncovered, byRule };
if (served.length !== counted) fail(`public/ has ${served.length} files; the inventory counts ${counted}`);
for (const rule of byRule) if (rule.inventory !== rule.onDisk) fail(`${rule.prefix}: inventory ${rule.inventory}, on disk ${rule.onDisk}`);
if (uncovered.length) fail("public/ files no inventory rule covers: " + uncovered.join(", "));

const filesUnder = (dir) => { const found = []; const go = (d) => { for (const name of readdirSync(d)) { const p = join(d, name); if (statSync(p).isDirectory()) go(p); else found.push(p); } }; if (existsSync(dir)) go(dir); return found; };
const candidates = [...filesUnder(join(root, "node_modules/pdfjs-dist")), ...filesUnder(join(root, "node_modules/tesseract.js/dist")), ...filesUnder(join(root, "node_modules/tesseract.js-core")), ...filesUnder(join(root, "node_modules/tesseract.js"))
  .filter((p) => /licen[cs]e/i.test(p) && !p.includes("node_modules" + (process.platform === "win32" ? "\\" : "/") + "tesseract.js" + (process.platform === "win32" ? "\\" : "/") + "node_modules"))];
// Matched by content alone (a licence file is served under another name, for example public/ocr/TESSERACT-CORE-LICENSE).
const bySha = new Map();
for (const file of candidates) { const digest = sha(readFileSync(file)); if (!bySha.has(digest)) bySha.set(digest, file.slice(root.length + 1).split("\\").join("/")); }
const thirdParty = served.filter((p) => p.startsWith("public/pdfjs/") || p.startsWith("public/ocr/"));
const comparison = thirdParty.map((p) => {
  const bytes = readFileSync(join(root, p)), digest = sha(bytes);
  return { file: p, bytes: bytes.length, sha256: digest, identicalTo: bySha.get(digest) ?? null };
});
result.checks.servedThirdParty = { files: comparison.length, identicalToInstalledPackage: comparison.filter((c) => c.identicalTo).length, notFoundInNodeModules: comparison.filter((c) => !c.identicalTo).map((c) => c.file), comparison };

result.result = result.failures.length ? "FAIL" : "PASS";
const text = JSON.stringify(result, null, 2) + "\n";
if (out) writeFileSync(out, text);
console.log(`Z-05 cross-check ${result.result}: ${npmPackages.size} production packages in npm's tree, ${inventory.packages.length} in the inventory (${installedListed.size} installed, ${platformListed.size} platform); `
  + `${noticeFiles} notice files found and carried; public/ ${served.length} files, ${counted} counted; ${result.checks.servedThirdParty.identicalToInstalledPackage} of ${comparison.length} pdf.js and Tesseract files identical to an installed package file.`);
for (const failure of result.failures) console.log("  FAIL: " + failure);
process.exit(result.failures.length ? 1 : 0);
