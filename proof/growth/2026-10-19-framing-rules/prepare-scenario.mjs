import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const root = resolve("proof/growth/2026-10-19-framing-rules");
const scenarioName = process.argv[2] ?? "scenario.json";
await mkdir(root, { recursive: false }).catch((error) => {
  if (error.code !== "EEXIST") throw error;
});

const pdf = await PDFDocument.create();
const page = pdf.addPage([612, 792]);
const font = await pdf.embedFont(StandardFonts.HelveticaBold);
page.drawText("SYNTHETIC QA FIXTURE - NOT A CUSTOMER PLAN", {
  x: 48, y: 740, size: 14, font, color: rgb(0.15, 0.18, 0.2),
});
page.drawText("Single traced wall: 3600 mm long x 2400 mm high", {
  x: 48, y: 712, size: 10, font, color: rgb(0.25, 0.28, 0.3),
});
page.drawRectangle({ x: 48, y: 500, width: 516, height: 12, borderWidth: 1, borderColor: rgb(0.1, 0.25, 0.3) });
page.drawText("Synthetic geometry is returned by the isolated trace fixture during this browser check.", {
  x: 48, y: 468, size: 9, font: await pdf.embedFont(StandardFonts.Helvetica), color: rgb(0.35, 0.38, 0.4),
});
const bytes = await pdf.save({ useObjectStreams: false });
await writeFile(resolve(root, "synthetic-wall-plan.pdf"), bytes);

const base64 = Buffer.from(bytes).toString("base64");
const bootstrap = `(async () => {
const { useStudio } = await import("/src/studio/store.ts");
const { inspectPlanBytes } = await import("/src/studio/documents.ts");
const { boxMesh } = await import("/src/studio/traceFraming.ts");
await useStudio.getState().hydratePersistence();
localStorage.setItem("xray.framing-defaults.v1", JSON.stringify({ wallHeightM: 2.7, doubleTopPlate: false, staggerNoggings: false }));
const { getFramingDefaults } = await import("/src/studio/framingDefaultsStore.ts");
const migrated = getFramingDefaults();
if (migrated.doubleTopPlate !== true || migrated.staggerNoggings !== true || migrated.wallHeightM !== 2.7 || localStorage.getItem("xray.framing-defaults.v1") !== null) {
  throw Error("Legacy framing preferences were not upgraded to the fixed ribbon/stagger rules");
}
const bytes = Uint8Array.from(atob(${JSON.stringify(base64)}), c => c.charCodeAt(0));
const imported = await inspectPlanBytes({ name: "Synthetic-Framing-A101.pdf", bytes, source: "web" }, "2026-10-19T00:00:00.000Z");
const realFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input.url;
  if (url.endsWith("/api/plan-trace")) {
    const request = JSON.parse(init.body);
    const mesh = boxMesh(0, 0, 0, 3.6, 2.4, 0.09);
    const scene = {
      schema: "xray.source-building/v1",
      source: { name: request.name, sha256: request.sha256, pageCount: 1 },
      units: "m",
      coordinateSystem: "Synthetic plan coordinates in metres; Y up.",
      bounds: { min: [0, 0, 0], max: [3.6, 2.4, 0.09] },
      materials: { wall: { color: "#d5d0c5", roughness: 0.8 } },
      objects: [{
        id: "synthetic-wall-01", category: "wall", label: "Synthetic wall · 3.6 m",
        positions: mesh.positions, indices: mesh.indices, material: "wall",
        sourceRefs: [{ page: 1, region: [48, 280, 564, 292], evidenceState: "traced", note: "Synthetic QA wall outline." }],
        evidenceState: "traced",
      }],
      assumptions: ["Synthetic QA fixture; no customer drawing or project data."],
      sourceSheets: [{ page: 1, title: "Synthetic plan page 1", width: 612, height: 792, role: "plan" }],
      summary: { wallRuns: 1, openings: 0, roofFaces: 0, objects: 1, visibleNamedRooms: 0, method: "isolated synthetic trace fixture", status: "synthetic" },
    };
    return new Response(JSON.stringify({ schema: "xray.plan-trace-result/v1", selection: { mode: "selected", page: 1, checkedPages: 1, traceablePages: 1, failedPages: 0 }, scene }), { status: 200, headers: { "Content-Type": "application/json" } });
  }
  if (url.endsWith("/api/source-geometry")) {
    const request = JSON.parse(init.body);
    return new Response(JSON.stringify({
      schema: "xray.source-wireframe/v1", kind: "pdf-path-outlines",
      authority: "presentation-only-not-quantities-or-building-reconstruction",
      source: { sha256: request.sha256, bytes: bytes.length, pageCount: 1 }, status: "unsupported",
      pages: [{ page: 1, widthPt: 612, heightPt: 792, coordinateSystem: "display-page-top-left-points", status: "unsupported", pathCount: 0, counts: { objects: 0, paths: 0, segments: 0 }, omissions: {}, paths: [] }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  }
  return realFetch(input, init);
};
await useStudio.getState().importPlan(imported);
useStudio.getState().setPane("model");
return { name: imported.revision.name, sha256: imported.revision.sha256, bytes: imported.binary.sizeBytes, migratedDefaults: { doubleTopPlate: migrated.doubleTopPlate, staggerNoggings: migrated.staggerNoggings, preservedWallHeightM: migrated.wallHeightM, legacyKeyRemoved: localStorage.getItem("xray.framing-defaults.v1") === null, storedOverrides: localStorage.getItem("xray.framing-defaults.v2") } };
})()`;

