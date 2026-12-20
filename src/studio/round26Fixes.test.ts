import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isRawFailureText, plainFailureText, PLAN_TRACE_UNAVAILABLE_TEXT, SOURCE_LINES_UNAVAILABLE_TEXT } from "./plainFailureText.ts";
import { fitAssistantRect, readAssistantRect } from "./assistant/panelGeometry.ts";
import { resizeAssistantRectFromCorner } from "./assistant/panelCorners.ts";
import { reconciledDesignIntent } from "./assistant/pendingActionReconcile.ts";
import { checkStructuralElements } from "./architect/structuralElements.ts";
import { emptyProject, type ArchitectProject } from "./architect/model.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

// #255 — raw engine, library and exception text never reaches a screen or a tool row.

test("#255: a failure that names a library, an exception class, a file path or code is replaced by plain words; a plain refusal is kept", () => {
  for (const raw of [
    "Plan tracing failed (PdfiumError); no model was generated.",
    "Unsupported or invalid source; Python extraction failed.",
    "TypeError: cannot read properties of undefined",
    "at C:\\repos\\xray-engine-codex-t1\\engine\\python\\xray\\source_wireframe.py:165",
    '{"error":"PdfiumError"}',
    "Traceback (most recent call last):",
    "pypdfium2._helpers.misc.PdfiumError: Failed to get matrix of pageobject.",
  ])
    assert.equal(plainFailureText(raw, PLAN_TRACE_UNAVAILABLE_TEXT), PLAN_TRACE_UNAVAILABLE_TEXT, raw);
  const plain = "Sheet 3 could not be read: one of its drawing objects has no position or content the PDF reader can read. No 3D model was made and nothing was guessed.";
  assert.equal(plainFailureText(plain, PLAN_TRACE_UNAVAILABLE_TEXT), plain);
  assert.equal(plainFailureText(undefined, SOURCE_LINES_UNAVAILABLE_TEXT), SOURCE_LINES_UNAVAILABLE_TEXT);
  assert.equal(plainFailureText("   ", SOURCE_LINES_UNAVAILABLE_TEXT), SOURCE_LINES_UNAVAILABLE_TEXT);
  assert.equal(isRawFailureText("Unsupported or invalid source; Python extraction failed."), true);
  assert.equal(isRawFailureText("This sheet has more drawing shapes than the source lines can show in one piece."), false);
});

