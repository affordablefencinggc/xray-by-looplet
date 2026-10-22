import { test } from "node:test";
import assert from "node:assert/strict";
import { demonstration } from "./model.ts";
import { exportDxf, importDxf } from "./exchange.ts";

// A strict CAD reader (ezdxf, AutoCAD) refuses an entity without its subclass markers. The I-01 proof found the
// exporter wrote none, so every entity must now carry AcDbEntity and its own AcDb subclass.
const SUBCLASSES: Record<string, string[]> = {
  LINE: ["AcDbLine"],
  LWPOLYLINE: ["AcDbPolyline"],
  CIRCLE: ["AcDbCircle"],
  ARC: ["AcDbCircle", "AcDbArc"],
  TEXT: ["AcDbText"],
};

function entities(dxf: string) {
  const rows = dxf.split("\n");
  const start = rows.findIndex((row, i) => row === "ENTITIES" && rows[i - 1] === "2");
  const out: { type: string; subclasses: string[] }[] = [];
  for (let i = start + 1; i + 1 < rows.length; i += 2) {
    if (rows[i] === "0" && rows[i + 1] === "ENDSEC") break;
    if (rows[i] === "0") out.push({ type: rows[i + 1], subclasses: [] });
    else if (rows[i] === "100") out.at(-1)!.subclasses.push(rows[i + 1]);
  }
  return out;
}

test("I-01: every exported DXF entity carries AcDbEntity and its own subclass, and the file still round-trips", async () => {
  const p = demonstration("job");
  const dxf = await exportDxf(p);
  const list = entities(dxf);
  assert.ok(list.length > 10, "the demonstration exports many entities");
  const seen = new Set<string>();
  for (const entity of list) {
    seen.add(entity.type);
    assert.ok(SUBCLASSES[entity.type], "only supported entity types are written: " + entity.type);
    assert.deepEqual(entity.subclasses, ["AcDbEntity", ...SUBCLASSES[entity.type]], entity.type + " subclass markers");
  }
  assert.ok(seen.has("LWPOLYLINE") && seen.has("TEXT"), "wall outlines and room text are exported");
  const back = await importDxf(dxf, "job");
  assert.equal(back.parametric, true, "an unmodified file restores the parametric design");
  assert.equal(back.project.walls.length, p.walls.length);
});
