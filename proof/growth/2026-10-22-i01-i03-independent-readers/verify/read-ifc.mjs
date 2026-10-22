// Independent IFC reader for the I-03 proof. Opens a file with web-ifc (a third-party IFC engine, not the application's exporter) and prints JSON facts.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const WebIFC = require("web-ifc");
const api = new WebIFC.IfcAPI();
await api.Init();
const id = api.OpenModel(new Uint8Array(readFileSync(process.argv[2])));
const typeCount = (type) => api.GetLineIDsWithType(id, type).size();
const lines = (type) => { const out = []; const ids = api.GetLineIDsWithType(id, type); for (let i = 0; i < ids.size(); i++) out.push(api.GetLine(id, ids.get(i))); return out; };
const val = (x) => (x && typeof x === "object" && "value" in x ? x.value : x ?? null);
const roots = [];
for (const type of [WebIFC.IFCPROJECT, WebIFC.IFCSITE, WebIFC.IFCBUILDING, WebIFC.IFCBUILDINGSTOREY, WebIFC.IFCWALL, WebIFC.IFCDOOR, WebIFC.IFCWINDOW, WebIFC.IFCSLAB, WebIFC.IFCROOF])
  for (const line of lines(type)) roots.push({ type, guid: val(line.GlobalId), name: val(line.Name), tag: val(line.Tag) });
const project = lines(WebIFC.IFCPROJECT)[0];
console.log(JSON.stringify({
  reader: "web-ifc " + WebIFC.IfcAPI.name,
  schema: api.GetModelSchema(id),
  projectName: val(project.Name),
  counts: {
    project: typeCount(WebIFC.IFCPROJECT), site: typeCount(WebIFC.IFCSITE), building: typeCount(WebIFC.IFCBUILDING), storeys: typeCount(WebIFC.IFCBUILDINGSTOREY),
    walls: typeCount(WebIFC.IFCWALL), doors: typeCount(WebIFC.IFCDOOR), windows: typeCount(WebIFC.IFCWINDOW), slabs: typeCount(WebIFC.IFCSLAB), roofs: typeCount(WebIFC.IFCROOF),
  },
  guids: roots.map((r) => r.guid),
  wallTags: roots.filter((r) => r.type === WebIFC.IFCWALL).map((r) => r.tag).sort(),
  storeyNames: lines(WebIFC.IFCBUILDINGSTOREY).map((l) => val(l.Name)),
}));
api.CloseModel(id);
