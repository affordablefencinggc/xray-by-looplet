// Independent IFC reader for the I-14 proof: web-ifc (a third-party IFC engine, not X-Ray's exporter) opens the file and reports what it holds,
// including the things the X-Ray report says the file does NOT carry (spaces, grids, annotation, the door operation type).
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const WebIFC = require("web-ifc");
const api = new WebIFC.IfcAPI();
await api.Init();
const id = api.OpenModel(new Uint8Array(readFileSync(process.argv[2])));
const count = (type) => api.GetLineIDsWithType(id, type).size();
const lines = (type) => { const out = []; const ids = api.GetLineIDsWithType(id, type); for (let i = 0; i < ids.size(); i++) out.push(api.GetLine(id, ids.get(i))); return out; };
const val = (x) => (x && typeof x === "object" && "value" in x ? x.value : x ?? null);
console.log(JSON.stringify({
  reader: "web-ifc",
  schema: api.GetModelSchema(id),
  counts: {
    storeys: count(WebIFC.IFCBUILDINGSTOREY), walls: count(WebIFC.IFCWALL), doors: count(WebIFC.IFCDOOR), windows: count(WebIFC.IFCWINDOW),
    voids: count(WebIFC.IFCOPENINGELEMENT), slabs: count(WebIFC.IFCSLAB), roofs: count(WebIFC.IFCROOF), materialLayerSets: count(WebIFC.IFCMATERIALLAYERSET),
    spaces: count(WebIFC.IFCSPACE), grids: count(WebIFC.IFCGRID), annotations: count(WebIFC.IFCANNOTATION), propertySets: count(WebIFC.IFCPROPERTYSET),
  },
  doorOperationTypes: lines(WebIFC.IFCDOOR).map((d) => val(d.OperationType)),
}));
api.CloseModel(id);