const scenario = [
  ["context", "synthetic"],
  ["navigate", "synthetic", "http://127.0.0.1:8080/"],
  ["wait", "synthetic", "document.querySelector('.workbench')?.dataset.hydrationStatus === 'ready'", 60000],
  ["eval", "synthetic", bootstrap],
  ["eval", "synthetic", `(() => {
    const button = [...document.querySelectorAll("button")].find(node => node.textContent?.trim() === "Existing building visualisation");
    if (!button) throw Error("Model tab for the generated building view is missing");
    button.click();
    return button.textContent.trim();
  })()`],
  ["wait", "synthetic", "!!document.querySelector('[data-testid=live-trace-framing-summary]') && !!document.querySelector('[aria-label=\\\"Generated wall framing 3D model\\\"] canvas')", 90000],
  ["eval", "synthetic", `(() => {
    const summary = document.querySelector('[data-testid="live-trace-framing-summary"]')?.textContent ?? "";
    const heading = document.querySelector('[aria-label="Generated wall framing 3D model"] h2')?.textContent ?? "";
    const buttons = [...document.querySelectorAll('[data-testid="live-trace-framing"]')].map(node => node.textContent?.trim());
    const defaults = localStorage.getItem("xray.framing-defaults.v2");
    const canvas = document.querySelector('[aria-label="Generated wall framing 3D model"] canvas');
    if (!summary.includes("ribbon top plates") || !summary.includes("staggered noggings")) throw Error("Framing summary does not confirm both rules");
    if (!heading.includes("Generated wall framing")) throw Error("Generated framing model heading is missing");
    if (!canvas) throw Error("Generated framing canvas is missing");
    return { heading, summary, buttons, canvas: { width: canvas.width, height: canvas.height }, savedDefaults: defaults };
  })()`],
  ["viewport", "synthetic", 1440, 1000],
  ["eval", "synthetic", `(() => {
    const canvas = document.querySelector('[aria-label="Generated wall framing 3D model"] canvas');
    if (!canvas) throw Error("Generated framing canvas is missing");
    canvas.scrollIntoView({ block: "center", behavior: "instant" });
    return { canvas: canvas.getBoundingClientRect().toJSON(), viewport: { width: innerWidth, height: innerHeight } };
  })()`],
  ["screenshot", "synthetic", "framing-desktop.png"],
  ["viewport", "synthetic", 1024, 768],
  ["eval", "synthetic", `(() => {
    const canvas = document.querySelector('[aria-label="Generated wall framing 3D model"] canvas');
    if (!canvas) throw Error("Generated framing canvas is missing");
    canvas.scrollIntoView({ block: "center", behavior: "instant" });
    return { canvas: canvas.getBoundingClientRect().toJSON(), viewport: { width: innerWidth, height: innerHeight } };
  })()`],
  ["screenshot", "synthetic", "framing-tablet.png"],
  ["errors", "synthetic"],
];
await writeFile(resolve(root, scenarioName), JSON.stringify(scenario, null, 2));
console.log(JSON.stringify({ fixture: resolve(root, "synthetic-wall-plan.pdf"), scenario: resolve(root, scenarioName), pdfBytes: bytes.length }));
