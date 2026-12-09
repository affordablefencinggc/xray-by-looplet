import test from "node:test";
import assert from "node:assert/strict";
import { unzipSync } from "fflate";
import { demonstration, emptyProject, type ArchitectProject } from "./model.ts";
import { exportReferenceGeoJson } from "./geoJsonExchange.ts";
import { addBcfComment, createBcfIssue, exportBcf21, ifcComponentsForProject } from "./bcfExchange.ts";
import { bcfReport, exchangeLossSummary, geoJsonReport } from "./exchangeReports.ts";

/**
 * I-14: every conversion lists its supported scope and the losses it detects for the design on screen. conversionReport.ts does that for DXF, DWG, IFC and the sheet PDF;
 * this module does it for the GeoJSON reference-line export and the BCF 2.1 export. Each report is held against the file the exporter writes: what a report keeps is counted
 * in the file, and what it calls lost is absent from it.
 */
const decoder = new TextDecoder();
const ANCHOR = { longitude: 151.2, latitude: -33.86 };

function richDesign(): ArchitectProject {
  const p = demonstration("i14-geojson");
  const levelId = p.levels[0]!.id;
  p.lines.push({ id: "ref-1", revision: 1, levelId, a: [0, 0], b: [1000, 2000] }, { id: "ref-2", revision: 1, levelId, a: [1000, 2000], b: [-500, 250] });
  p.polylines = [{ id: "poly-1", revision: 1, levelId, points: [[0, 0], [1000, 0], [1000, 1000]], closed: false }];
  p.splines = [{ id: "spline-1", revision: 1, levelId, controlPoints: [[0, 1000], [1000, 2000], [2000, 2000], [3000, 1000]], tolerance: 0.25 }];
  p.circles = [{ id: "circle-1", revision: 1, levelId, center: [500, 500], radius: 300 }];
  return p;
}
const count = (report: { lost: { id: string; count: number | null }[] }, id: string) => report.lost.find((e) => e.id === id)?.count ?? 0;

test("GeoJSON report: what it keeps is the file's features, and what it calls lost is not in the file", () => {
  const p = richDesign();
  const file = exportReferenceGeoJson(p, ANCHOR), collection = JSON.parse(file);
  const report = geoJsonReport(p);
  assert.equal(report.format, "geojson");
  assert.equal(report.kept.find((e) => e.id === "lines")?.count, collection.features.length, "the kept reference lines are the file's features");
  assert.equal(collection.features.length, p.lines.length);
  assert.match(report.scope, /straight reference lines/);
  // each loss is counted from the design, and nothing of it is in the file
  assert.equal(count(report, "walls"), p.walls.length);
  assert.equal(count(report, "openings"), p.openings.length);
  assert.equal(count(report, "slabs"), p.slabs.length);
  assert.equal(count(report, "roofs"), p.roofs.length);
  assert.equal(count(report, "curves"), 2, "one polyline and one spline");
  assert.equal(count(report, "circles-arcs"), p.circles.length + p.arcs.length);
  assert.equal(count(report, "rooms"), p.roomTags.length);
  assert.equal(count(report, "dimensions"), p.dimensions.length + (p.freeDimensions?.length ?? 0));
  assert.equal(count(report, "grids"), p.grids.length);
  for (const id of [...p.walls.map((w) => w.id), ...p.slabs.map((s) => s.id), ...p.roofs.map((r) => r.id), "poly-1", "spline-1", "circle-1"]) assert.equal(file.includes(id), false, `${id} is not in the file`);
  assert.deepEqual([...new Set(collection.features.map((f: { properties: { xrayType: string } }) => f.properties.xrayType))], ["reference-line"], "the only feature type is the reference line");
  assert.match(exchangeLossSummary(report), /^GeoJSON export does not carry: .*\d+ walls?/);
});

test("GeoJSON report: a design that holds only reference lines is told no loss was detected", () => {
  const p = emptyProject("i14-lines-only"), levelId = p.levels[0]!.id;
  p.lines.push({ id: "ref-only", revision: 1, levelId, a: [0, 0], b: [1000, 0] });
  const report = geoJsonReport(p);
  assert.equal(report.kept.find((e) => e.id === "lines")?.count, 1);
  assert.deepEqual(report.lost, []);
  assert.match(exchangeLossSummary(report), /^GeoJSON export: no loss detected for this design\./);
});

test("GeoJSON report: lost items are listed only when the design has them", () => {
  const p = emptyProject("i14-no-walls"), levelId = p.levels[0]!.id;
  p.lines.push({ id: "ref-1", revision: 1, levelId, a: [0, 0], b: [1000, 0] });
  p.polylines = [{ id: "poly-1", revision: 1, levelId, points: [[0, 0], [1000, 0]], closed: false }];
  const ids = geoJsonReport(p).lost.map((e) => e.id);
  assert.deepEqual(ids, ["curves"], "no walls, so walls are not listed");
});

