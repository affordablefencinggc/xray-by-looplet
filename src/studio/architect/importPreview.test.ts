// I-13: a CAD import shows what it would bring before anything is replaced, and cancelling leaves the design as it was.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { demonstration } from "./model.ts";
import { exportDxf, importDxf } from "./exchange.ts";
import { importPreview } from "./importPreview.ts";

function curveDesign(id: string) {
  const p = demonstration(id), levelId = p.levels[0]!.id;
  p.polylines = [{ id: "preview-poly", revision: 1, levelId, points: [[12000, 0], [14000, 0], [14000, 2000]], closed: true }];
  p.splines = [{ id: "preview-spline", revision: 1, levelId, controlPoints: [[16000, 0], [17000, 2000], [18000, 2000], [19000, 0]], tolerance: 0.25 }];
  return p;
}

test("CAD preview counts actual curve objects in an unchanged design and in edited DXF geometry", async () => {
  const current = curveDesign("preview-current"), source = curveDesign("preview-source");
  const dxf = await exportDxf(source);
  for (const edited of [false, true]) {
    const text = edited ? dxf.replace("2\nENTITIES\n", "2\nENTITIES\n0\nLINE\n8\n0\n10\n0\n20\n0\n11\n1\n21\n0\n") : dxf;
    const candidate = await importDxf(text, current.id);
    assert.equal(candidate.parametric, !edited);
    assert.equal(candidate.project.polylines?.length, 1);
    assert.equal(candidate.project.splines?.length, 1);
    const before = JSON.stringify({ current, candidate });
    const preview = importPreview(candidate, current, "DXF");
    for (const [label, text] of [["polylines", "1 polyline"], ["splines", "1 spline"]]) {
      assert.deepEqual(preview.holds.find((h) => h.label === label), { label, count: 1, text });
    }
    for (const object of [...candidate.project.polylines!, ...candidate.project.splines!]) {
      assert.ok(preview.items.some((item) => item.id === object.id), `${object.id} is drawn before confirm`);
    }
    assert.ok(preview.extent && preview.extent.max[0] >= 19000, "extent includes the curve objects");
    assert.match(preview.replaces, /2 drafted elements/);
    assert.equal(JSON.stringify({ current, candidate }), before, "preview does not mutate either design");
  }
});

test("curve preview counts objects rather than segments and uses plural words", async () => {
  const p = curveDesign("preview-plural");
  p.polylines!.push({ ...p.polylines![0]!, id: "preview-poly-2" });
  p.splines!.push({ ...p.splines![0]!, id: "preview-spline-2" });
  const preview = importPreview({ project: p, warnings: [], parametric: true }, p, "DXF");
  assert.equal(preview.holds.find((h) => h.label === "polylines")?.text, "2 polylines");
  assert.equal(preview.holds.find((h) => h.label === "splines")?.text, "2 splines");
});

/** A synthetic external DXF in millimetres: a 6000 x 4000 outline of four lines, one circle, one arc, and a TEXT and a POINT that are not reference geometry. */
export const SYNTHETIC_DXF = [
  "0", "SECTION", "2", "HEADER", "9", "$INSUNITS", "70", "4", "0", "ENDSEC",
  "0", "SECTION", "2", "ENTITIES",
  ...[[0, 0, 6000, 0], [6000, 0, 6000, 4000], [6000, 4000, 0, 4000], [0, 4000, 0, 0]].flatMap(([x1, y1, x2, y2]) => ["0", "LINE", "8", "OUTLINE", "10", String(x1), "20", String(y1), "30", "0", "11", String(x2), "21", String(y2), "31", "0"]),
  "0", "CIRCLE", "8", "FIXTURES", "10", "1500", "20", "2000", "30", "0", "40", "400",
  "0", "ARC", "8", "FIXTURES", "10", "4500", "20", "2000", "30", "0", "40", "800", "50", "0", "51", "90",
  "0", "TEXT", "8", "NOTES", "10", "100", "20", "100", "30", "0", "40", "250", "1", "SYNTHETIC SHED",
  "0", "POINT", "8", "NOTES", "10", "3000", "20", "2000", "30", "0",
  "0", "ENDSEC", "0", "EOF", "",
].join("\n");

