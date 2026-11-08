// I-14 analysis (2026-11-08), the import side: "every conversion lists supported scope and detected losses" also covers a DXF coming IN. The register's first I-14 text says DXF import reports what it skipped,
// naming unsupported entity types and bulges. This probe feeds the importer (importDxf) one tiny hand-made DXF per entity type, three entities of one type in each, and prints what came in (the objects the
// project holds afterwards) and what the importer said (its warnings, verbatim). A type that adds nothing to the project and is named in no warning is a SILENT drop: the person is not told. A warning that names
// a type but not how many is a loss named without its count. The file is hand-written here, so no CAD application's habits are assumed; the parser the app uses is the app's own (dxf-parser), so a type it does
// not know never reaches the importer's own list and cannot be named by it unless the importer scans the text itself, which this shows.
//
//   run from the repository root:  node --experimental-strip-types --no-warnings proof/growth/2026-11-08-i14-analysis/probe/import-reports.ts      writes import-reports.out.txt next to this file
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { importDxf } from "../../../../src/studio/architect/exchange.ts";

const here = dirname(fileURLToPath(import.meta.url));
const lines: string[] = [];
const say = (t = "") => { const s = [...t].map((c) => (c.charCodeAt(0) > 126 ? "?" : c)).join(""); lines.push(s); console.log(s); };

type G = [number, string | number];
const pairs = (g: G[]) => g.flatMap(([c, v]) => [String(c), String(v)]).join("\n");
const ent = (type: string, g: G[]) => pairs([[0, type], [8, "0"], ...g]);
const pt = (x: number, y: number, a = 10): G[] => [[a, x], [a + 10, y], [a + 20, 0]];
const SPLINE: G[] = [[70, 8], [71, 3], [72, 8], [73, 4], [40, 0], [40, 0], [40, 0], [40, 0], [40, 1], [40, 1], [40, 1], [40, 1], ...pt(0, 0), ...pt(200, 300), ...pt(500, 300), ...pt(700, 0)];
// Three copies of each type, side by side.
const make = (type: string): string => {
  const at = (i: number) => i * 1000;
  const one = (i: number): string => {
    const x = at(i);
    switch (type) {
      case "LINE": return ent("LINE", [...pt(x, 0), ...pt(x + 800, 300, 11)]);
      case "CIRCLE": return ent("CIRCLE", [...pt(x, 0), [40, 250]]);
      case "ARC": return ent("ARC", [...pt(x, 0), [40, 250], [50, 0], [51, 90]]);
      case "LWPOLYLINE": return ent("LWPOLYLINE", [[90, 3], [70, 0], ...pt(x, 0).slice(0, 2), ...pt(x + 400, 300).slice(0, 2), ...pt(x + 800, 0).slice(0, 2)]);
      case "LWPOLYLINE (with a bulge)": return ent("LWPOLYLINE", [[90, 2], [70, 0], [10, x], [20, 0], [42, 0.5], [10, x + 800], [20, 0]]);
      case "POLYLINE": return [ent("POLYLINE", [[66, 1], [70, 0]]), ent("VERTEX", pt(x, 0)), ent("VERTEX", pt(x + 400, 300)), ent("VERTEX", pt(x + 800, 0)), pairs([[0, "SEQEND"], [8, "0"]])].join("\n");
      case "SPLINE": return ent("SPLINE", SPLINE.map(([c, v]) => (c === 10 ? [c, Number(v) + x] : [c, v]) as G));
      case "ELLIPSE": return ent("ELLIPSE", [...pt(x, 0), ...pt(400, 0, 11), [40, 0.5], [41, 0], [42, 6.283185]]);
      case "TEXT": return ent("TEXT", [...pt(x, 0), [40, 100], [1, `Text ${i + 1}`]]);
      case "MTEXT": return ent("MTEXT", [...pt(x, 0), [40, 100], [1, `Multi ${i + 1}`]]);
      case "POINT": return ent("POINT", pt(x, 0));
      case "SOLID": return ent("SOLID", [...pt(x, 0), ...pt(x + 300, 0, 11), ...pt(x, 300, 12), ...pt(x + 300, 300, 13)]);
      case "3DFACE": return ent("3DFACE", [...pt(x, 0), ...pt(x + 300, 0, 11), ...pt(x, 300, 12), ...pt(x + 300, 300, 13)]);
      case "DIMENSION": return ent("DIMENSION", [[2, `*D${i + 1}`], ...pt(x + 400, 500), ...pt(x + 400, 500, 11), [70, 0], ...pt(x, 0, 13), ...pt(x + 800, 0, 14)]);
      case "INSERT": return ent("INSERT", [[2, "B1"], ...pt(x, 0)]);
      case "HATCH": return ent("HATCH", [...pt(0, 0), [210, 0], [220, 0], [230, 1], [2, "SOLID"], [70, 1], [71, 0], [91, 1], [92, 1], [93, 4], ...pt(x, 0), ...pt(x + 300, 0, 11)]);
      case "LEADER": return ent("LEADER", [[3, "Standard"], [71, 1], [72, 0], [73, 3], [76, 2], ...pt(x, 0), ...pt(x + 300, 300)]);
      case "XLINE": return ent("XLINE", [...pt(x, 0), ...pt(1, 0, 11)]);
      case "RAY": return ent("RAY", [...pt(x, 0), ...pt(1, 0, 11)]);
      case "MLINE": return ent("MLINE", [[2, "STANDARD"], ...pt(x, 0)]);
      case "WIPEOUT": return ent("WIPEOUT", [...pt(x, 0)]);
      case "IMAGE": return ent("IMAGE", [...pt(x, 0)]);
      case "VIEWPORT": return ent("VIEWPORT", [...pt(x, 0)]);
      case "TOLERANCE": return ent("TOLERANCE", [...pt(x, 0)]);
      case "REGION": return ent("REGION", [[1, "region"]]);
      default: throw Error("no builder for " + type);
    }
  };
  const blocks = type === "INSERT" ? ["0", "SECTION", "2", "BLOCKS", ent("BLOCK", [[2, "B1"], [70, 0], ...pt(0, 0), [3, "B1"]]), ent("LINE", [...pt(0, 0), ...pt(300, 0, 11)]), pairs([[0, "ENDBLK"], [8, "0"]]), "0", "ENDSEC"].join("\n") : "";
  // One plain LINE far to the left rides along in every file but the LINE one, so that the importer has something it can use and goes ahead (a file of only unsupported types is refused outright, see the first run).
  const anchor = type === "LINE" ? "" : ent("LINE", [...pt(-5000, 0), ...pt(-4200, 0, 11)]);
  return ["0", "SECTION", "2", "HEADER", "9", "$ACADVER", "1", "AC1027", "9", "$INSUNITS", "70", "4", "0", "ENDSEC", ...(blocks ? [blocks] : []), "0", "SECTION", "2", "ENTITIES", ...(anchor ? [anchor] : []), [0, 1, 2].map(one).join("\n"), "0", "ENDSEC", "0", "EOF", ""].join("\n");
};