test("#255: the tracer answers in plain words and keeps the exception class for the server log only", () => {
  const protocol = read("../../engine/python/xray/plan_trace_protocol.py");
  assert.doesNotMatch(protocol, /Plan tracing failed \(\{type\(error\)\.__name__\}\)/);
  assert.match(protocol, /"errorClass": type\(error\)\.__name__/);
  assert.match(protocol, /except \(ProtocolError, PlanTraceError, WireframeError, json\.JSONDecodeError\)/);
  const wireframe = read("../../engine/python/xray/source_wireframe.py");
  assert.match(wireframe, /f"Sheet \{page_number\} could not be read/);
  assert.match(wireframe, /except WireframeError:\s*\n\s*raise/);
  // the screens the person reads in this flow name no engine
  const viewer = read("./LiveWireframeViewer.tsx");
  assert.doesNotMatch(viewer, /Python/);
  const discovery = read("./planTraceDiscovery.ts");
  assert.doesNotMatch(discovery, /local Python engine|Python engine is/);
  const receipt = read("./assistant/toolReceipt.ts");
  assert.match(receipt, /plainFailureSummary\(message\.trim\(\)\.split\("\\n"\)\[0\] \?\? "", "This step failed\."\)/);
});

// #251 — the open assistant panel starts under the navigation rows on phone and tablet widths.

test("#251: with a top inset the panel starts under the top rows and still fits the viewport; without one nothing changes", () => {
  const phone = { width: 390, height: 844, topInset: 142 };
  const fitted = fitAssistantRect({ x: 12, y: 20, width: 366, height: 760 }, phone);
  assert.equal(fitted.y >= 142 + 12, true, `panel top ${fitted.y} must be under the rows`);
  assert.equal(fitted.y + fitted.height + 52 + 12 <= 844, true, "panel must fit the viewport");
  // the desktop geometry is untouched when no inset is published
  assert.deepEqual(fitAssistantRect({ x: 1004, y: 120, width: 420, height: 520 }, { width: 1440, height: 900 }), {
    width: 420, height: 520, x: 1004, y: 120,
  });
  // a rect saved on a desktop, read at phone width, lands under the rows
  const saved = readAssistantRect(JSON.stringify({ x: 40, y: 90, width: 520, height: 760 }), phone);
  assert.equal(saved.y >= 154, true);
  assert.equal(saved.y + saved.height + 52 + 12 <= 844, true);
  // a corner drag cannot lift the north edge over the rows either
  const dragged = resizeAssistantRectFromCorner(saved, "nw", 0, -400, phone);
  assert.equal(dragged.y >= 154, true);
  // an inset that would leave no room is capped so the panel keeps a usable height
  const tiny = fitAssistantRect({ x: 12, y: 20, width: 366, height: 760 }, { width: 390, height: 400, topInset: 380 });
  assert.equal(tiny.height >= 120, true);
  const hook = read("./assistant/useAssistantPanel.ts");
  assert.match(hook, /window\.innerWidth < ASSISTANT_RAIL_MIN_VIEWPORT \? topRowsBottom\(\) : 0/);
});

// #254 — a blocked or repeating run ends with plain words; an attempt that changed nothing stops blocking later actions.

test("#254: an edit refused before anything is written carries the confirmed non-execution receipt", () => {
  const workspace = read("./architect/ArchitectWorkspace.tsx");
  assert.equal(
    (workspace.match(/new ArchitectPreparationRejected\(cause, current\.value\.id, current\.value\.revision\)/g) ?? []).length,
    4,
    "draw, edit, replace and undo each refuse before the commit with a receipt",
  );
  const appTools = read("./assistant/appTools.ts");
  assert.match(appTools, /const governedArchitectTool: AppToolPort\["architect"\] = async \(action, args\) => \{/);
  assert.match(appTools, /action !== "read" && !hasArchitectController\(\)/);
  assert.match(appTools, /throw new ArchitectPreparationRejected\(\s*Error\(`Open Sketch → Architectural workspace before \$\{doing\}/);
  assert.match(appTools, /architect: governedArchitectTool,/);
  assert.match(appTools, /alreadyRead: true/);
});

test("#254: the run ends with a plain message when it is blocked or repeating itself", () => {
  const conversation = read("./assistant/conversation.ts");
  assert.match(conversation, /BLOCKED_BY_EARLIER_ACTION/);
  assert.match(conversation, /REPEATING_MYSELF/);
  assert.match(conversation, /unconfirmedRefusals >= 2/);
  assert.match(conversation, /historyReads >= 6/);
  assert.match(conversation, /attemptCount >= 3/);
  assert.match(conversation, /invoked && result\.isError/);
  assert.match(conversation, /endWithPlainMessage\(stopReason\)/);
});

test("#254: a design edit whose intent was saved and whose design revision never moved is closed as not executed", async () => {
  const isEdit = (tool: string) => ["draw_architect_elements", "edit_architect_elements", "undo_architect_change", "build_design_from_plan_trace", "save_project"].includes(tool);
  const events = [
    { kind: "tool-intent", payload: { tool: "draw_architect_elements", snapshot: { designRevision: 7 } } },
    { kind: "tool-result", payload: { tool: "draw_architect_elements", result: { isError: true } } },
  ];
  assert.deepEqual(await reconciledDesignIntent("p1", 7, async () => events, isEdit), { tool: "draw_architect_elements", intentDesignRevision: 7 });
  // the design moved on: the outcome is not known, so it stays unconfirmed
  assert.equal(await reconciledDesignIntent("p1", 8, async () => events, isEdit), null);
  // a later read tool's intent does not hide the design intent
  const withRead = [...events, { kind: "tool-intent", payload: { tool: "read_work_packet", snapshot: { designRevision: 7 } } }];
  assert.deepEqual(await reconciledDesignIntent("p1", 7, async () => withRead, isEdit), { tool: "draw_architect_elements", intentDesignRevision: 7 });
  // an edit that writes more than the design stays unconfirmed, and so does everything after it
  const other = [{ kind: "tool-intent", payload: { tool: "save_project", snapshot: { designRevision: 7 } } }];
  assert.equal(await reconciledDesignIntent("p1", 7, async () => other, isEdit), null);
  const designThenOther = [...events, { kind: "tool-intent", payload: { tool: "save_project", snapshot: { designRevision: 7 } } }];
  assert.equal(await reconciledDesignIntent("p1", 7, async () => designThenOther, isEdit), null);
  // an unreadable record, or no design, stays unconfirmed
  assert.equal(await reconciledDesignIntent("p1", 7, async () => { throw Error("storage unavailable"); }, isEdit), null);
  assert.equal(await reconciledDesignIntent("p1", null, async () => events, isEdit), null);
});

// #257 — the unified checks overview counts every finding group the panel renders.

test("#257: the overview carries the services, structural and information-requirement findings; the forty-post project has one", () => {
  const panel = read("./ModelCheckPanel.tsx");
  assert.match(panel, /onOtherIssueCounts\?\.\(\{/);
  assert.match(panel, /services: serviceChecks\.length/);
  assert.match(panel, /structural: structuralChecks\.length/);
  assert.match(panel, /informationRequirements: informationFindings/);
  const studio = read("./Studio.tsx");
  assert.match(studio, /\+ servicesIssueCount \+ structuralIssueCount \+ informationIssueCount/);
  assert.match(studio, /\(4\) Services &amp; downpipes/);
  assert.match(studio, /\(5\) Footings, trusses &amp; columns/);
  assert.match(studio, /\(6\) Information requirements/);

  const cols = Array.from({ length: 40 }, (_, i) => ({
    id: `c${i + 1}`,
    revision: 1,
    levelId: "L",
    name: `Column ${i + 1}`,
    center: [i * 150, 0] as [number, number],
    shape: "steel-shs" as const,
    widthMm: 90,
    depthMm: 40,
    heightMm: 2400,
    material: "SHS",
  }));
  const p = { ...emptyProject("p"), levels: [{ id: "L", name: "Ground", elevation: 0, height: 2700 }], columns: cols } as ArchitectProject;
  assert.equal(checkStructuralElements(p).length, 1, "one structural finding: the 60 mm clear gap");
});

// #256 — a demo model chosen while a design is shown opens, and the design can be shown again.

test("#256: choosing a demo model while a design is shown asks the parent to leave the design, and the design pill comes back", () => {
  const viewer = read("./SourceBuildingViewer.tsx");
  assert.match(viewer, /designed && onRequestCatalog \? onRequestCatalog\(c\.id\) : setChosen\(c\.id\)/);
  assert.match(viewer, /onRequestCatalog=\{\(id\) => \{ setDesignPreferred\(false\); setLocalCatalogId\(id\); \}\}/);
  assert.match(viewer, /const showAuthoredDesign = \(sha\?: string\) => \{\s*setDesignPreferred\(true\);\s*setLocalCatalogId\(undefined\);/);
  assert.match(viewer, /const explicitCatalogRequested = !designPreferred && Boolean\(/);
  // the tower entry is still never marked active over a design
  assert.match(viewer, /className=\{!designed && config\.id === c\.id \? "active" : ""\}/);
});