test("an external DXF is previewed as reference geometry: what it holds, its extent, what was skipped and what it replaces", async () => {
  const current = demonstration("i13-current");
  const candidate = await importDxf(SYNTHETIC_DXF, current.id);
  const preview = importPreview(candidate, current, "DXF");
  assert.equal(preview.kind, "reference");
  assert.deepEqual(preview.holds.map((h) => [h.label, h.count]), [["lines", 4], ["circles", 1], ["arcs", 1]]);
  assert.deepEqual([preview.extent?.widthMm, preview.extent?.heightMm], [6000, 4000], "the outline is 6000 x 4000 mm; the circle and arc lie inside it");
  assert.ok(preview.skipped.some((s) => /^TEXT entities .* skipped\.$/.test(s)) && preview.skipped.some((s) => /^POINT entities .* skipped\.$/.test(s)), "skipped: " + preview.skipped.join(" | "));
  assert.equal(preview.replaces, "It replaces the current design (5 walls, 3 openings, 1 slab, 1 roof). Undo remains available.");
  assert.equal(preview.items.length, 6, "only what the file brought is drawn: no default section line or grid");
  assert.ok(preview.items.every((i) => i.role === "drawn"));
});

test("an unchanged X-Ray DXF is previewed as the design it restores", async () => {
  const source = demonstration("i13-source"), current = demonstration("i13-current");
  current.walls = current.walls.slice(0, 2); current.openings = current.openings.filter((o) => current.walls.some((w) => w.id === o.wallId));
  const candidate = await importDxf(await exportDxf(source), current.id);
  const preview = importPreview(candidate, current, "DXF");
  assert.equal(preview.kind, "design");
  assert.deepEqual(Object.fromEntries(preview.holds.map((h) => [h.label, h.count])), { levels: 1, walls: 5, "doors and windows": 3, slabs: 1, roofs: 1, "room tags": 2, dimensions: 4 });
  assert.equal(preview.skipped.length, 0);
  assert.match(preview.replaces, /^It replaces the current design \(2 walls, 1 opening, 1 slab, 1 roof\)\./);
  assert.ok(preview.extent && preview.extent.widthMm >= 9000 && preview.extent.heightMm >= 6000, "the 9000 x 6000 plan with its dimensions and grids");
});

test("previewing changes nothing: the current design and the candidate are left as they were", async () => {
  const current = demonstration("i13-current"), before = JSON.stringify(current);
  const candidate = await importDxf(SYNTHETIC_DXF, current.id), candidateBefore = JSON.stringify(candidate);
  importPreview(candidate, current, "DXF");
  assert.equal(JSON.stringify(current), before);
  assert.equal(JSON.stringify(candidate), candidateBefore);
});