const TYPES = ["LINE", "CIRCLE", "ARC", "LWPOLYLINE", "LWPOLYLINE (with a bulge)", "POLYLINE", "SPLINE", "ELLIPSE", "TEXT", "MTEXT", "POINT", "SOLID", "3DFACE", "DIMENSION", "INSERT", "HATCH", "LEADER", "XLINE", "RAY", "MLINE", "WIPEOUT", "IMAGE", "VIEWPORT", "TOLERANCE", "REGION"];
const ABOUT_ALWAYS = /^External CAD vectors are references/;
say("I-14 analysis, import side: what DXF import brings in and what it tells the person, entity type by entity type (three of each, one tiny DXF per type, millimetres)");
say();
const silent: string[] = [], named: string[] = [], uncounted: string[] = [];
for (const type of TYPES) {
  let result: Awaited<ReturnType<typeof importDxf>>;
  try { result = await importDxf(make(type), "import-probe"); } catch (e) { say(`${type.padEnd(26)} import refused: ${(e as Error).message.slice(0, 160)}`); continue; }
  const p: any = result.project;
  const held = { lines: p.lines.length, circles: p.circles.length, arcs: p.arcs.length, polylines: p.polylines?.length ?? 0, splines: p.splines?.length ?? 0, notes: p.placedNotes?.length ?? 0, blocks: p.blockInstances?.length ?? 0, walls: p.walls.length };
  const anchorLines = type === "LINE" ? 0 : 1;
  const total = Object.values(held).reduce((a, n) => a + n, 0) - anchorLines;
  const warnings = [...result.warnings].filter((w) => !ABOUT_ALWAYS.test(w));
  const word = type.split(" ")[0];
  const names = warnings.filter((w) => new RegExp(`\\b${word}`, "i").test(w) || (type === "LWPOLYLINE (with a bulge)" && /bulge/i.test(w)));
  held.lines -= anchorLines;
  say(`${type.padEnd(26)} in the file: 3   brought in beyond the anchor line: ${total} (${Object.entries(held).filter(([, n]) => n).map(([k, n]) => `${n} ${k}`).join(", ") || "nothing"})`);
  for (const w of warnings) say(`      warning: ${w.slice(0, 230)}`);
  if (!warnings.length) say("      (no warning at all)");
  if (total === 0) { if (names.length) { named.push(type); if (!names.some((w) => /\b\d+\b/.test(w.replace(word, "")))) uncounted.push(type); } else silent.push(type); }
}
say();
say(`Types of which NOTHING came in (beyond the anchor line) and a warning names the type: ${named.join(", ") || "none"}.`);
say(`   of those, the warning gives no count: ${uncounted.join(", ") || "none"}.`);
say(`Types of which NOTHING came in and NO warning names the type (a silent drop): ${silent.join(", ") || "none"}.`);
writeFileSync(join(here, "import-reports.out.txt"), lines.join("\n") + "\n", "ascii");
