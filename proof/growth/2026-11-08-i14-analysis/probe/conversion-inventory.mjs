// I-14 analysis (2026-11-08): the register's owner question asks whether the CSV, XLSX, JSON, SVG and PNG exports of the other lanes count as "conversions". To answer with facts, this lists every place in the
// app's own source (src/, tests and fixtures left out) that hands a file to the person, what file type it writes, and whether the file that holds it also shows a conversion report to the person (it imports or
// calls one of the report modules). A download is the line that names the file the person receives: an anchor's download assignment, a download attribute, or a call of saveDownload (its own definition is not a
// call). A call site is a line, not a button: one helper can serve several buttons (the CAD exchange footer's one download helper serves DXF, IFC, GeoJSON and LandXML), so the counts below are of places in the
// code, an upper bound on nothing and a lower bound on buttons. An object URL on its own is listed apart: it is also how a preview, a pdf reader or an audio clip is made. The scan reads text only; the report
// flag is "this file mentions a report module", an upper bound for the file (it can mention one and still leave one of its downloads without a report), so the lines are printed for judging by eye.
//
//   node proof/growth/2026-11-08-i14-analysis/probe/conversion-inventory.mjs      (from the repository root)    writes conversion-inventory.out.txt next to this file
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..", "..", "..");
const src = join(root, "src");
const out = [];
const say = (t = "") => { out.push(t); console.log(t); };

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const p = join(dir, e.name);
  if (e.isDirectory()) return e.name === "node_modules" ? [] : walk(p);
  return /\.(ts|tsx|mjs|js)$/.test(e.name) && !/\.(test|spec|fixture)\./.test(e.name) ? [p] : [];
});
const files = walk(src);

const SINKS = [
  ["saveDownload", /(?<!function\s)\bsaveDownload\s*\(/],
  ["anchor.download", /\.download\s*=\s*[^=]/],
  ["download attribute", /\bdownload\s*=\s*[{"'`]/],
  ["object URL", /\bURL\.createObjectURL\s*\(/],
];
const HOOKS = /\b(ConversionReportDetails|ExchangeReportDetails|lossSummary|conversionReport|geoJsonReport|bcfReport|dxfReport|ifcReport|pdfReport)\b/;
const TYPES = /\.(csv|xlsx|xls|json|jsonl|pdf|png|jpe?g|svg|dxf|dwg|ifc|zip|bcf|xml|geojson|txt|html|md|gltf|glb|obj|stl|las|e57)\b|text\/csv|application\/pdf|image\/png|image\/svg|application\/json|model\/gltf/gi;

const rows = [];
for (const file of files) {
  const text = readFileSync(file, "utf8");
  const lines = text.split(/\r?\n/);
  const hooked = HOOKS.test(text.replace(/\/\/.*$/gm, ""));
  lines.forEach((line, i) => {
    for (const [name, re] of SINKS) {
      if (!re.test(line) || /^\s*(\/\/|\*)/.test(line)) continue;
      const near = lines.slice(Math.max(0, i - 4), i + 5).join(" ");
      const types = [...new Set([...near.matchAll(TYPES)].map((m) => m[0].toLowerCase().replace(/^\./, "")))];
      rows.push({ file: relative(root, file).replaceAll("\\", "/"), line: i + 1, sink: name, types, hooked, text: line.trim().slice(0, 110) });
      break;
    }
  });
}
const downloads = rows.filter((r) => r.sink !== "object URL");
// An object URL within a few lines of a download is that download's own first line; any other is a preview, a reader or an audio clip.
const strayUrls = rows.filter((r) => r.sink === "object URL" && !downloads.some((d) => d.file === r.file && Math.abs(d.line - r.line) <= 8));

const lane = (f) => {
  const p = f.split("/");
  if (p[1] === "studio" && p[2] === "industries") return p.length > 4 ? `studio/industries/${p[3]}` : "studio/industries (top-level file)";
  if (p[1] === "studio" && p.length > 3) return `studio/${p[2]}`;
  return "studio (top-level files)";
};
const byFile = new Map();
for (const r of downloads) { if (!byFile.has(r.file)) byFile.set(r.file, []); byFile.get(r.file).push(r); }

say("I-14 analysis: where the app hands a file to the person, and which of those files also show a conversion report");
say(`Scanned ${files.length} source files under src/ (tests, specs and fixtures left out). Found ${downloads.length} download lines in ${byFile.size} files, and ${strayUrls.length} other object URLs with no download beside them (previews, readers, audio).`);
say();
say("file : download lines : file types seen near them : does the file mention a conversion-report module");
const lanes = new Map();
for (const [file, list] of [...byFile.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
  const types = [...new Set(list.flatMap((r) => r.types))].sort().join(",") || "(none seen near the line: the name is built elsewhere)";
  say(`${file} : ${list.length} : ${types} : ${list[0].hooked ? "REPORT MODULE MENTIONED" : "no report module"}`);
  const l = lane(file);
  const t = lanes.get(l) ?? { files: 0, sites: 0, hookedFiles: 0, hookedSites: 0 };
  t.files++; t.sites += list.length; if (list[0].hooked) { t.hookedFiles++; t.hookedSites += list.length; }
  lanes.set(l, t);
}
say();
say("By lane (folder): files with a download : download lines : files that mention a report module : download lines in those files");
for (const [l, t] of [...lanes.entries()].sort((a, b) => b[1].sites - a[1].sites)) say(`${l.padEnd(38)} ${String(t.files).padStart(3)} ${String(t.sites).padStart(4)} ${String(t.hookedFiles).padStart(4)} ${String(t.hookedSites).padStart(4)}`);
const all = [...lanes.values()].reduce((a, t) => ({ files: a.files + t.files, sites: a.sites + t.sites, hookedFiles: a.hookedFiles + t.hookedFiles, hookedSites: a.hookedSites + t.hookedSites }), { files: 0, sites: 0, hookedFiles: 0, hookedSites: 0 });
say(`${"ALL".padEnd(38)} ${String(all.files).padStart(3)} ${String(all.sites).padStart(4)} ${String(all.hookedFiles).padStart(4)} ${String(all.hookedSites).padStart(4)}`);
say();
say("Every download line (file:line kind : types near it : the line):");
for (const r of downloads.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line)) say(`${r.file}:${r.line} ${r.sink} : ${r.types.join(",") || "-"} : ${r.text}`);
say();
say("Object URLs with no download line beside them (not counted above):");
for (const r of strayUrls.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line)) say(`${r.file}:${r.line} : ${r.text}`);
writeFileSync(join(here, "conversion-inventory.out.txt"), out.join("\n").replace(/[^\x00-\x7e\n]/g, "?") + "\n", "ascii");
