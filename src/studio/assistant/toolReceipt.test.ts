import test from "node:test";
import assert from "node:assert/strict";
import { describeToolReceipt, summariseReceipt } from "./toolReceipt.ts";

test('new industry receipts show actual draft quantities and reject incomplete outputs', () => {
  const roof = { status: 'draft-sheet-coverage', verifiedQuoteEligible: false, columns: 10, courses: 2, sheets: 20, orderedLinearM: 100 };
  assert.match(summariseReceipt('calculate_draft_roof_sheet_coverage', JSON.stringify(roof)), /20 sheets.*100 m/);
  assert.match(summariseReceipt('calculate_draft_roof_sheet_coverage', JSON.stringify({ ...roof, sheets: 19 })), /incomplete/);
  assert.match(summariseReceipt('calculate_draft_roof_sheet_coverage', JSON.stringify({ ...roof, verifiedQuoteEligible: true })), /incomplete/);
  const wrap = { status: 'draft-unverified', verifiedQuoteEligible: false, wrapAreaM2: 18.500000000000004, sections: [{ id: 'd' }] };
  assert.match(summariseReceipt('calculate_draft_duct_wrap', JSON.stringify(wrap)), /18.5 m² external wrap/);
  assert.match(summariseReceipt('calculate_draft_duct_wrap', JSON.stringify({ ...wrap, sections: [] })), /incomplete/);
});

test("app-preflight results retain explicit origin and show parsed context instead of prefix text", () => {
  const text = 'App preflight (not a model call)\n' + JSON.stringify({ projectName: 'QA roof', projectRevision: 1, pane: 'sheets' });
  const view = describeToolReceipt({ toolName: 'read_project_context', text, executionOrigin: 'app-preflight' });
  assert.equal(view.title, 'App preflight (not a model call): Read the project context');
  assert.equal(view.status, 'done');
  assert.equal(view.summary, 'pane sheets · project "QA roof" · revision 1');
  assert.equal(summariseReceipt('read_project_context', text), view.summary);
  assert.equal(view.summary.includes('{'), false);
  assert.equal(describeToolReceipt({ toolName: 'read_project_context', text }).title, view.title);
});

test("app-preflight progress is running and prefixed failures retain useful errors", () => {
  const running = describeToolReceipt({ toolName: 'read_project_context', text: 'App preflight: Running read_project_context…' });
  assert.equal(running.status, 'running');
  assert.match(running.title, /^App preflight \(not a model call\):/);
  assert.equal(running.summary, 'Working…');
  const failure = describeToolReceipt({ toolName: 'read_project_context', failed: true,
    text: 'App preflight (not a model call)\n' + JSON.stringify({ status: 'not-executed', reason: 'Project changed.', next: { tool: 'read_project_context' } }) });
  assert.equal(failure.status, 'failed');
  assert.match(failure.summary, /Not run: Project changed/);
  assert.equal(failure.summary.includes('{'), false);
  assert.equal(describeToolReceipt({ toolName: 'read_project_context', failed: true, text: 'App preflight (not a model call)\n[{"secret":"hidden"}]' }).summary, 'This step failed.');
});

test("origin metadata remains visible without a prefix; ordinary model receipts stay unchanged", () => {
  const text = JSON.stringify({ projectRevision: 2 });
  assert.equal(describeToolReceipt({ toolName: 'read_project_context', text, executionOrigin: 'app-preflight' }).title, 'App preflight (not a model call): Read the project context');
  assert.equal(describeToolReceipt({ toolName: 'read_project_context', text, executionOrigin: 'model' }).title, 'Read the project context');
  assert.equal(summariseReceipt('read_project_context', 'App preflight was discussed, not run.'), 'App preflight was discussed, not run.');
});

