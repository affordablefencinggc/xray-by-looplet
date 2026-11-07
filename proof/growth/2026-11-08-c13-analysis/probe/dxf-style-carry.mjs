// C-13 analysis, the acceptance "Screen and exported output agree on declared styles", DXF side: what the REAL DXF (exportDxf) carries of a declared plot-style table. Builds the demonstration house (and the rich design, which has
// drawing layers) with all ten roles declared, writes the DXF, reads it with a plain group-code reader and reports, per entity kind, the group codes that carry a colour (62), a lineweight (370), a thickness (39) or a
// linetype (6), the layer table (name, colour, linetype), and whether the declared table is in the file at all (the embedded model comment) and whether X-Ray's own import keeps it. It also reports what tells a hatch
// line from an outline in the file. Node only, no browser.
//
//   node --experimental-strip-types --no-warnings dxf-style-carry.mjs      writes dxf-style-carry.out.txt and dxf-style-carry.json next to this file
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { demonstration, validateProject } from "../../../../src/studio/architect/model.ts";
import { exportDxf, importDxf } from "../../../../src/studio/architect/exchange.ts";
import { richDesign } from "../../../../src/studio/architect/richDesign.fixture.ts";

const out = [], say = (line = "") => { out.push(line); console.log(line); };
const declared = {
  wall: { colour: "#010203", weightMm: 0.5 }, hatch: { colour: "#040506", weightMm: 0.09 }, opening: { colour: "#070809", weightMm: 0.35 }, swing: { colour: "#0a0b0c", weightMm: 0.13 },
  dimension: { colour: "#0d0e0f", weightMm: 0.18 }, drawn: { colour: "#101112", weightMm: 0.25 }, grid: { colour: "#131415", weightMm: 0.7 }, section: { colour: "#161718", weightMm: 1 },
  level: { colour: "#191a1b", weightMm: 0.3 }, text: { colour: "#1c1d1e" },
};

/** Reads a DXF as (group code, value) pairs and returns its sections: the table rows of LAYER and the entities of ENTITIES with every group code they carry. */
function readDxf(text) {
  const rows = text.split(/\r?\n/), pairs = [];
  for (let i = 0; i + 1 < rows.length; i += 2) pairs.push([rows[i].trim(), rows[i + 1]]);
  const layers = [], entities = [], comments = [];
  let section = null, table = null, current = null;
  for (let i = 0; i < pairs.length; i++) {
    const [code, value] = pairs[i];
    if (code === "999") { comments.push(value); continue; }
    if (code === "0" && value === "SECTION") { section = pairs[i + 1]?.[1]; continue; }
    if (code === "0" && value === "ENDSEC") { section = null; current = null; continue; }
    if (section === "TABLES") {
      if (code === "0" && value === "TABLE") { table = pairs[i + 1]?.[1]; continue; }
      if (table === "LAYER") { if (code === "0" && value === "LAYER") { current = { codes: {} }; layers.push(current); continue; } if (current && code !== "0") (current.codes[code] ??= []).push(value); }
    }
    if (section === "ENTITIES") {
      if (code === "0") { current = { type: value, codes: {} }; entities.push(current); continue; }
      if (current) (current.codes[code] ??= []).push(value);
    }
  }
  return { layers, entities, comments };
}

