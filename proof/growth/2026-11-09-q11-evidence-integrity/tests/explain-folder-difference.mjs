// Q-11: explains, rather than assumes, why the same commit built in a second folder is not byte-identical to the first.
// Takes two built trees (.vercel/output of folder 1 and of folder 2), compares them file by file, and for every file that differs applies three textual replacements to the second
// tree's copy: its folder path -> the first folder's path; its content-hashed file name -> the first tree's file name (a name derived from the content, so it follows the path); nitro lazy-handler ids -> the first tree's (see below).
// If every differing file is then byte-identical to the first tree's, the folder path is the whole difference. Plain node, no dependencies.
//   node explain-folder-difference.mjs <tree 1> <folder 1 as written in the files> <tree 2> <folder 2 as written in the files>
//   e.g. node explain-folder-difference.mjs .vercel/output C:/repos/xray-engine-w-services /c/repos/xray-engine-w-q11d/.vercel/output C:/repos/xray-engine-w-q11d
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
const [treeA, folderA, treeB, folderB] = process.argv.slice(2);
if (!treeB) { console.error("usage: node explain-folder-difference.mjs <tree 1> <folder 1> <tree 2> <folder 2>"); process.exit(2); }
const walk = (root, dir = root, out = []) => { for (const e of readdirSync(dir, { withFileTypes: true })) { const p = join(dir, e.name); if (e.isDirectory()) walk(root, p, out); else out.push(p.slice(root.length + 1).split("\\").join("/")); } return out; };
const A = new Set(walk(treeA).filter((f) => !f.endsWith("nitro.json"))), B = new Set(walk(treeB).filter((f) => !f.endsWith("nitro.json")));
const bytes = (root, f) => readFileSync(join(root, f));
const onlyA = [...A].filter((f) => !B.has(f)), onlyB = [...B].filter((f) => !A.has(f));
const both = [...A].filter((f) => B.has(f));
const differ = both.filter((f) => !bytes(treeA, f).equals(bytes(treeB, f)));
// pair the renamed files: a file only in one tree whose name differs from a file in the other only by its content hash (the 8 characters before the extension)
const stem = (f) => f.replace(/-[A-Za-z0-9_-]{8}(?=\.[a-z]+$)/, "-@");
const pairs = onlyA.map((a) => ({ a, b: onlyB.find((b) => stem(b) === stem(a)) }));
const hashOf = (f) => /-([A-Za-z0-9_-]{8})\.[a-z]+$/.exec(f)?.[1];
const nameMap = new Map(pairs.filter((p) => p.b).map((p) => [hashOf(p.b), hashOf(p.a)]));
const unpaired = pairs.filter((p) => !p.b).map((p) => p.a);
// Third kind of difference, found by running this script: nitro names each lazily loaded server handler `_lazy_` + the first 6 characters of a hash of the handler's FILE PATH
// (node_modules/nitro/dist/_chunks/nitro.mjs line 808: `(h.lazy ? "_lazy_" : "_") + hash(h.handler)...slice(0, 6)`), so the identifier follows the folder path too. The ids are mapped by order of appearance.
const lazyIds = (s) => [...s.matchAll(/\b_lazy_[A-Za-z0-9]{6}\b/g)].map((m) => m[0]);
const lazyMaps = [];
const explainText = (text, aText) => {
  let t = text.split(folderB).join(folderA); for (const [from, to] of nameMap) t = t.split(from).join(to);
  const ids = lazyIds(t), want = lazyIds(aText);
  if (ids.length && ids.length === want.length) { let k = 0; t = t.replace(/\b_lazy_[A-Za-z0-9]{6}\b/g, (m) => { const w = want[k++]; if (w !== m) lazyMaps.push({ in2: m, in1: w }); return w; }); }
  return t;
};
const results = [];
for (const f of differ) { const aText = bytes(treeA, f).toString("utf8"); const t = explainText(bytes(treeB, f).toString("utf8"), aText); results.push({ file: f, kind: "changed in place", identicalAfterTheReplacements: Buffer.from(t, "utf8").equals(bytes(treeA, f)) }); }
for (const p of pairs.filter((p) => p.b)) { const aText = bytes(treeA, p.a).toString("utf8"); const t = explainText(bytes(treeB, p.b).toString("utf8"), aText); results.push({ file: p.a, renamedTo: p.b, kind: "renamed (content-hashed name)", identicalAfterTheReplacements: Buffer.from(t, "utf8").equals(bytes(treeA, p.a)) }); }
const report = {
  schema: "xray.q11-folder-difference/v1",
  folder1: folderA, folder2: folderB,
  filesInBoth: both.length, byteIdentical: both.length - differ.length, changedInPlace: differ.length, onlyInTree1: onlyA.length, onlyInTree2: onlyB.length,
  nameReplacements: Object.fromEntries(nameMap), nitroLazyHandlerIds: lazyMaps, unpairedOnlyInTree1: unpaired, results,
  conclusion: results.length > 0 && results.every((r) => r.identicalAfterTheReplacements) && unpaired.length === 0 && onlyB.length === pairs.filter((p) => p.b).length
    ? "Every difference disappears when the second folder's path is replaced by the first's (and the content-hashed names that follow from it). The folder path is the whole difference."
    : "Differences remain after the two replacements; see results.",
};
console.log(JSON.stringify(report, null, 2));
process.exit(report.conclusion.startsWith("Every") ? 0 : 1);