test("roofing receipt exposes actual gross, opening and net quantities with draft restrictions", () => {
  // Actual result fields captured from the roofing live QA tool: 80 m² at 3:4 pitch, 4 m² opening.
  const text = JSON.stringify({ projectRevision: 1, status: "draft-calculation", verifiedQuoteEligible: false, units: "m2",
    totals: { grossTrueAreaM2: 100, openingTrueAreaM2: 5, netTrueAreaM2: 95 },
    planes: [{ measurementReference: "QA supplied synthetic plane", pitchReference: "QA supplied synthetic pitch" }] });
  const receipt = describeToolReceipt({ toolName: "calculate_draft_roof_area", text });
  assert.equal(receipt.title, "Calculated draft roof areas");
  assert.equal(receipt.summary, "Draft · not for verified quotes · gross 100 m² · openings 5 m² · net 95 m²");
  assert.equal(receipt.status, "done");
  assert.equal(JSON.parse(text).planes[0].measurementReference, "QA supplied synthetic plane");
  assert.equal(receipt.summary.includes("{"), false);
});

test("duct summaries distinguish supplied sheet mass from missing mass operands", () => {
  const result = { status: "draft-unverified", verifiedQuoteEligible: false, developedAreaM2: 16, sheetMassKg: null as number | null };
  assert.equal(summariseReceipt("calculate_draft_duct_material", JSON.stringify(result)), "Draft · not for verified quotes · 16 m² lateral area · mass not supplied for all sections");
  result.sheetMassKg = 40;
  assert.equal(summariseReceipt("calculate_draft_duct_material", JSON.stringify(result)), "Draft · not for verified quotes · 16 m² lateral area · 40 kg sheet mass");
});

test("classification summaries retain exact decimals and separate units/evidence without summing rollups", () => {
  const result = { status: "draft-classification", verifiedQuoteEligible: false, unclassifiedItemIds: ["b"],
    totals: [{ quantity: "0.3", unit: "m2", evidence: "sample" }, { quantity: "2", unit: "m", evidence: "measured" }],
    nodes: [{ rollup: [{ quantity: "99999", unit: "m2", evidence: "sample" }] }] };
  assert.equal(summariseReceipt("classify_draft_quantities", JSON.stringify(result)), "Draft · not for verified quotes · 0.3 m2 (sample); 2 m (measured) · 1 unclassified");
  assert.equal(summariseReceipt("classify_draft_quantities", JSON.stringify({ ...result, totals: [], unclassifiedItemIds: [] })), "Draft · not for verified quotes · No quantities · 0 unclassified");
});

test("large classification receipts stay concise without cutting quantities or units", () => {
  const result = { status: "draft-classification", verifiedQuoteEligible: false, unclassifiedItemIds: [],
    totals: Array.from({ length: 20 }, (_, i) => ({ quantity: "0.1234567890123456789", unit: `unit-${i}`, evidence: "unverified" })) };
  const summary = summariseReceipt("classify_draft_quantities", JSON.stringify(result));
  assert.ok(summary.length <= 200);
  assert.match(summary, /0\.1234567890123456789 unit-0 \(unverified\)/);
  assert.match(summary, /more groups/);
  assert.match(summary, /not for verified quotes/);
  assert.equal(summary.includes("…"), false);
});

test("malformed or verification-promoting calculation payloads do not display trusted totals", () => {
  for (const result of [
    { status: "draft-calculation", verifiedQuoteEligible: true, units: "m2", totals: { grossTrueAreaM2: 100, openingTrueAreaM2: 5, netTrueAreaM2: 95 } },
    { status: "draft-calculation", verifiedQuoteEligible: false, units: "m2", totals: { grossTrueAreaM2: 100, openingTrueAreaM2: 5 } },
    { status: "draft-calculation", verifiedQuoteEligible: false, units: "ft2", totals: { grossTrueAreaM2: 100, openingTrueAreaM2: 5, netTrueAreaM2: 95 } },
  ]) assert.equal(summariseReceipt("calculate_draft_roof_area", JSON.stringify(result)), "Calculation receipt incomplete; draft result not verified.");
  assert.equal(summariseReceipt("calculate_draft_duct_material", JSON.stringify({ status: "draft-unverified", verifiedQuoteEligible: false, developedAreaM2: -1, sheetMassKg: 0 })), "Calculation receipt incomplete; draft result not verified.");
  const failed = describeToolReceipt({ toolName: "calculate_draft_roof_area", text: "Missing pitch reference.", failed: true });
  assert.equal(failed.status, "failed");
  assert.equal(failed.summary, "Missing pitch reference.");
});

