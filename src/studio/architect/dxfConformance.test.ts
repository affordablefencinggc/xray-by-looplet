import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { demonstration, validateProject } from "./model.ts";
import { addPolyline, addSpline } from "./draftingCurves.ts";
import { defineBlock, setBlockAttribute } from "./blocks.ts";
import { addLocalOrigin, setProjectOrigin } from "./coordinateSystems.ts";
import { addLayer, moveToLayer, setLayerLocked, setLayerVisible } from "./drawingLayers.ts";
import { ARCH_DXF_LAYERS, exportDxf, exportDxfFallback, importDxf } from "./exchange.ts";
import { generateArchitectDxfWithEzdxf } from "../../lib/architectDxf.server.ts";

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
  const rows = dxf.replace(/\r/g, "").split("\n");
  const start = rows.findIndex((row, i) => row.trim() === "ENTITIES" && rows[i - 1]?.trim() === "2");
  const out: { type: string; subclasses: string[]; layer?: string; handle?: string; owner?: string }[] = [];
  for (let i = start + 1; i + 1 < rows.length; i += 2) {
    const code = rows[i]!.trim();
    const val = rows[i + 1]!.trim();
    if (code === "0" && val === "ENDSEC") break;
    if (code === "0") out.push({ type: val, subclasses: [] });
    else if (out.length) {
      if (code === "100") out.at(-1)!.subclasses.push(val);
      else if (code === "8") out.at(-1)!.layer = val;
      else if (code === "5") out.at(-1)!.handle = val;
      else if (code === "330") out.at(-1)!.owner = val;
    }
  }
  return out;
}

function runEzdxfAudit(dxf: string) {
  const script = [
    "import sys, io, json, ezdxf",
    "doc = ezdxf.read(io.StringIO(sys.stdin.read()))",
    "aud = doc.audit()",
    "print(json.dumps({",
    "  'errors': [e.message for e in aud.errors],",
    "  'fixes': [f.message for f in aud.fixes],",
    "  'layers': sorted([l.dxf.name for l in doc.layers]),",
    "  'blocks': sorted([b.name for b in doc.blocks]),",
    "  'entityLayers': sorted({e.dxf.layer for e in doc.modelspace()}),",
    "}))",
  ].join("\n");
  const res = spawnSync(process.env.XRAY_PYTHON_EXECUTABLE || "python", ["-c", script], {
    input: dxf,
    encoding: "utf8",
  });
  assert.equal(res.status, 0, `ezdxf failed: ${res.stderr}`);
  return JSON.parse(res.stdout) as {
    errors: string[];
    fixes: string[];
    layers: string[];
    blocks: string[];
    entityLayers: string[];
  };
}

function richProject() {
  let p = demonstration("dxf-conformance-rich");
  const lvl = p.levels[0]!.id;
  const layerA = addLayer(p, "Existing");
  p = validateProject(layerA.draft);
  p = validateProject(setLayerVisible(p, layerA.layerId, false));
  const layerB = addLayer(p, "Proposed");
  p = validateProject(layerB.draft);
  p = validateProject(setLayerLocked(p, layerB.layerId, true));
  p = validateProject(addPolyline(p, lvl, [[200, 200], [1200, 200], [1200, 900]], true, () => "pl-1").draft);
  p = validateProject(addSpline(p, lvl, [[300, 300], [600, 800], [900, 100], [1400, 600]], 0.25, () => "sp-1").draft);
  p = validateProject({ ...p, lines: [...p.lines, { id: "l-blk", revision: 1, levelId: lvl, a: [0, 0], b: [400, 0] }] });
  const blk = defineBlock(p, { name: "NoteTag", ids: ["l-blk"], base: [0, 0], attributes: [{ tag: "ID", defaultValue: "1" }] }, () => "blk-1");
  p = setBlockAttribute(blk.project, blk.instanceId!, "ID", "T1");
  p = validateProject(moveToLayer(p, ["pl-1"], layerA.layerId));
  p = validateProject(setProjectOrigin(p, { easting: 500000, northing: 6900000, height: 12 }));
  p = validateProject(addLocalOrigin(p, "SiteGrid", 1000, 2000, 30).draft);
  return p;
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

test("#92: both server ezdxf and pure-TS fallback emit all 7 AutoCAD tables, model/paper blocks, valid handles, distinct layers, and pass ezdxf audit with 0 errors and 0 fixes", async () => {
  const demo = demonstration("dxf-92-demo");
  const rich = richProject();

  for (const [label, project] of [["demo", demo], ["rich", rich]] as const) {
    const fallbackDxf = await exportDxfFallback(project);
    const serverResult = await generateArchitectDxfWithEzdxf(project);
    assert.equal(serverResult.auditErrors, 0);
    assert.equal(serverResult.auditFixes, 0);

    for (const [pathKind, dxf] of [["fallback", fallbackDxf], ["server", serverResult.dxf]] as const) {
      for (const tableName of ["BLOCK_RECORD", "VPORT", "STYLE", "APPID", "DIMSTYLE", "LTYPE", "LAYER"]) {
        assert.match(dxf, new RegExp(`(?:^|\\n)\\s*2\\n${tableName}\\n`), `${label}/${pathKind} has ${tableName} table`);
      }

      const list = entities(dxf);
      assert.ok(list.length > 0);
      const handles = list.map((e) => e.handle);
      assert.ok(handles.every((h) => typeof h === "string" && /^[0-9A-F]+$/i.test(h)), `${label}/${pathKind} entities have hex handles`);
      assert.equal(new Set(handles).size, handles.length, `${label}/${pathKind} entity handles are unique`);
      assert.ok(list.every((e) => typeof e.owner === "string" && /^[0-9A-F]+$/i.test(e.owner)), `${label}/${pathKind} entities have owner handles`);

      const audit = runEzdxfAudit(dxf);
      assert.deepEqual(audit.errors, [], `${label}/${pathKind} ezdxf audit errors`);
      assert.deepEqual(audit.fixes, [], `${label}/${pathKind} ezdxf audit fixes`);
      assert.ok(audit.blocks.includes("*Model_Space") && audit.blocks.includes("*Paper_Space"), `${label}/${pathKind} has model & paper space blocks`);
      for (const archLayer of ARCH_DXF_LAYERS) {
        assert.ok(audit.layers.includes(archLayer), `${label}/${pathKind} defines layer ${archLayer}`);
        assert.ok(audit.entityLayers.includes(archLayer), `${label}/${pathKind} uses layer ${archLayer}`);
      }

      const back = await importDxf(dxf, project.id);
      assert.equal(back.parametric, true, `${label}/${pathKind} round-trips parametrically`);
      assert.equal(back.project.walls.length, project.walls.length);

      // Simulate external CAD edit by inserting a LINE into ENTITIES near the project origin
      const shiftX = project.coordinateSystems?.project ? project.coordinateSystems.project.easting * 1000 : 0;
      const shiftY = project.coordinateSystems?.project ? project.coordinateSystems.project.northing * 1000 : 0;
      const edited = dxf.replace(
        /(\s*2\nENTITIES\n)/,
        `$10\nLINE\n8\nA-WALL\n10\n${shiftX + 100}\n20\n${shiftY - 100}\n11\n${shiftX + 300}\n21\n${shiftY - 100}\n`,
      );
      const editedBack = await importDxf(edited, "edited-job");
      assert.equal(editedBack.parametric, false, `${label}/${pathKind} edited in CAD falls back to geometry import`);
      assert.ok(editedBack.project.lines.length > 0);
    }
  }
});
