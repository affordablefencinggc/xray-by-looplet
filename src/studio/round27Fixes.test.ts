import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sourceViewport, sourceToCanvas, canvasToSource, type SourceBounds } from "./documentViewport.ts";
import { checkModel } from "./architect/modelCheck.ts";
import { evaluateScopeChecklist } from "./scopeChecklist.ts";
import { describeToolReceipt, plainToolNames } from "./assistant/toolReceipt.ts";
import { buildHandover } from "./assistant/contextBudget.ts";
import { buildStarterTemplate } from "./templates/starterTemplates.ts";
import { emptyProject, type ArchitectProject } from "./architect/model.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

// #234 — a calibration made at one zoom measures the same length at every zoom.

test("#234: a two-point calibration made at one zoom measures the same length at three zoom levels, within 1%", () => {
  const bounds: SourceBounds = { x: 0, y: 0, width: 1600, height: 1100 };
  const canvas = { width: 1200, height: 800 };
  // The person calibrates on the printed 12,000 mm width at the fitted zoom.
  const fitted = sourceViewport(bounds, canvas.width, canvas.height, 1, { x: 0, y: 0 });
  assert.ok(fitted, "the fitted viewport exists");
  const widthStart = { x: 200, y: 150 }, widthEnd = { x: 1400, y: 150 };
  const capturedStart = canvasToSource(sourceToCanvas(widthStart, fitted), fitted);
  const capturedEnd = canvasToSource(sourceToCanvas(widthEnd, fitted), fitted);
  const metresPerUnit = 12 / Math.hypot(capturedEnd.x - capturedStart.x, capturedEnd.y - capturedStart.y);
  // Then measures the printed 8,000 mm height at three zoom levels, each with the pan a wheel zoom leaves behind.
  const heightEnd = { x: 200, y: 950 };
  const measureAt = (zoom: number, pan: { x: number; y: number }) => {
    const view = sourceViewport(bounds, canvas.width, canvas.height, zoom, pan);
    assert.ok(view, `viewport at zoom ${zoom}`);
    const a = canvasToSource(sourceToCanvas(widthStart, view), view);
    const b = canvasToSource(sourceToCanvas(heightEnd, view), view);
    return Math.hypot(b.x - a.x, b.y - a.y) * metresPerUnit;
  };
  for (const [zoom, pan] of [[1, { x: 0, y: 0 }], [2.44, { x: -120, y: 60 }], [0.68, { x: 40, y: -30 }]] as const) {
    const measured = measureAt(zoom, pan);
    assert.ok(Math.abs(measured - 8) / 8 <= 0.01, `zoom ${zoom}: measured ${measured.toFixed(3)} m, expected 8.000 m ±1%`);
  }
  // The check is sensitive: clicks made at one zoom read with another zoom's viewport are wrong by that ratio.
  const zoomed = sourceViewport(bounds, canvas.width, canvas.height, 2.44, { x: 0, y: 0 })!;
  const clickA = sourceToCanvas(widthStart, zoomed), clickB = sourceToCanvas(heightEnd, zoomed);
  const wrong = Math.hypot(canvasToSource(clickB, fitted).x - canvasToSource(clickA, fitted).x, canvasToSource(clickB, fitted).y - canvasToSource(clickA, fitted).y) * metresPerUnit;
  assert.ok(Math.abs(wrong - 8) / 8 > 0.01, `a stale viewport must fail the check, got ${wrong.toFixed(3)} m`);
});

// #260 — a design transferred from an imported model is described as what it is, and counted with the import's own evidence.

test("#260: a pier footing transferred as a slab is not reported as a second floor overlapping the first", () => {
  const base = emptyProject("p-r27");
  const levelId = base.levels[0].id;
  const slab = (id: string, name: string, x0: number, y0: number, x1: number, y1: number) =>
    ({ id, revision: 1, levelId, name, points: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], thickness: 150, offset: 0, material: "Concrete" }) as unknown as ArchitectProject["slabs"][number];
  const floor = slab("s1", "Ground floor", 0, 0, 5000, 4000);
  const pier = slab("s2", "PIER 1", 1000, 1000, 2000, 2000);
  const withPier = { ...base, slabs: [floor, pier] } as ArchitectProject;
  assert.deepEqual(checkModel(withPier).filter(i => i.code === "overlapping-slabs"), [], "a pier inside the floor it carries is not an overlap");
  const secondFloor = slab("s3", "Slab B", 3000, 0, 8000, 4000);
  assert.equal(checkModel({ ...base, slabs: [floor, secondFloor] } as ArchitectProject).filter(i => i.code === "overlapping-slabs").length, 1, "two real slabs that overlap are still found");
  const duplicate = { ...pier, id: "duplicate" };
  assert.equal(checkModel({ ...base, slabs: [pier, duplicate] }).filter(i => i.code === "overlapping-slabs").length, 1, "two piers in the same place are still found");
});

