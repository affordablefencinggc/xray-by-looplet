import { readFileSync } from "node:fs";
const before = JSON.parse(readFileSync(process.argv[2], "utf8")), after = JSON.parse(readFileSync(process.argv[3], "utf8"));
const strip = (r) => { const { seconds, ...rest } = r; return JSON.stringify(rest); };
console.log("before", before.results.length, "after", after.results.length);
let changed = 0;
before.results.forEach((r, i) => { if (strip(r) !== strip(after.results[i])) { changed++; console.log("CHANGED", i, r.name, "\n  before", strip(r), "\n  after ", strip(after.results[i])); } });
console.log("earlier plans compared:", before.results.length, "changed:", changed);
for (const r of after.results.slice(before.results.length)) console.log("NEW", r.name, "|", r.verdict, "walls", r.walls, "openings", r.openings, "doors", r.doors, "windows", r.windows, "unclassified", r.unclassifiedOpenings, "tags", JSON.stringify(r.tags && { found: r.tags.found, matched: r.tags.matched }));
