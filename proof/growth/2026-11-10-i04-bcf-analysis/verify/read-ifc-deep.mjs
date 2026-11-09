// Independent DEEP reader for an IFC file: web-ifc (a third-party IFC engine), not the app's exporter. Beyond counts it reads the geometry the engine MESHES (axis-aligned box of each element, in millimetres, in the design frame x = east, y = design y,
// z = up), the attributes (name, tag, object type, predefined type, overall height and width), the relationships (aggregates, containment, voids, fills, material layer sets) and the global ids.
// web-ifc returns metres with Y up and Z = design y (the file negates design y), so the design frame is (X, Z, Y) x 1000.
//   node read-ifc-deep.mjs <file.ifc>      prints one JSON line
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const WebIFC = require("web-ifc");
const webIfcVersion = JSON.parse(readFileSync(join(dirname(require.resolve("web-ifc")), "package.json"), "utf8")).version;
const bytes = readFileSync(process.argv[2]);
const api = new WebIFC.IfcAPI();
await api.Init();
const id = api.OpenModel(new Uint8Array(bytes));
const val = (x) => (x && typeof x === "object" && "value" in x ? x.value : (x ?? null));
const idsOf = (type) => { const s = api.GetLineIDsWithType(id, type), out = []; for (let i = 0; i < s.size(); i++) out.push(s.get(i)); return out; };
const line = (eid) => api.GetLine(id, eid);
const round = (n) => Math.round(n * 1e3) / 1e3;

// geometry: the box of every meshed product, in millimetres, design frame
const boxes = new Map();
api.StreamAllMeshes(id, (mesh) => {
  let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity], triangles = 0;
  for (let i = 0; i < mesh.geometries.size(); i++) {
    const placed = mesh.geometries.get(i), geometry = api.GetGeometry(id, placed.geometryExpressID);
    const verts = api.GetVertexArray(geometry.GetVertexData(), geometry.GetVertexDataSize()), index = api.GetIndexArray(geometry.GetIndexData(), geometry.GetIndexDataSize()), m = placed.flatTransformation;
    triangles += index.length / 3;
    for (let k = 0; k < verts.length; k += 6) {
      const x = verts[k], y = verts[k + 1], z = verts[k + 2];
      const X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13], Z = m[2] * x + m[6] * y + m[10] * z + m[14];
      const d = [X * 1000, Z * 1000, Y * 1000];
      for (let a = 0; a < 3; a++) { min[a] = Math.min(min[a], d[a]); max[a] = Math.max(max[a], d[a]); }
    }
    geometry.delete();
  }
  boxes.set(mesh.expressID, { min: min.map(round), max: max.map(round), triangles });
});

const product = (eid) => { const l = line(eid); return { express: eid, globalId: val(l.GlobalId), name: val(l.Name), description: val(l.Description), objectType: val(l.ObjectType), tag: val(l.Tag), predefinedType: val(l.PredefinedType), overallHeight: val(l.OverallHeight), overallWidth: val(l.OverallWidth), box: boxes.get(eid) ?? null }; };
const group = (type) => idsOf(type).map(product);
const project = line(idsOf(WebIFC.IFCPROJECT)[0]);
const units = idsOf(WebIFC.IFCSIUNIT).map((e) => { const l = line(e); return { unitType: val(l.UnitType), prefix: val(l.Prefix), name: val(l.Name) }; });
const storeys = idsOf(WebIFC.IFCBUILDINGSTOREY).map((e) => { const l = line(e); return { express: e, globalId: val(l.GlobalId), name: val(l.Name), elevation: val(l.Elevation) }; });
const nameOf = (eid) => val(line(eid).Name), tagOf = (eid) => val(line(eid).Tag), gidOf = (eid) => val(line(eid).GlobalId);
const refs = (list) => (Array.isArray(list) ? list.map((x) => x.value) : []);

const voids = idsOf(WebIFC.IFCRELVOIDSELEMENT).map((e) => { const l = line(e); return { wallTag: tagOf(val(l.RelatingBuildingElement)), openingName: nameOf(val(l.RelatedOpeningElement)), openingExpress: val(l.RelatedOpeningElement) }; });
const fills = idsOf(WebIFC.IFCRELFILLSELEMENT).map((e) => { const l = line(e); return { openingExpress: val(l.RelatingOpeningElement), fillTag: tagOf(val(l.RelatedBuildingElement)), fillType: api.GetLineType(id, val(l.RelatedBuildingElement)) === WebIFC.IFCDOOR ? "door" : "window" }; });
const contained = idsOf(WebIFC.IFCRELCONTAINEDINSPATIALSTRUCTURE).map((e) => { const l = line(e); return { storey: nameOf(val(l.RelatingStructure)), members: refs(l.RelatedElements).map((m) => ({ type: api.GetLineType(id, m), name: nameOf(m), tag: tagOf(m), globalId: gidOf(m) })) }; });
const aggregates = idsOf(WebIFC.IFCRELAGGREGATES).map((e) => { const l = line(e); return { relating: api.GetLineType(id, val(l.RelatingObject)), related: refs(l.RelatedObjects).map((m) => api.GetLineType(id, m)) }; });
const materials = idsOf(WebIFC.IFCRELASSOCIATESMATERIAL).map((e) => {
  const l = line(e), usage = line(val(l.RelatingMaterial)), set = line(val(usage.ForLayerSet));
  return { wallTag: tagOf(refs(l.RelatedObjects)[0]), layerSetName: val(set.LayerSetName), offsetFromReferenceLine: val(usage.OffsetFromReferenceLine), layers: refs(set.MaterialLayers).map((m) => { const x = line(m); return { name: val(x.Name), material: val(line(val(x.Material)).Name), category: val(line(val(x.Material)).Category), thickness: val(x.LayerThickness), isVentilated: val(x.IsVentilated) }; }) };
});
const groups = { walls: group(WebIFC.IFCWALL), doors: group(WebIFC.IFCDOOR), windows: group(WebIFC.IFCWINDOW), slabs: group(WebIFC.IFCSLAB), roofs: group(WebIFC.IFCROOF), openings: group(WebIFC.IFCOPENINGELEMENT) };
const globalIds = [val(project.GlobalId), ...idsOf(WebIFC.IFCSITE).map((e) => gidOf(e)), ...idsOf(WebIFC.IFCBUILDING).map((e) => gidOf(e)), ...storeys.map((x) => x.globalId), ...Object.values(groups).flatMap((g) => g.map((x) => x.globalId))];
const result = {
  reader: "web-ifc " + webIfcVersion + " (deep node reader)",
  schema: api.GetModelSchema(id), projectName: val(project.Name), units,
  counts: { project: idsOf(WebIFC.IFCPROJECT).length, site: idsOf(WebIFC.IFCSITE).length, building: idsOf(WebIFC.IFCBUILDING).length, storeys: storeys.length, walls: idsOf(WebIFC.IFCWALL).length, doors: idsOf(WebIFC.IFCDOOR).length, windows: idsOf(WebIFC.IFCWINDOW).length, slabs: idsOf(WebIFC.IFCSLAB).length, roofs: idsOf(WebIFC.IFCROOF).length, openings: idsOf(WebIFC.IFCOPENINGELEMENT).length },
  storeys, ...groups, voids, fills, contained, aggregates, materials, globalIds,
};
console.log(JSON.stringify(result));
api.CloseModel(id);
