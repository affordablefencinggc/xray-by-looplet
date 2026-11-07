// T-05 analysis (2026-11-08): where does the demonstration roof's SLOPED surface (73.938 m2; its plan area is 68.310 m2) reach a person or a file, and does the text beside the number say which basis it is?
// The register's T-05 text says the other consumers (material register sync, revision comparison, the assistant's export tools) "were not traced for basis". This probe calls the app's own functions on the app's own
// demonstration design and prints, for each consumer that can run outside a browser, the roof covering's number and the words next to it; the ones that only run in a page are quoted from their source lines.
//
//   node --experimental-strip-types --no-warnings roof-consumers.ts       writes roof-consumers.out.txt next to this file
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { demonstration } from "../../../../src/studio/architect/model.ts";
import { designQuantities } from "../../../../src/studio/architect/geometry.ts";
import { designQuantitiesTable } from "../../../../src/studio/architect/designTables.ts";
import { tableCsv } from "../../../../src/studio/tabular.ts";
import { designAssemblyBreakdown } from "../../../../src/studio/architect/assemblyBreakdown.ts";
import { computeQuantityVariance } from "../../../../src/studio/architect/revisionDelta.ts";
import { syncDesignMaterials } from "../../../../src/studio/architect/materialBridge.ts";
import { attachMaterialSource, createProjectMaterials } from "../../../../src/studio/construction/projectMaterials.ts";
import { exportMaterialSnapshotPdf } from "../../../../src/studio/architect/sheets.ts";
import { marksOfPdf } from "../../2026-10-27-c13-plot-styles/browser/pdf-marks.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const lines: string[] = [];
const say = (t = "") => { const a = t.split(String.fromCharCode(178)).join("2").split("").map((c) => (c.charCodeAt(0) > 127 ? "?" : c)).join(""); lines.push(a); console.log(a); }; // the app writes m2 as m with a superscript two; the output file stays ASCII
const SLOPE_WORDS = /slope|sloped|pitch|plan area|projected|basis/i;
const mentions = (text: string) => (SLOPE_WORDS.test(text) ? "names a basis" : "NO basis named");

const p = demonstration("t05-consumers") as any;
const roofRow = designQuantities(p).rows.find((r: any) => r.layerId === "roof")!;
say(`Demonstration design, "${p.roofs[0].name}": ${p.roofs[0].edges.length} edges at ${p.roofs[0].edges[0].pitch} deg, eaves ${p.roofs[0].eaves} mm.`);
say(`designQuantities(): roof covering row "${roofRow.name}" areaM2 = ${roofRow.areaM2.toFixed(6)} m2 (the SLOPED surface), material volume ${roofRow.materialVolumeM3?.toFixed(6) ?? "null"} m3.`);
say();

say("1. Design quantities CSV / XLSX (designQuantitiesTable, fixed in wave 84):");
const csv = tableCsv(designQuantitiesTable(p)).split(/\r?\n/);
const head = csv[0].split(","), roofCsv = csv.find((l) => /covering|roof/i.test(l) && /sloped|roof/i.test(l) && !/fascia|gutter/i.test(l)) ?? "";
say("   header: " + csv[0].slice(0, 230));
say("   roof covering row: " + roofCsv.slice(0, 330));
say(`   -> ${mentions(roofCsv)}`);
say();

say("2. On-screen Assembly breakdown (assemblyBreakdown.ts):");
const asm = designAssemblyBreakdown(p) as any;
const roofLine = asm.elements.filter((e: any) => e.kind === "roof").flatMap((e: any) => e.lines).find((l: any) => /roof cover|covering/i.test(l.name ?? "") || l.areaBasis) ?? asm.elements.filter((e: any) => e.kind === "roof").flatMap((e: any) => e.lines)[0];
for (const a of roofLine?.assumptions ?? []) say("   " + a);
say(`   -> ${mentions((roofLine?.assumptions ?? []).join(" "))}`);
say();

say("3. On-screen 'Design quantities & cost' table (ArchitectWorkspace.tsx:1672-1730, only runs in a page): columns Material | Net m2 | Material m3 | Weight kg | Order m2 | Cost | Rate source; the note above it reads");
say("   'Net geometry with openings deducted and wall junction overlaps removed. Authored design quantities require review.'");
say(`   the roof covering row shows ${roofRow.areaM2.toFixed(3)} under 'Net m2'. -> ${mentions("Net geometry with openings deducted and wall junction overlaps removed. Authored design quantities require review.")} (read from the source; the wave 84 journey read the same row on screen)`);
say();