test("receipts become plain sentences with counts, revisions, files and hashes — never JSON", () => {
  const draw = describeToolReceipt({ toolName: "draw_architect_elements", text: JSON.stringify({ projectId: "job-1", designRevision: 3, saved: true, readbackVerified: true, created: [{ kind: "wall", id: "a" }, { kind: "wall", id: "b" }] }) });
  assert.equal(draw.title, "Drew design elements");
  assert.equal(draw.status, "done");
  assert.equal(draw.summary, "created 2 elements · design revision 3 · saved");
  assert.equal(draw.summary.includes("{"), false);
  const exported = summariseReceipt("export_design_file", JSON.stringify({ fileName: "design.dxf", byteLength: 758141, sha256: "35845d07a83bdc293d5b3cef0fef95c950253850a8de5e57fd9ae244a7b28013", downloaded: true }));
  assert.equal(exported, "design.dxf (740 KB) · sha256 35845d07a83b…");
  const render = summariseReceipt("generate_render_visualisation", JSON.stringify({ rendered: true, width: 474, height: 400, model: "gemini-2.5-flash-image" }));
  assert.equal(render, "rendered 474 × 400 with gemini-2.5-flash-image");
  const context = summariseReceipt("read_project_context", JSON.stringify({ projectId: "job-1", projectName: "Riverside", projectRevision: 15, pane: "sketch", documents: [] }));
  assert.equal(context, "pane sketch · project \"Riverside\" · revision 15");
});

test("takeoff lengths enter receipts only for source-bound, verified run quantities", () => {
  const identity = { projectId: "synthetic-project", sheet: 0, sourceKind: "pdf", documentId: "synthetic-document", sourceSha256: "a".repeat(64) };
  const trace = { ...identity, lengthM: 12.48, readbackVerified: true, quantityReason: null, sourceBindingChanged: false };
  assert.equal(summariseReceipt("trace_takeoff_run", JSON.stringify(trace)), "12.480 m");
  assert.equal(summariseReceipt("review_takeoff_item", JSON.stringify({ ...trace, kind: "run" })), "12.480 m");

  const unverifiedTrace = [
    { ...trace, readbackVerified: false },
    { ...trace, quantityReason: "The active source changed." },
    { ...trace, sourceBindingChanged: true },
    { ...trace, sourceKind: "sample" },
    { ...trace, documentId: null },
    { ...trace, sourceSha256: "not-a-source-hash" },
    { lengthM: 12.48, locked: true },
  ];
  for (const result of unverifiedTrace) {
    assert.doesNotMatch(summariseReceipt("trace_takeoff_run", JSON.stringify(result)), /12\.480 m/);
  }

  for (const result of [
    { ...trace, kind: "gate" },
    { ...trace, kind: "run", quantityReason: "Not eligible for measurement." },
    { ...trace, kind: "run", readbackVerified: false },
    { ...trace, kind: "run", sourceKind: "sample" },
  ]) assert.doesNotMatch(summariseReceipt("review_takeoff_item", JSON.stringify(result)), /12\.480 m/);

  // Removal verifies the deletion itself, but its receipt does not bind the removed value to an
  // unchanged source after the mutation. Do not surface the optional pre-removal number.
  assert.doesNotMatch(summariseReceipt("remove_takeoff_trace", JSON.stringify({
    ...identity, removedLengthM: 12.48, removedLengthReason: null, readbackVerified: true,
  })), /12\.480 m/);
  // A similarly named field from any unrelated tool is not a takeoff quantity receipt.
  assert.doesNotMatch(summariseReceipt("read_project_context", JSON.stringify({ lengthM: 12.48, locked: true })), /12\.480 m/);
});

