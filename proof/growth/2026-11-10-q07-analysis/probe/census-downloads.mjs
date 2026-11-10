// Q-07 analysis (2026-11-10): which downloads does the app make, and which of them are written to the export log (exportLog.ts)? Static: reads src/**/*.ts and *.tsx (no tests), no browser.
// A "download site" is a line that starts a file download: an anchor given a .download name, saveDownload(, downloadBlob(, downloadText(, downloadWorkbook(, download( called with a file name, or URL.createObjectURL( (a file or an image object URL).
// For each file: the number of sites, whether it imports/calls logExport, the logExport kinds it names, and for each site the nearest quoted file name within 4 lines (the file the person gets).
// Usage: node census-downloads.mjs > census-downloads.out.txt     (also writes census-downloads.json beside this file, ASCII)
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
const here = import.meta.dirname;
const repo = join(here, "..", "..", "..", "..");
const walk = (dir) => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? (n === "node_modules" ? [] : walk(p)) : [p]; });
const files = walk(join(repo, "src")).filter((p) => /\.(ts|tsx)$/.test(p) && !/\.test\.(ts|tsx)$/.test(p) && !/\.scope\.test\./.test(p));
const SITE = /\.download\s*=|saveDownload\(|downloadBlob\(|downloadText\(|downloadWorkbook\(|\bdownload\(|URL\.createObjectURL\(/;
const NAME = /["'`]([A-Za-z0-9_.${}\- ]+\.(?:csv|xlsx|json|pdf|dxf|dwg|ifc|geojson|landxml|xml|html|txt|png|jpg|jpeg|webm|wav|md|zip|bcf|bcfzip|ics|svg|glb|gltf|obj|stl))["'`]/;
const out = [];
for (const path of files) {
  const lines = readFileSync(path, "utf8").split("\n");
  const sites = [];
  lines.forEach((line, i) => {
    if (!SITE.test(line) || /^\s*(\/\/|\*)/.test(line)) return;
    const near = lines.slice(Math.max(0, i - 4), i + 5).join(" ");
    const m = near.match(NAME);
    sites.push({ line: i + 1, file: m ? m[1] : null });
  });
  if (!sites.length) continue;
  const text = lines.join("\n");
  const logs = [...text.matchAll(/logExport\(\s*(?:kind|["']([a-z-]+)["'])/g)].map((m) => m[1] ?? "(a kind passed in)");
  out.push({ file: relative(repo, path).split("\\").join("/"), sites: sites.length, logs: logs.length > 0, kinds: [...new Set(logs)], named: [...new Set(sites.map((s) => s.file).filter(Boolean))], unnamedSites: sites.filter((s) => !s.file).length });
}
out.sort((a, b) => Number(b.logs) - Number(a.logs) || a.file.localeCompare(b.file));
const logged = out.filter((o) => o.logs), unlogged = out.filter((o) => !o.logs);
console.log(`Files with a download site: ${out.length}. Of them ${logged.length} call logExport and ${unlogged.length} do not.`);
console.log(`Download sites: ${out.reduce((a, o) => a + o.sites, 0)} in all; ${logged.reduce((a, o) => a + o.sites, 0)} in files that log, ${unlogged.reduce((a, o) => a + o.sites, 0)} in files that do not.`);
console.log("\n== files that call logExport (kinds named in the call; a file may also hold sites it does not log)");
for (const o of logged) console.log(`  ${o.file.padEnd(62)} sites ${String(o.sites).padStart(2)}  kinds: ${o.kinds.join(", ")}  files: ${o.named.join(", ") || "-"}`);
console.log("\n== files with a download site and no logExport");
for (const o of unlogged) console.log(`  ${o.file.padEnd(62)} sites ${String(o.sites).padStart(2)}  files: ${o.named.join(", ") || "(no literal name near the site)"}`);
writeFileSync(join(here, "census-downloads.json"), JSON.stringify({ schema: "xray.q07.census-downloads/v1", files: out }, null, 2) + "\n", "ascii");