say("4. Material snapshot PDF (exportMaterialSnapshotPdf, sheets.ts:389-423, listed by I-08, D-08, D-12):");
const snap = await exportMaterialSnapshotPdf(p);
const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
const doc = await pdfjs.getDocument({ data: new Uint8Array(snap.bytes), useSystemFonts: true, verbosity: 0 }).promise;
const flatLines: string[] = [];
for (let n = 1; n <= doc.numPages; n++) { const content = await (await doc.getPage(n)).getTextContent(); let row = "", lastY: number | null = null; for (const it of content.items as any[]) { const y = Math.round(it.transform[5]); if (lastY !== null && y !== lastY) { flatLines.push(row.trim()); row = ""; } row += it.str; lastY = y; } if (row.trim()) flatLines.push(row.trim()); }
const roofValue = flatLines.find((t) => t.startsWith(roofRow.areaM2.toFixed(6)));
say(`   ${snap.pageCount} pages; the roof covering's lines: "${roofValue ?? "(not found)"}"`);
const foot = flatLines.find((t) => /^Net solid geometry/.test(t));
say(`   footnote under every row: "${foot ?? "(not found)"}"`);
say(`   -> ${mentions((roofValue ?? "") + " " + (foot ?? ""))}`);
say();

say("5. Material register sync (materialBridge.ts syncDesignMaterials; the register line the estimate and the register screens read):");
const source = { sha256: "a".repeat(64), name: "Authored design", pageCount: 4, discipline: "Architectural" } as any;
const register = attachMaterialSource(createProjectMaterials(p.id), source);
const synced = syncDesignMaterials(p, register, source) as any;
const reg = synced.register ?? synced;
const roofMat = (reg.materials ?? []).find((m: any) => /roof/i.test(m.category ?? "") && /cover/i.test(m.category ?? ""));
if (roofMat) {
  say(`   category "${roofMat.category}", quantity ${roofMat.stock.quantity} ${roofMat.stock.unit}, quantityBasis "${roofMat.quantityBasis}"`);
  say(`   calculation: "${roofMat.calculation}"`);
  say(`   volumeReference: "${roofMat.volumeReference}"`);
  say(`   -> ${mentions(roofMat.calculation + " " + roofMat.volumeReference)}`);
} else say("   (the roof line was not found in the synced register: " + (reg.materials ?? []).map((m: any) => m.category).join(", ") + ")");
say();

say("6. Revision comparison (revisionDelta.ts computeQuantityVariance): the demonstration at 22.5 deg against the same roof at 35 deg:");
const steeper = structuredClone(p); steeper.roofs[0].edges = steeper.roofs[0].edges.map((e: any) => ({ ...e, pitch: 35 }));
const variance = computeQuantityVariance(p, steeper) as any;
const vr = variance.tradeRows.find((r: any) => r.category === "Roof covering");
say(`   row: category "${vr.category}", name "${vr.name}", unit "${vr.unit}", baseline ${vr.baselineQuantity.toFixed(3)}, target ${vr.targetQuantity.toFixed(3)}, variance ${vr.variance.toFixed(3)} (${vr.percentVariance?.toFixed(1)} %), status ${vr.status}`);
say(`   the row carries no field that says the change is a slope change or which basis the figures are on. -> ${mentions(JSON.stringify(vr))}`);
say();

say("7. Consumers that use the roof row without printing it as a basis-bearing figure (read from source, not executed): modelCheck.ts:65 (counts a wall's rows), consistency.ts:38,104,105 (issued against live row areas), assistant/exportTools.ts:85 (counts rows), ArchitectWorkspace.tsx:433 (feeds the table above).");
say();

say("8. The other two roof pipelines in the app, each with its own pitch factor (read from source):");
say("   industries/roofing/roofGeometry.ts:6 'True pitch area: A_true = A_projected / cos(pitch)'; flashingSchedules.ts:467 prints 'True Slope Area (m2): ..., Projected Plan Area (m2): ...' (both stated);");
say("   industries/quantity-surveying/qsAreaPreviewGeometry.ts:69 status 'declared-slope-preview' or 'projected-footprint-slope-unknown' (the status names the basis).");
writeFileSync(join(here, "roof-consumers.out.txt"), lines.join("\n") + "\n", "ascii");