const report = { designs: [] };
for (const [name, base] of [["demonstration house", demonstration("c13-dxf")], ["rich design (drawing layers, curves, notes, blocks)", richDesign("c13-dxf-rich")]]) {
  const project = validateProject({ ...base, plotStyles: declared });
  const dxf = await exportDxf(project), text = Array.isArray(dxf) ? dxf.join("\n") : String(dxf), { layers, entities, comments } = readDxf(text);
  // The file itself is kept, in a folder of its own, so that a second reader (ezdxf-read.py) can read exactly what the exporter wrote.
  mkdirSync(join(import.meta.dirname, "dxf"), { recursive: true });
  writeFileSync(join(import.meta.dirname, "dxf", (name.startsWith("rich") ? "rich-design" : "demonstration-house") + "-styled.dxf"), text);
  const byType = {};
  for (const e of entities) { const t = (byType[e.type] ??= { n: 0, layers: new Set(), colour62: 0, weight370: 0, thick39: 0, linetype6: 0 }); t.n++; t.layers.add(e.codes["8"]?.[0]); t.colour62 += e.codes["62"] ? 1 : 0; t.weight370 += e.codes["370"] ? 1 : 0; t.thick39 += e.codes["39"] ? 1 : 0; t.linetype6 += e.codes["6"] ? 1 : 0; }
  say(`=== ${name}: ${text.length} characters, ${entities.length} entities in ENTITIES, ${layers.length} layers in the LAYER table`);
  for (const [t, d] of Object.entries(byType)) say(`  ${t.padEnd(10)} ${String(d.n).padStart(4)}   carrying a colour (62): ${d.colour62}, a lineweight (370): ${d.weight370}, a thickness (39): ${d.thick39}, a linetype (6): ${d.linetype6}   on layers ${JSON.stringify([...d.layers])}`);
  say(`  LAYER table rows: ${layers.map((l) => `${l.codes["2"]?.[0]} colour ${l.codes["62"]?.[0]} linetype ${l.codes["6"]?.[0]}${l.codes["370"] ? " lineweight " + l.codes["370"][0] : " (no lineweight)"}`).join("; ")}`);
  // The embedded model: X-Ray's own copy of the design, in comment lines no CAD package reads.
  const chunks = comments.filter((c) => c.startsWith("XRAY_MODEL:")).length;
  const encoded = text.split(/\r?\n/).filter((l) => /^XRAY_MODEL:\d+:\d+:/.test(l)).sort((a, b) => Number(a.split(":")[1]) - Number(b.split(":")[1])).map((l) => l.split(":").slice(3).join(":")).join("");
  const payload = JSON.parse(decodeURIComponent(escape(atob(encoded))));
  const inModel = JSON.stringify(payload.project.plotStyles ?? null) === JSON.stringify(project.plotStyles);
  say(`  the declared table is in the file only inside ${chunks} embedded-model comment lines (group 999): equal to what was declared: ${inModel}`);
  const back = await importDxf(text, "c13-dxf-back");
  say(`  X-Ray's own import of the untouched file keeps the table: ${JSON.stringify(back.project.plotStyles) === JSON.stringify(project.plotStyles)} (parametric: ${back.parametric})`);
  // A CAD package adding one POINT to the ENTITIES section (before its closing ENDSEC) and saving: the embedded model's hash no longer matches the entities.
  const tail = "\n0\nENDSEC\n0\nEOF", at = text.lastIndexOf(tail);
  if (at < 0) throw new Error("the DXF does not end with ENDSEC and EOF as expected");
  const tamperedBody = text.slice(0, at) + "\n0\nPOINT\n8\n" + (layers[0].codes["2"]?.[0] ?? "0") + "\n10\n0\n20\n0\n30\n0" + text.slice(at);
  let afterEdit = "n/a";
  try { const r = await importDxf(tamperedBody, "c13-dxf-edited"); afterEdit = r.parametric ? "parametric (the edit was not noticed)" : `references only, plotStyles ${JSON.stringify(r.project.plotStyles ?? null)}`; } catch (e) { afterEdit = "refused: " + String(e.message).slice(0, 80); }
  say(`  after a CAD package adds one entity and saves: import gives ${afterEdit}`);
  const hatch = entities.filter((e) => e.type === "LINE").length, outlines = entities.filter((e) => e.type === "LWPOLYLINE").length;
  say(`  what tells a hatch line from an outline in the file: hatch lines are ${hatch} LINE entities and cut outlines ${outlines} LWPOLYLINE entities (the role is not written)`);
  say("");
  report.designs.push({ name, characters: text.length, entities: entities.length, layers: layers.map((l) => ({ name: l.codes["2"]?.[0], colour: l.codes["62"]?.[0], linetype: l.codes["6"]?.[0], lineweight: l.codes["370"]?.[0] ?? null })), byType: Object.fromEntries(Object.entries(byType).map(([t, d]) => [t, { n: d.n, colour62: d.colour62, weight370: d.weight370, thick39: d.thick39, linetype6: d.linetype6 }])), tableInModelComment: inModel, importKeepsTable: JSON.stringify(back.project.plotStyles) === JSON.stringify(project.plotStyles), afterEdit });
}
const ascii = (s) => s.replace(/[^\x00-\x7F]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
writeFileSync(join(import.meta.dirname, "dxf-style-carry.out.txt"), ascii(out.join("\n") + "\n"));
writeFileSync(join(import.meta.dirname, "dxf-style-carry.json"), ascii(JSON.stringify(report, null, 2) + "\n"));