test("the import confirmation carries the drawn preview, and the dialog shows it above the two choices", () => {
  const exchange = readFileSync(new URL("./ArchitectCadExchange.tsx", import.meta.url), "utf8");
  const dialog = readFileSync(new URL("./useDesignConfirmation.tsx", import.meta.url), "utf8");
  assert.match(exchange, /const preview = importPreview\(/);
  assert.match(exchange, /<ImportPreviewFigure preview=\{preview\} \/>/);
  assert.match(exchange, /confirm: \(message: string, detail\?: ReactNode\) => Promise<boolean>;/);
  assert.match(dialog, /const confirmDesign = \(text: string, detail\?: ReactNode\) =>/);
  assert.match(dialog, /<p>\{message\.text\}<\/p>\s*\{message\.detail\}/);
});

test("after an import is confirmed the CAD footer is usable again: its busy state is cleared by identity, not only while the revision is unchanged", () => {
  // The import itself changes the design revision, so a clear that required the starting revision never ran and the footer stayed "Converting CAD..." with every export disabled.
  const exchange = readFileSync(new URL("./ArchitectCadExchange.tsx", import.meta.url), "utf8");
  assert.match(exchange, /if \(mounted\.current\) setBusyOperation\(\(current\) => \(current === scope \? null : current\)\);/);
  assert.doesNotMatch(exchange, /if \(operationIsCurrent\(scope\)\) setBusyOperation\(null\);/);
});

test("the preview counts read as words: one circle, two lines", async () => {
  const current = demonstration("i13-current");
  const preview = importPreview(await importDxf(SYNTHETIC_DXF, current.id), current, "DXF");
  assert.deepEqual(preview.holds.map((h) => h.text), ["4 lines", "1 circle", "1 arc"]);
  const own = importPreview(await importDxf(await exportDxf(demonstration("x")), current.id), current, "DXF");
  assert.deepEqual(own.holds.map((h) => h.text), ["1 level", "5 walls", "3 doors and windows", "1 slab", "1 roof", "2 room tags", "4 dimensions"]);
});

test("the confirmation sentence does not repeat the counts or the skipped list; the preview lists what the file could not bring, not what the DWG conversion reported", () => {
  const exchange = readFileSync(new URL("./ArchitectCadExchange.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(exchange, /" circles and "/);
  assert.match(exchange, /const fileWarnings = \[\.\.\.result\.warnings\];/);
  assert.match(exchange, /importPreview\(\{ \.\.\.result, warnings: fileWarnings \}, snapshot, isDwg \? "DWG" : "DXF"\)/);
});

test("the extent covers a circle's full diameter, not only its centre", async () => {
  const current = demonstration("i13-current");
  const circleOnly = ["0", "SECTION", "2", "HEADER", "9", "$INSUNITS", "70", "4", "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES",
    "0", "CIRCLE", "8", "0", "10", "1000", "20", "1000", "30", "0", "40", "750", "0", "ENDSEC", "0", "EOF", ""].join("\n");
  const preview = importPreview(await importDxf(circleOnly, current.id), current, "DXF");
  assert.deepEqual([preview.extent?.widthMm, preview.extent?.heightMm], [1500, 1500]);
});


test("a design backup restore previews the incoming model and the current design before confirmation", async () => {
  const current = demonstration("i13-current"), incoming = demonstration("i13-backup");
  incoming.name = "Synthetic backup design"; incoming.revision = 7;
  const module = await import("./importPreview.ts") as unknown as { designBackupPreview?: (current: ReturnType<typeof demonstration>, incoming: ReturnType<typeof demonstration>) => {
    current: { name: string; revision: number; holds: { label: string; count: number; text: string }[] };
    incoming: { name: string; revision: number; holds: { label: string; count: number; text: string }[] };
    recovery: string;
    scope: string;
  } };
  assert.equal(typeof module.designBackupPreview, "function", "a restore must describe the backup before asking to replace the current design");
  if (!module.designBackupPreview) return;
  const preview = module.designBackupPreview(current, incoming);
  assert.equal(preview.incoming.name, "Synthetic backup design");
  assert.equal(preview.incoming.revision, 7);
  assert.equal(preview.incoming.holds.find((item) => item.label === "walls")?.count, incoming.walls.length);
  assert.equal(preview.current.name, current.name);
  assert.equal(preview.current.revision, current.revision);
  assert.equal(preview.current.holds.find((item) => item.label === "walls")?.count, current.walls.length);
  assert.match(preview.recovery, /recovery copy/i);
  assert.match(preview.scope, /architectural design record only/i);
  const workspace = readFileSync(new URL("./ArchitectWorkspace.tsx", import.meta.url), "utf8");
  assert.match(workspace, /designBackupPreview\(p, incoming\)/);
  assert.match(workspace, /data-design-backup-preview=/);
  assert.match(workspace, /const accepted = await confirmDesign\(/);
  assert.match(workspace, /confirmDesign\(\s*"Review the design backup before replacing the current design\.",\s*previewDetails/);
});