test("running, failed and plain-text results are described without dumping the text", () => {
  // A row still running says what it is doing, not that it is done (2026-10-29, with the refused-row title below).
  assert.deepEqual(describeToolReceipt({ toolName: "save_project", text: "Running save_project…" }), { title: "Save the project", status: "running", summary: "Working…", detail: null });
  const failed = describeToolReceipt({ toolName: "generate_render_visualisation", text: "Rendering is unavailable in this native build; use the web app.", failed: true });
  assert.equal(failed.status, "failed");
  assert.equal(failed.summary, "Rendering is unavailable in this native build; use the web app.");
  const search = describeToolReceipt({ toolName: "web_search", text: JSON.stringify({ answer: "Standard door leaf widths are 820 and 920 mm. Further details follow.", sources: [{ title: "x", url: "https://e.com" }] }) });
  assert.equal(search.summary, "1 source");
  const unknown = describeToolReceipt({ toolName: "future_tool", text: "{\"weird\":true}" });
  assert.equal(unknown.title, "Future tool");
  assert.equal(unknown.summary, "Completed");
  const longText = describeToolReceipt({ toolName: "read_source_sheets", text: "x".repeat(500) });
  assert.ok(longText.summary.length <= 160);
});

/**
 * Observed live 2026-09-10: the chat displayed the raw workflow refusal payload, JSON braces and
 * all, next to a red warning icon. The no-code-in-the-chat rule exists to prevent exactly that.
 */
