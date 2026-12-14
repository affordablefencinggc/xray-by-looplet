#!/usr/bin/env node
/**
 * Z-05: the inventory of third-party components the web app ships, with their versions, licences and notice texts.
 *
 *   node scripts/licence-inventory.mjs            write public/third-party-notices.txt and public/third-party-inventory.json
 *   node scripts/licence-inventory.mjs --check    exit 1 when the committed files do not match the lockfile and node_modules
 *
 * What is counted:
 * - every package package-lock.json installs as a production dependency (not dev; a dev-and-optional-peer one is counted, as npm installs
 *   it with production). An optional platform package that is not installed on
 *   this machine (another operating system's binary) is listed as such with its lockfile licence, and has no notice text here;
 * - every file under public/, which is served as it is: made for X-Ray, a third-party group with the licence files beside it (pdf.js's
 *   decoders and fonts, Tesseract's OCR engine and model, the CC0 walkthrough arms), or named for review (PUBLIC_RULES).
 * A licence outside the reviewed list, a package that needs its notice carried and has no licence file, a public/ group named for review
 * and a public/ file no rule accounts for are listed under "Needs review".
 * The desktop app's Rust crates and its bundled CAD engine are not in this web inventory (named at the end of the notices file).
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

/** Licences reviewed as compatible with shipping the app, as SPDX expressions or their parts. */
export const REVIEWED_LICENCES = new Set(["MIT", "ISC", "BSD-2-Clause", "BSD-3-Clause", "Apache-2.0", "0BSD", "Unlicense", "MPL-2.0", "Python-2.0", "CC-BY-4.0",
  "CC0-1.0", "Zlib", "BlueOak-1.0.0", "WTFPL"]);
const NOTICE_FILE = /^(licen[cs]e|copying|notice|copyright)([._-].*)?$/i;

/** Every licence named in an SPDX expression such as "(MIT AND Zlib)" or "Apache-2.0 OR MIT". */
export function licenceParts(expression) {
  return String(expression ?? "").replace(/[()]/g, " ").split(/\s+(?:AND|OR|WITH)\s+|\s+/i).map((part) => part.trim()).filter(Boolean);
}
export function licenceReviewed(expression) {
  const parts = licenceParts(expression);
  if (!parts.length) return false;
  // "A OR B" is fine when one side is reviewed; "A AND B" needs every part. Without parsing precedence, require every named part to be reviewed
  // unless the whole expression is a plain OR of alternatives.
  if (/\bOR\b/i.test(expression) && !/\bAND\b/i.test(expression)) return parts.some((part) => REVIEWED_LICENCES.has(part));
  return parts.every((part) => REVIEWED_LICENCES.has(part));
}