test("#260: a pier alone does not satisfy the floor slab check", () => {
  const house = buildStarterTemplate("house-single-3bed", { width: 16000, depth: 12000, ceiling: 2700 }, { projectId: "p-r27" });
  const piersOnly = { ...house, slabs: [{ ...house.slabs[0]!, name: "PIER 1" }] };
  assert.ok(checkModel(piersOnly, { includeAdvisories: true }).some(issue => issue.code === "no-slab"));
});

test("#260: the design check says a transferred design is read as transferred outlines, and names pier slabs apart from floor slabs", () => {
  const panel = read("./ModelCheckPanel.tsx");
  assert.match(panel, /parseIfcSourceModelTag\(checkedDesign\.notes\)/);
  assert.match(panel, /This design was transferred from the imported model \$\{ifcSource\.fileName\}/);
  assert.match(panel, /It does not check the imported solids or verify building-code compliance\./);
  assert.match(panel, /pier footing slab/);
  // the sentence for a hand-drawn design is unchanged
  assert.match(panel, /it does not check imported models, solids or verify building-code compliance/);
  // The Visualise import and Drawings dropzone import already carried the marker; Design -> Import IFC now does too.
  assert.match(read("./engine.ts"), /tagArchitectProjectWithIfcSource\(ifcToArchitectProject\(parsed, projectId\)/);
  assert.match(read("./formats/UniversalModelImportPanel.tsx"), /tagArchitectProjectWithIfcSource\(baseProject/);
  const cadExchange = read("./architect/ArchitectCadExchange.tsx");
  assert.match(cadExchange, /sha256HexFromFile\(file\)/);
  assert.match(cadExchange, /tagArchitectProjectWithIfcSource\(\s*ifcToArchitectProject\(parsed,\s*snapshot\.id\)/);
});

test("#260 / #257: the overview counts the same saved geometry findings the panel renders, including IndexedDB transfers", () => {
  const panel = read("./ModelCheckPanel.tsx");
  assert.match(panel, /geometry: \(?state\.kind === "checked" \? state\.issues\.length/);
  const studio = read("./Studio.tsx");
  assert.match(studio, /const geometryCheckCount = otherIssueCounts\.geometry/);
  assert.doesNotMatch(studio, /loadArchitect\(s\.job\.id, localStorage\)/);
});

test("#260: on an IFC job the doors and windows row uses the import's own totals, so a roof window filed as a skylight is still counted", () => {
  const house = buildStarterTemplate("house-single-3bed", { width: 16000, depth: 12000, ceiling: 2700 }, { projectId: "p-r27" });
  const report = evaluateScopeChecklist({
    projectId: "p-r27",
    design: house,
    pricedDescriptions: [],
    prelimDescriptions: [],
    takeoffLabels: [],
    ifcCategories: ["slab", "footing", "wall", "door", "window"],
    ifcElementCount: 120,
    ifcClasses: [
      { ifcClass: "IfcSlab", category: "slab", count: 10, areaM2: 333.91 },
      { ifcClass: "IfcFooting", category: "footing", count: 21 },
      { ifcClass: "IfcColumn", category: "column", count: 22 },
      { ifcClass: "IfcDoor", category: "door", count: 10 },
      { ifcClass: "IfcWindow", category: "window", count: 8 },
    ],
    savedState: { jobType: "house", overrides: {} },
  });
  const row = report.rows.find((r) => r.key === "windows_doors")!;
  assert.match(row.detail, /10 door\(s\) \(IfcDoor\) \+ 8 window\(s\) \(IfcWindow\) from IFC/);
});

// #261 — a sentence the person reads never carries an internal tool identifier.

test("#261: a reply names a tool in words, an unknown word is left alone, and a longer word is not cut", () => {
  assert.equal(plainToolNames("I used draw_architect_elements to add the walls."), "I used drawing design elements to add the walls.");
  assert.equal(plainToolNames("Then build_design_from_plan_trace ran."), "Then building the design from the traced plan ran.");
  assert.equal(plainToolNames("wall_ext_s stays as it is"), "wall_ext_s stays as it is");
  assert.equal(plainToolNames("xdraw_architect_elementsy stays"), "xdraw_architect_elementsy stays");
  assert.equal(plainToolNames("custom_mcp_tool ran", ["custom_mcp_tool"]), "custom mcp tool ran");
  assert.equal(plainToolNames(""), "");
  const registry = read("./assistant/toolRegistry.ts");
  assert.match(registry, /name: "build_design_from_plan_trace"[\s\S]*doneTitle: "Built design from plan trace"/);
  assert.match(registry, /name: "build_design_from_plan_trace"[\s\S]*attemptTitle: "Build design from plan trace"/);
  assert.equal(describeToolReceipt({ toolName: "build_design_from_plan_trace", text: "{}" }).title, "Built design from plan trace");
  assert.equal(describeToolReceipt({ toolName: "build_design_from_plan_trace", text: "failed", failed: true }).title, "Build design from plan trace");
  const chat = read("./assistant/useAssistantChat.ts");
  assert.match(chat, /plainToolNames\(event\.text \|\| '', declaredToolNames\)/);
  assert.match(chat, /text: plainToolNames\(assistantReply\)/);
  assert.match(chat, /buildHandover\(.*"display"\)/);
});

test("#261: punctuation and failed receipts do not expose tool names", () => {
  assert.equal(plainToolNames("read_project_context: save_project."), "reading the project context: saving the project.");
  assert.equal(plainToolNames("Use custom.mcp_tool.", ["custom.mcp_tool"]), "Use custom mcp tool.");
  assert.equal(plainToolNames("my.save_project.id stays"), "my.save_project.id stays");
  const failed = describeToolReceipt({ toolName: "draw_architect_elements", text: "Use show_design_in_model first.", failed: true });
  assert.doesNotMatch(failed.summary, /show_design_in_model/);
});

test("#261: visible handover uses the receipt while the provider keeps the original action", () => {
  const text = JSON.stringify({ projectRevision: 2, saved: true });
  const input = { jobId: "test", entries: [{ kind: "tool" as const, toolName: "save_project", text }] };
  const display = buildHandover(input, "display");
  assert.match(display, /Saved the project/);
  assert.doesNotMatch(display, /save_project|projectRevision|[{}]/);
  assert.ok(buildHandover(input).includes("save_project: " + text));
});

// #252 — every interactive control is at least 32 px tall and wide.

test("#252: the base stylesheet gives every interactive control a 32 px minimum target", () => {
  const styles = read("../styles.css");
  assert.match(styles, /button,\s*\[role="button"\],\s*input\[type="button"\],\s*input\[type="submit"\],\s*select,\s*summary,\s*a\[href\] \{\s*min-height: 32px;\s*min-width: 32px;\s*\}/);
  assert.match(read("./architect/architect.css"), /\.arch-file-button \{[^}]*min-height: 32px;/);
  assert.match(read("./assistantPanel.css"), /--assistant-pill-height: 32px;/);
  assert.match(read("./workflowNavigation.css"), /\.project-tab-close \{[^}]*width: 32px;\s*height: 32px;/);
});

test("registerArchitectController in ArchitectWorkspace uses a ref and empty dependency array", () => {
  const src = read("./architect/ArchitectWorkspace.tsx");
  assert.equal(src.match(/useEffect\(\(\)\s*=>\s*registerArchitectController\(/g)?.length, 1);
  assert.match(src, /const architectControllerRef = useRef<ArchitectController>\(architectController\);\s*architectControllerRef\.current = architectController;/);
  assert.match(
    src,
    /useEffect\(\(\) => registerArchitectController\(\{\s*read:\s*\(args\)\s*=>\s*architectControllerRef\.current\.read\(args\),\s*draw:\s*\(args\)\s*=>\s*architectControllerRef\.current\.draw\(args\),\s*edit:\s*\(args\)\s*=>\s*architectControllerRef\.current\.edit!\(args\),\s*replace:\s*\(args\)\s*=>\s*architectControllerRef\.current\.replace!\(args\),\s*undo:\s*\(args\)\s*=>\s*architectControllerRef\.current\.undo\(args\),\s*\}\),\s*\[\]\);/,
  );
});
