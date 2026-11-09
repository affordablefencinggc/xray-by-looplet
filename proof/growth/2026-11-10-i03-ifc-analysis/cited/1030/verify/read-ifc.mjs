import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const WebIFC = require("web-ifc");
const api = new WebIFC.IfcAPI();
await api.Init();
const id = api.OpenModel(new Uint8Array(readFileSync(process.argv[2])));
const typeCount = type => api.GetLineIDsWithType(id, type).size();
const lines = type => {
  const out = [];
  const ids = api.GetLineIDsWithType(id, type);
  for (let i = 0; i < ids.size(); i++) out.push(api.GetLine(id, ids.get(i)));
  return out;
};
const val = x => x && typeof x === "object" && "value" in x ? x.value : x ?? null;
const rootTypes = [
  WebIFC.IFCPROJECT, WebIFC.IFCSITE, WebIFC.IFCBUILDING, WebIFC.IFCBUILDINGSTOREY,
  WebIFC.IFCWALL, WebIFC.IFCDOOR, WebIFC.IFCWINDOW, WebIFC.IFCSLAB, WebIFC.IFCROOF
];
const roots = rootTypes.flatMap(type =>
  lines(type).map(line => ({ type, guid: val(line.GlobalId), name: val(line.Name), tag: val(line.Tag) }))
);
const project = lines(WebIFC.IFCPROJECT)[0];
const units = lines(WebIFC.IFCSIUNIT).map(line => ({
  unitType: val(line.UnitType),
  prefix: val(line.Prefix),
  name: val(line.Name)
})).sort((a, b) => String(a.unitType).localeCompare(String(b.unitType)));
const result = {
  reader: "web-ifc independent Node reader",
  schema: api.GetModelSchema(id),
  projectName: val(project.Name),
  counts: {
    project: typeCount(WebIFC.IFCPROJECT),
    site: typeCount(WebIFC.IFCSITE),
    building: typeCount(WebIFC.IFCBUILDING),
    storeys: typeCount(WebIFC.IFCBUILDINGSTOREY),
    walls: typeCount(WebIFC.IFCWALL),
    doors: typeCount(WebIFC.IFCDOOR),
    windows: typeCount(WebIFC.IFCWINDOW),
    slabs: typeCount(WebIFC.IFCSLAB),
    roofs: typeCount(WebIFC.IFCROOF)
  },
  units,
  globalIds: roots.map(item => item.guid),
  wallTags: roots.filter(item => item.type === WebIFC.IFCWALL).map(item => item.tag).sort(),
  storeyNames: lines(WebIFC.IFCBUILDINGSTOREY).map(line => val(line.Name)).sort()
};
console.log(JSON.stringify(result));
api.CloseModel(id);