/** The production packages of a lockfile (v2 or v3 "packages" map), in a stable order. */
export function productionPackages(lock, root) {
  const entries = Object.entries(lock.packages ?? {}).filter(([key]) => key.startsWith("node_modules/"));
  // A platform package (a binary for some systems only, or a package bundled inside one) is described from the lockfile alone, never
  // from node_modules, so the inventory is the same on every operating system.
  // A platform package is an optional one the lockfile marks for some systems only (os or cpu), or one bundled inside such a package.
  // An optional package with neither (for example @napi-rs/canvas, pg-cloudflare) installs everywhere and is read like any other.
  const platformPackage = (key) => {
    for (let at = key; ; at = at.slice(0, at.lastIndexOf("/node_modules/"))) {
      const entry = lock.packages[at];
      if (entry && (entry.os || entry.cpu)) return true;
      if (at.lastIndexOf("/node_modules/") < 0) return false;
    }
  };
  const out = [];
  for (const [key, entry] of entries) {
    // "devOptional" is a package a dev dependency needs and a production package takes as an optional peer: npm installs it with
    // production (npm ls --omit=dev lists it), so it is counted (Z-05 cross-check 2026-10-30: @types/react, csstype and four others).
    if (entry.dev) continue;
    const name = key.slice(key.lastIndexOf("node_modules/") + "node_modules/".length);
    const dir = join(root, key);
    const platform = Boolean(entry.optional) && platformPackage(key);
    const installed = !platform && existsSync(join(dir, "package.json"));
    let manifest = {};
    if (installed) { try { manifest = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")); } catch { manifest = {}; } }
    const licence = typeof manifest.license === "string" ? manifest.license : typeof entry.license === "string" ? entry.license : null;
    const notices = installed ? readdirSync(dir).filter((file) => NOTICE_FILE.test(file) && statSync(join(dir, file)).isFile()).sort() : [];
    // Libraries a package vendors in (a "vendor" folder, for example victory-vendor/lib-vendor/d3-array) keep their own licence files there.
    if (installed) for (const sub of readdirSync(dir).filter((name) => /vendor/i.test(name) && statSync(join(dir, name)).isDirectory()).sort())
      for (const lib of readdirSync(join(dir, sub)).sort()) {
        const libDir = join(dir, sub, lib);
        if (!statSync(libDir).isDirectory()) continue;
        for (const file of readdirSync(libDir).sort()) if (NOTICE_FILE.test(file) && statSync(join(libDir, file)).isFile()) notices.push(`${sub}/${lib}/${file}`);
      }
    out.push({ name, path: key, version: manifest.version ?? entry.version ?? null, licence, installed, platform, optional: Boolean(entry.optional), notices });
  }
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

const NOT_RECORDED = "where it came from and any permission to redistribute it are not recorded in the repository";
/**
 * Every file under public/ is served as it is, so each one is accounted for by the first rule whose prefix it starts with (a folder ends
 * in "/"): made for X-Ray ("own"), a third-party group with its licence files beside it ("third-party"), or named under Needs review
 * ("review", with the reason). A file no rule covers is itself listed under Needs review.
 */
export const PUBLIC_RULES = [
  { id: "pdfjs", prefix: "public/pdfjs/", kind: "third-party", component: "pdf.js decoders, colour profiles and standard fonts (copied from pdfjs-dist)", licence: "Apache-2.0 (pdf.js); see each licence file for the bundled decoders and fonts" },
  { id: "ocr", prefix: "public/ocr/", kind: "third-party", component: "Tesseract OCR engine, tesseract.js worker and English model eng.traineddata", licence: "Apache-2.0" },
  { id: "draco", prefix: "public/draco/", kind: "third-party", component: "Google Draco glTF mesh decoder (copied from three/examples/jsm/libs/draco/gltf)", licence: "Apache-2.0" },
  { id: "walkthrough", prefix: "public/assets/walkthrough/", kind: "third-party", component: "PSX First Person Arms by Drillimpact (arms.glb, distributed unchanged)", licence: "CC0-1.0 (the creator's public declaration, recorded in LICENSE.txt)" },
  { prefix: "public/models/caroline/", kind: "review", component: "the Caroline drawing set (source.pdf and page images) and the review model made from it", reason: NOT_RECORDED },
  { prefix: "public/models/crown-wharf/", kind: "review", component: "the Crown Wharf Block A4 structural drawings (source.pdf and page images) and the review model made from them", reason: "its README says the documents remain their authors' and no redistribution licence is asserted" },
  { prefix: "public/models/ruffles/", kind: "review", component: "the Ruffles drawing set (source.pdf and page images) and the review model made from it", reason: NOT_RECORDED },
  { prefix: "public/sources/thornton-connection-trial/", kind: "review", component: "the Thornton structural drawing and extracts used by the connection trial", reason: NOT_RECORDED },
  { prefix: "public/sources/thornton-materials/", kind: "review", component: "the Thornton drawing set (architecture, civil, electrical, fire and others) and the materials library made from it", reason: NOT_RECORDED },
  { prefix: "public/images/promo/", kind: "review", component: "promotional images and renders", reason: "where they came from is not recorded in the repository" },
  { prefix: "public/__grok/", kind: "review", component: "install-page images and styles from the Grok hosting environment, including the Grok logo", reason: "no licence is recorded, and the logo is another company's mark" },
  { prefix: "public/X-Ray-by-Looplet-Setup.exe", kind: "review", component: "the X-Ray desktop installer", reason: "the components it bundles (Rust crates in src-tauri/Cargo.lock; the CAD engine, whose notices are in engine/cad/THIRD-PARTY-NOTICES.txt) are not in this web inventory" },
  ...["public/favicon.svg", "public/icon-192.png", "public/icon-512.png", "public/looplet-mark", "public/og.jpg", "public/mindmap-topdown.html", "public/xray-model-pipeline.html",
    "public/xray-promo-a4.", "public/xray-sw.js", "public/industry-coverage/", "public/examples/", "public/models/designed/", "public/videos/"].map((prefix) => ({ prefix, kind: "own" })),
];
/** The two files this script writes describe the rest and are not counted in it. */
const GENERATED = new Set(["public/third-party-notices.txt", "public/third-party-inventory.json"]);

/** Every file under public/ (forward-slash paths from the root), with the rule that accounts for it, or none. */
export function publicFiles(root) {
  const files = [];
  const walk = (dir) => { for (const name of readdirSync(dir).sort()) { const path = join(dir, name); if (statSync(path).isDirectory()) walk(path); else files.push(relative(root, path).split("\\").join("/")); } };
  if (existsSync(join(root, "public"))) walk(join(root, "public"));
  return files.filter((path) => !GENERATED.has(path)).map((path) => ({ path, rule: PUBLIC_RULES.find((rule) => path.startsWith(rule.prefix)) ?? null }));
}

/** The third-party groups served from public/ as they are, with the licence files beside them. */
export function publicAssets(root, files = publicFiles(root)) {
  return PUBLIC_RULES.filter((rule) => rule.kind === "third-party").map((rule) => {
    const mine = files.filter((file) => file.rule === rule).map((file) => file.path);
    return { id: rule.id, dir: rule.prefix.replace(/\/$/, ""), component: rule.component, licence: rule.licence, files: mine, notices: mine.filter((file) => /licen[cs]e/i.test(file.split("/").pop())) };
  }).filter((asset) => asset.files.length);
}

/** Each rule that matched a file, with its file count, in rule order; then the files no rule covers. */
export function publicSummary(files) {
  const rules = PUBLIC_RULES.map((rule) => ({ prefix: rule.prefix, kind: rule.kind, component: rule.component, reason: rule.reason, files: files.filter((file) => file.rule === rule).length })).filter((rule) => rule.files);
  return { rules, unaccounted: files.filter((file) => !file.rule).map((file) => file.path) };
}

export const MIT_TEXT = `Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;

/** The "License" section of a package README, when the package carries no licence file (heading to the next heading of the same level). */
export function readmeLicenceSection(dir) {
  if (!existsSync(dir)) return null;
  const readme = readdirSync(dir).find((file) => /^readme(\.(md|markdown|txt))?$/i.test(file));
  if (!readme) return null;
  const lines = readFileSync(join(dir, readme), "utf8").replace(/\r\n/g, "\n").split("\n");
  const start = lines.findIndex((line) => /^#{1,6}\s*licen[cs]es?\b/i.test(line.trim()));
  if (start < 0) return null;
  const level = lines[start].trim().match(/^#+/)[0].length;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) { const m = lines[i].trim().match(/^(#+)\s/); if (m && m[1].length <= level) { end = i; break; } }
  return { file: readme, text: lines.slice(start, end).join("\n").trim() };
}
const authorOf = (manifest) => typeof manifest.author === "string" ? manifest.author : manifest.author?.name ?? null;
const nameOfPath = (path) => path.slice(path.lastIndexOf("node_modules/") + "node_modules/".length);

/**
 * The notice a package carries when it has no licence file: for a platform binary, the notice of the package that installs it (the lockfile
 * names it under optionalDependencies); otherwise the README's licence section, and for an MIT package also the standard MIT text with the
 * copyright holder from its package.json author, clearly marked as supplied by this inventory.
 */
export function fallbackNotice(pkg, lock, root) {
  // Only a platform package is described through the package that installs it; any other package carries its own notice.
  const parent = pkg.platform ? Object.entries(lock.packages ?? {}).find(([key, entry]) => key.startsWith("node_modules/") && !entry.dev && entry.optionalDependencies && pkg.name in entry.optionalDependencies) : null;
  if (!parent && pkg.platform) return { source: "optional", text: `Optional package, installed only on the platforms that need it (it is not described from node_modules, so this file is the same on every operating system). Licence from the lockfile: ${pkg.licence ?? "none declared"}; its licence file ships inside the package.` };
  if (parent) {
    const parentName = nameOfPath(parent[0]), parentLicence = typeof parent[1].license === "string" ? parent[1].license : null;
    const same = Boolean(pkg.licence) && pkg.licence === parentLicence;
    return { source: "parent", parent: parentName, parentLicence, sameLicence: same,
      text: `Platform binary of ${parentName}, installed only on the systems that need it and described from the lockfile, so this file is the same on every operating system. Licence from the lockfile: ${pkg.licence ?? "none declared"}${same ? `, the same as ${parentName}, whose notice is in this file.` : `; ${parentName}'s is ${parentLicence ?? "not declared"}. Its own notice ships inside the package and is not in this file.`}` };
  }
  const dir = join(root, pkg.path);
  let manifest = {};
  try { manifest = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")); } catch { manifest = {}; }
  const section = readmeLicenceSection(dir);
  const author = authorOf(manifest);
  const parts = [];
  if (section) parts.push(`[${section.file}, licence section]`, section.text);
  if (licenceParts(pkg.licence).includes("MIT") && author) parts.push("[standard MIT licence text, supplied by this inventory; copyright holder from package.json author]", `Copyright (c) ${author}`, "", MIT_TEXT);
  if (!parts.length) return null;
  return { source: section ? "readme" : "standard", text: parts.join("\n") };
}

export function buildInventory(root) {
  const lockRaw = readFileSync(join(root, "package-lock.json"));
  const lock = JSON.parse(lockRaw.toString("utf8"));
  const packages = productionPackages(lock, root);
  // A package whose only licence files are those of libraries it vendors still needs its own notice.
  for (const pkg of packages) if ((pkg.installed || pkg.platform) && !pkg.notices.some((file) => !file.includes("/"))) pkg.fallback = fallbackNotice(pkg, lock, root);
  const served = publicFiles(root);
  const assets = publicAssets(root, served);
  const publicServed = publicSummary(served);
  const problems = [];
  for (const pkg of packages) {
    if (!pkg.installed && !pkg.platform) problems.push(`${pkg.name}@${pkg.version}: a production package that is not installed, so its notice could not be read`);
    if (!pkg.licence) problems.push(`${pkg.name}@${pkg.version}: no licence is declared`);
    else if (!licenceReviewed(pkg.licence)) problems.push(`${pkg.name}@${pkg.version}: licence "${pkg.licence}" is not in the reviewed list`);
    const fullTextCarried = pkg.notices.some((file) => !file.includes("/")) || Boolean(pkg.fallback && (pkg.fallback.source === "parent" || pkg.fallback.source === "optional" || (licenceParts(pkg.licence).includes("MIT") && (pkg.licence === "MIT" || pkg.notices.length > 0))));
    if (pkg.installed && !fullTextCarried && pkg.licence && !/^(0BSD|Unlicense|CC0-1\.0|WTFPL)$/.test(pkg.licence))
      problems.push(`${pkg.name}@${pkg.version}: ${pkg.licence} asks for its notice to be carried; the package has no licence file${pkg.fallback ? " (its README licence section is included)" : ""}`);
    if (pkg.fallback?.source === "parent" && !pkg.fallback.sameLicence)
      problems.push(`${pkg.name}@${pkg.version}: a platform package whose licence (${pkg.licence ?? "none declared"}) differs from ${pkg.fallback.parent}'s (${pkg.fallback.parentLicence ?? "none declared"}); its own notice ships inside the package and is not in this file`);
  }
  for (const asset of assets) if (!asset.notices.length && asset.id !== "ocr") problems.push(`${asset.dir}: no licence file beside the files`);
  for (const rule of publicServed.rules) if (rule.kind === "review") problems.push(`${rule.prefix}: ${rule.component} (${rule.files} ${rule.files === 1 ? "file" : "files"}): ${rule.reason}`);
  for (const path of publicServed.unaccounted) problems.push(`${path}: served from public/ and not accounted for (our own, a third-party group with its licence, or named for review)`);
  return { lockfileSha256: createHash("sha256").update(lockRaw).digest("hex"), packages, assets, publicServed, problems };
}

export function renderNotices(root, inventory) {
  const lines = ["X-Ray by Looplet: third-party software notices", "",
    "This file lists every third-party package and file the X-Ray web app ships, with its version and licence, followed by the licence and",
    "notice texts those packages carry. It is generated from package-lock.json, node_modules and the files in public/ by scripts/licence-inventory.mjs.",
    `package-lock.json SHA-256: ${inventory.lockfileSha256}`, "",
    `Packages: ${inventory.packages.length} production packages, of which ${inventory.packages.filter((p) => p.platform).length} are optional platform packages described from the lockfile (each operating system installs its own).`, ""];
  if (inventory.problems.length) { lines.push("Needs review:"); for (const problem of inventory.problems) lines.push("- " + problem); lines.push(""); }
  lines.push("== Inventory ==");
  for (const pkg of inventory.packages) lines.push(`${pkg.name} ${pkg.version ?? "?"} | ${pkg.licence ?? "no licence declared"}${pkg.platform ? " | optional platform package" : pkg.installed ? "" : " | NOT INSTALLED"}`);
  for (const asset of inventory.assets) lines.push(`${asset.dir} | ${asset.component} | ${asset.licence} | ${asset.files.length} files`);
  lines.push("", "== Licence and notice texts ==");
  for (const pkg of inventory.packages) {
    if (!pkg.notices.length && !pkg.fallback) continue;
    lines.push("", `---- ${pkg.name} ${pkg.version ?? ""} (${pkg.licence ?? "no licence declared"})`);
    for (const file of pkg.notices) {
      lines.push(`[${file}]`);
      lines.push(readFileSync(join(root, pkg.path, file), "utf8").replace(/\r\n/g, "\n").trimEnd());
    }
    if (pkg.fallback) lines.push(pkg.fallback.text.trimEnd());
  }
  for (const asset of inventory.assets) {
    lines.push("", `---- ${asset.dir}: ${asset.component} (${asset.licence})`);
    for (const file of asset.notices) { lines.push(`[${file}]`); lines.push(readFileSync(join(root, file), "utf8").replace(/\r\n/g, "\n").trimEnd()); }
  }
  const kindLabel = { own: "made for X-Ray", "third-party": "third-party, licence and notices above", review: "needs review (see the top of this file)" };
  lines.push("", "== Files served from public/ ==");
  for (const rule of inventory.publicServed.rules) lines.push(`${rule.prefix} | ${kindLabel[rule.kind]} | ${rule.files} ${rule.files === 1 ? "file" : "files"}`);
  for (const path of inventory.publicServed.unaccounted) lines.push(`${path} | NOT ACCOUNTED FOR`);
  lines.push("", "== Not in this web inventory ==",
    "The desktop (Tauri) build also ships Rust crates listed in src-tauri/Cargo.lock and a bundled CAD engine for DWG exchange; their notices are not part of this file.",
    "Fonts loaded from Google Fonts at run time are served by Google and are not shipped with the app.", "");
  return lines.join("\n");
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const inventory = buildInventory(root);
  const text = renderNotices(root, inventory);
  const json = JSON.stringify({ schema: "xray.third-party-inventory/v1", lockfileSha256: inventory.lockfileSha256,
    packages: inventory.packages.map(({ name, version, licence, installed, platform, notices, fallback }) => ({ name, version, licence, installed, platform, notices,
      ...(fallback ? { noticeFrom: fallback.source === "parent" ? "the package that installs it: " + fallback.parent : fallback.source === "readme" ? "README licence section" + (licence === "MIT" ? " and the standard MIT text" : "") : "the standard MIT text" } : {}) })),
    assets: inventory.assets.map(({ dir, component, licence, files, notices }) => ({ dir, component, licence, files: files.length, notices })),
    publicFiles: inventory.publicServed, problems: inventory.problems }, null, 2) + "\n";
  // The licence texts carry curly quotes and dashes. A development server sends .txt as text/plain with no charset, and a browser then
  // reads UTF-8 as Windows-1252; a byte order mark makes every browser read the file as UTF-8 whatever the content type says.
  const targets = [["public/third-party-notices.txt", "﻿" + text], ["public/third-party-inventory.json", json]];
  if (process.argv.includes("--check")) {
    const stale = targets.filter(([file, body]) => !existsSync(join(root, file)) || readFileSync(join(root, file), "utf8").replace(/\r\n/g, "\n") !== body);
    if (stale.length) { console.error("Third-party notices are not current: " + stale.map(([f]) => f).join(", ") + ". Run node scripts/licence-inventory.mjs."); process.exit(1); }
    console.log(`Third-party notices current: ${inventory.packages.length} packages, ${inventory.assets.length} asset groups, ${inventory.problems.length} needing review.`);
  } else {
    for (const [file, body] of targets) writeFileSync(join(root, file), body);
    console.log(`Wrote ${targets.map(([f]) => f).join(" and ")}: ${inventory.packages.length} packages, ${inventory.assets.length} asset groups, ${inventory.problems.length} needing review.`);
    for (const problem of inventory.problems) console.log("  needs review: " + problem);
  }
}