function designWithIssues() {
  const p = demonstration("i14-bcf");
  const parts = ifcComponentsForProject(p).filter((c) => c.elementId !== null);
  const first = createBcfIssue(p, { title: "Check wall", description: "Synthetic", createdBy: "X-Ray user", componentRefs: parts.slice(0, 2) });
  const second = createBcfIssue(p, { title: "Check slab", description: "Synthetic", createdBy: "X-Ray user", componentRefs: parts.slice(2, 3) });
  return { p, issues: [addBcfComment(first, { author: "X-Ray user", text: "A comment" }), second] };
}

test("BCF report: what it keeps is counted in the package, including snapshot.png beside each viewpoint", () => {
  const { p, issues } = designWithIssues();
  const files = unzipSync(exportBcf21(p, issues, []));
  const names = Object.keys(files);
  const report = bcfReport(p, issues);
  assert.equal(report.format, "bcf");
  const markups = names.filter((n) => /\/markup\.bcf$/.test(n));
  assert.equal(report.kept.find((e) => e.id === "topics")?.count, markups.length);
  const comments = markups.reduce((n, name) => n + (decoder.decode(files[name]).match(/<Comment /g) ?? []).length, 0);
  assert.equal(report.kept.find((e) => e.id === "comments")?.count, comments);
  const viewpoints = names.filter((n) => /\.bcfv$/.test(n));
  assert.ok(viewpoints.length >= 1);
  const views = issues.reduce((n, i) => n + i.viewpoints.length, 0);
  assert.equal(report.kept.find((e) => e.id === "viewpoints")?.count, views);
  const guids = new Set(viewpoints.flatMap((n) => [...decoder.decode(files[n]).matchAll(/IfcGuid="([^"]+)"/g)].map((m) => m[1])));
  assert.equal(report.kept.find((e) => e.id === "parts")?.count, guids.size, "the IFC part references are the GlobalIds in the viewpoints");
  // kept (#104): exportBcf21 writes snapshot.png beside each viewpoint
  assert.equal(names.some((n) => /\.(png|jpe?g)$/i.test(n)), true, "snapshot picture is in the package");
  assert.equal(report.kept.find((e) => e.id === "snapshots")?.count, views, "every viewpoint reports its snapshot picture");
  assert.match(exchangeLossSummary(report), /^BCF 2\.1 export: no loss detected for this design\./);
});

test("BCF report: a part removed from the design since the topic was made is named as a stale reference, and its GlobalId is still written", () => {
  const { p, issues } = designWithIssues();
  const wallIds = new Set(p.walls.map((w) => w.id)), removed = issues[0].componentRefs.find((r) => r.elementId !== null && wallIds.has(r.elementId))!;
  const later = structuredClone(p); later.walls = later.walls.filter((w) => w.id !== removed.elementId);
  assert.ok(later.walls.length < p.walls.length, "the fixture's first part is a wall that was removed");
  const report = bcfReport(later, issues);
  assert.equal(count(report, "stale-parts"), 1);
  const files = unzipSync(exportBcf21(later, issues, []));
  const text = Object.entries(files).filter(([n]) => /\.bcfv$/.test(n)).map(([, b]) => decoder.decode(b)).join("");
  assert.ok(text.includes(removed.ifcGuid), "the stored GlobalId is still written, although the part is no longer in the design");
  assert.equal(count(bcfReport(p, issues), "stale-parts"), 0, "with every part still present there is no stale reference to list");
});

test("the GeoJSON controls and the BCF panel show their report, and the BCF notice names the losses (pinned in the source)", async () => {
  const { readFileSync } = await import("node:fs");
  const geo = readFileSync(new URL("./GeoJsonExchangeControls.tsx", import.meta.url), "utf8");
  assert.match(geo, /<ExchangeReportDetails title="What GeoJSON export keeps and does not carry" reports=\{\[geoJsonReport\(project\)\]\} \/>/);
  const bcf = readFileSync(new URL("./BcfIssuesPanel.tsx", import.meta.url), "utf8");
  assert.match(bcf, /<ExchangeReportDetails title="What BCF export keeps and does not carry" reports=\{\[bcfReport\(project, store\.issues\)\]\} \/>/);
  assert.match(bcf, /setNotice\("Exported a BCF 2\.1 package\. [^"]*" \+ exchangeLossSummary\(bcfReport\(project, store\.issues\)\)\)/);
});