test("a workflow refusal reads as a sentence, never as raw JSON", () => {
  const text = JSON.stringify({
    status: "not-executed",
    reason: "Workflow prerequisite missing.",
    requestedTool: "read_source_sheets",
    next: { tool: "read_workflow_route", args: { expectedJobId: "job-6a166b71-08a7-4cd4-a95a-17283" } },
  });
  const view = describeToolReceipt({ toolName: "read_source_sheets", text, failed: true });
  assert.equal(view.status, "failed");
  assert.equal(/[{}"]/.test(view.summary), false, `summary must contain no JSON punctuation: ${view.summary}`);
  assert.match(view.summary, /Not run/);
  assert.match(view.summary, /Workflow prerequisite missing/);
  assert.match(view.summary, /read the workflow route/i, "the next step must be named in plain words");
});

test("a deferred design read names Design and does not claim navigation happened", () => {
  const text = JSON.stringify({
    status: "not-executed", reason: "Workflow prerequisite missing.", requestedTool: "read_architect_design",
    next: { tool: "navigate_workspace", args: { expectedJobId: "private-project", pane: "sketch" }, reason: "private details" },
  });
  const view = describeToolReceipt({ toolName: "read_architect_design", text, failed: true });
  assert.equal(view.status, "failed");
  assert.match(view.summary, /Not run.*Open Design.*read/i);
  assert.doesNotMatch(view.summary, /opened|workflow prerequisite|private|navigate_workspace/i);
});

test("a refusal without a next step still reads as a sentence", () => {
  const view = describeToolReceipt({
    toolName: "draw_architect_elements",
    text: JSON.stringify({ status: "not-executed", reason: "The user declined this action." }),
    failed: true,
  });
  assert.equal(/[{}"]/.test(view.summary), false);
  assert.match(view.summary, /Not run: The user declined this action\./);
});

test("a failure carrying a plain message is still preferred over the payload", () => {
  const view = describeToolReceipt({ toolName: "save_project", text: JSON.stringify({ text: "Storage is full." }), failed: true });
  assert.equal(view.summary, "Storage is full.");
});

test("unknown structured failures do not leak raw objects or arrays into the chat", () => {
  for (const text of ['{"unexpected":{"internal":"payload"}}', '[{"internal":"payload"}]']) {
    assert.equal(describeToolReceipt({ toolName: 'save_project', text, failed: true }).summary, 'This step failed.');
  }
});

test("the plumbing receipt shows the calculation and its headline, and refuses an incomplete one", () => {
  const schedule = { calculation: "pipe-schedule", status: "draft-unverified", verifiedQuoteEligible: false,
    totals: { totalLengthM: 10.01, orderLengthM: 11 }, issues: [] };
  const summary = summariseReceipt('calculate_draft_plumbing', JSON.stringify(schedule));
  assert.match(summary, /pipe-schedule/);
  assert.match(summary, /11 m ordered/);
  assert.match(summary, /0 issues reported/);
  assert.match(summariseReceipt('calculate_draft_plumbing', JSON.stringify({ ...schedule, issues: [{ kind: 'duplicate-run-id' }] })), /1 issue reported/);
  assert.match(summariseReceipt('calculate_draft_plumbing', JSON.stringify({ ...schedule, calculation: 'gas-supply' })), /gas-supply/);
  assert.match(summariseReceipt('calculate_draft_plumbing', JSON.stringify({ ...schedule, verifiedQuoteEligible: true })), /incomplete/);
  assert.match(summariseReceipt('calculate_draft_plumbing', JSON.stringify({ ...schedule, status: 'verified' })), /incomplete/);
});

// 2026-10-29 (X-14 review): a refused or failed row kept the done title ("Imported a price book") beside its red "not executed"
// sentence, so the row read as done. A row that has not completed says what was attempted, in the permission prompt's words.
import { TOOL_TITLES } from "./permissions.ts";
import { readFileSync } from "node:fs";
test("a refused row says what was attempted, not that it was done; a completed row keeps the done title", () => {
  const refused = describeToolReceipt({ toolName: "import_price_book", failed: true, text: "Same price book import already done; not executed. This exact list was saved at price book library revision 1 and the library has not changed since." });
  assert.equal(refused.status, "failed");
  assert.equal(refused.title, "Import a price book");
  assert.equal(describeToolReceipt({ toolName: "capture_project_backup", failed: true, text: "Same backup already stored; not executed." }).title, "Save a workspace backup");
  assert.equal(describeToolReceipt({ toolName: "draw_architect_elements", failed: true, text: "Same drawing already applied; not executed." }).title, "Draw design elements");
  assert.equal(describeToolReceipt({ toolName: "calculate_draft_roof_area", failed: true, text: "Missing pitch reference." }).title, "Calculate draft roof areas");
  assert.equal(describeToolReceipt({ toolName: "import_price_book", text: JSON.stringify({ bookName: "Timber", revision: 1, rows: 3 }) }).title, "Imported a price book");
  assert.equal(describeToolReceipt({ toolName: "read_project_context", failed: true, text: "App preflight (not a model call)\nblocked", executionOrigin: "app-preflight" }).title, "App preflight (not a model call): Read the project context");
});

test("every tool with a done title has an attempt title, and a tool the permission prompt names uses the prompt's own words", () => {
  const done = describeToolReceipt({ toolName: "web_search", text: "x" }).title;
  assert.equal(done, "Searched the web");
  for (const [name, words] of Object.entries(TOOL_TITLES))
    assert.equal(describeToolReceipt({ toolName: name, failed: true, text: "Refused." }).title, words, name);
  assert.equal(describeToolReceipt({ toolName: "future_tool", failed: true, text: "Refused." }).title, "Future tool");
  const source = readFileSync(new URL("./toolReceipt.ts", import.meta.url), "utf8");
  const keys = (map: string) => [...(source.split(`const ${map}: Record<string, string> = {`)[1] ?? "").split("\n};")[0].matchAll(/^\s+([a-z_]+):/gm)].map((m) => m[1]).sort();
  assert.ok(keys("TITLES").length > 30);
  assert.deepEqual(keys("ATTEMPTS"), keys("TITLES"), "a done title without an attempt title would show the done words on a refused row");
});
