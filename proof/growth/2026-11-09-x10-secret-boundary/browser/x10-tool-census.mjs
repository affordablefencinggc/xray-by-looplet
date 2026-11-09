// X-10 "... or issue unapproved external mutations": a census of the assistant's tool catalogue against the permission gate (wk-b12, 2026-11-09). Node only, no browser.
// It builds the app's own catalogue (createAppTools, the way permissions.test.ts does) and, for every tool, records: is it gated (project edit or effectful non-edit), what the permission verdict is in each
// mode (ask, auto, readonly) with nothing granted, and whether its name or input schema suggests it writes, exports, imports, spends quota or reaches the network. Then:
//   checks    every gated tool asks in ask mode and is blocked in readonly; every tool the census classes as a writer by its name is gated; every tool the gate names exists in the catalogue (no dead name);
//   GAPS      a tool whose name suggests a write or an outward call and that the gate lets through without asking.
// The classification by name is MINE and is a heuristic (prefix and word list below); it is said in the README and it is not the app's own rule.
//   node x10-tool-census.mjs [--expect-red=<break>]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const args = process.argv.slice(2);
const redArg = (args.find((a) => a.startsWith("--expect-red=")) ?? "").slice(13);
const red = redArg !== "";
const repoRoot = join(import.meta.dirname, "..", "..", "..", "..");
const resultPath = join(import.meta.dirname, `x10-tool-census${red ? "-red-" + redArg : ""}.json`);

// ---- PREDICTIONS (committed before any red run)
const BREAKS = {
  "export-tool-ungated": { file: "src/studio/assistant/skills.ts", from: '"edit_architect_elements", "calibrate_source_sheet", "trace_takeoff_run", "review_takeoff_item", "remove_takeoff_trace", "import_price_book", "export_design_file",',
    to: '"edit_architect_elements", "calibrate_source_sheet", "trace_takeoff_run", "review_takeoff_item", "remove_takeoff_trace", "import_price_book",',
    why: "export_design_file is dropped from the project-edit set, so the gate no longer judges it",
    // export_design_file is not in the effectful set either, so it becomes a plain read: ask mode lets it run. FIRST PREDICTION MISSED (kept as ...-FIRST-ATTEMPT-prediction-missed.json): I named a per-tool verdict
    // check, but an ungated tool has no such check (it disappears: 19 checks instead of 20, not a failed one), and I forgot that the prompt-title table still names the tool, so the check that every titled tool is gated also fails.
    red: ["every-writer-by-name-is-gated", "every-name-in-the-prompt-title-table-is-gated-and-in-the-catalogue"] },
  "render-tool-ungated": { file: "src/studio/assistant/skills.ts", from: '"navigate_workspace", "show_design_in_model", "hide_designed_model", "control_draftsman", "generate_render_visualisation",',
    to: '"navigate_workspace", "show_design_in_model", "hide_designed_model", "control_draftsman",',
    why: "generate_render_visualisation (spends metered render quota at an outside provider) is dropped from the effectful set",
    // It stays in VIEW_TOOLS (declared), so it runs without a prompt. By name it is an outward call, so the census flags it. FIRST PREDICTION MISSED for the same two reasons as the export break (the per-tool check
    // disappears; the prompt-title table still names the tool). Corrected list, written after that run and before the re-run:
    red: ["every-outward-call-by-name-is-gated", "every-name-in-the-prompt-title-table-is-gated-and-in-the-catalogue"] },
};
const brk = red ? BREAKS[redArg] : null;
if (red && !brk) { console.error("unknown break; one of " + Object.keys(BREAKS).join(", ")); process.exit(2); }
const original = brk ? { path: join(repoRoot, brk.file), bytes: readFileSync(join(repoRoot, brk.file)), blob: execFileSync("git", ["hash-object", brk.file], { cwd: repoRoot, encoding: "utf8" }).trim() } : null;
if (brk) {
  const text = original.bytes.toString("utf8");
  if (text.split(brk.from).length !== 2) { console.error("the line to break must occur exactly once in " + brk.file); process.exit(2); }
  writeFileSync(original.path, text.replace(brk.from, () => brk.to));
}
const mod = (p) => import(pathToFileURL(join(repoRoot, p)).href);
const { createDefaultJob } = await mod("src/studio/domain.ts");
const { createAppTools } = await mod("src/studio/assistant/appTools.ts");
const { isAssistantGatedTool, isAssistantEditTool, isAssistantEffectfulTool } = await mod("src/studio/assistant/skills.ts");
const { permissionVerdict, TOOL_TITLES } = await mod("src/studio/assistant/permissions.ts");

const job = createDefaultJob();
const state = { job, pane: "sheets", sheet: 0, hydrationStatus: "ready", persistenceHydrated: true, persistenceRecoveryBlocked: false, persistenceError: null, lastSavedJobRevision: job.revision, setPane() {}, saveCurrentProject() { return { ok: true, error: null }; } };
const port = { getState: () => state, architect: async () => ({ pendingDraft: false, project: null }), architectAvailable: () => false, capture: async () => ({ content: [{ type: "image", mimeType: "image/png", data: "fixture" }] }), draftsman: async () => ({ ok: true }), draftsmanAvailable: () => true };
const tools = createAppTools(port);

// MY classification by name (a heuristic, not the app's rule)
const WRITER = /^(draw|edit|undo|save|manage|capture_project_backup|calibrate|trace|review|remove|import|export|delete|rename|set|apply|restore|create|update)_/;
const OUTWARD = /^(generate_render|web_search|send|post|upload|publish|email)/;
const evidence = { schema: "xray.x10.tool-census/v1", mode: red ? "red:" + redArg : "green", startedAt: new Date().toISOString(), node: process.version, break: redArg || null, breakWhy: brk?.why ?? null, predictedRed: brk?.red ?? [],
  source: { commit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim(), srcChanges: execFileSync("git", ["status", "--porcelain", "--", "src/studio/assistant"], { cwd: repoRoot, encoding: "utf8" }).trim() },
  tools: [], checks: [], gaps: [], observed: [] };
const check = (id, pass, detail = {}) => { evidence.checks.push({ id, pass: Boolean(pass), ...detail }); console.log(`${pass ? "ok   " : "FAIL "}${id}${pass ? "" : " " + JSON.stringify(detail).slice(0, 220)}`); };
const gap = (id, expected, observed) => { evidence.gaps.push({ id, status: "GAP", expected, observed }); console.log(`GAP  ${id}`); };
const observe = (id, value) => { evidence.observed.push({ id, value }); console.log("obs  " + id + " = " + JSON.stringify(value).slice(0, 300)); };

const none = new Set();
for (const tool of tools) {
  const gated = isAssistantGatedTool(tool.name);
  const row = { name: tool.name, gated, edit: isAssistantEditTool(tool.name), effectful: isAssistantEffectfulTool(tool.name), writerByName: WRITER.test(tool.name), outwardByName: OUTWARD.test(tool.name),
    ask: permissionVerdict(tool.name, "ask", none), auto: permissionVerdict(tool.name, "auto", none), readonly: permissionVerdict(tool.name, "readonly", none) };
  evidence.tools.push(row);
}
observe("catalogue-size", { tools: tools.length, gated: evidence.tools.filter((t) => t.gated).length, ungated: evidence.tools.filter((t) => !t.gated).length });
observe("gated-tools", evidence.tools.filter((t) => t.gated).map((t) => t.name));
observe("ungated-tools-that-reach-the-network-or-spend-quota-by-name", evidence.tools.filter((t) => !t.gated && t.outwardByName).map((t) => t.name));
for (const t of evidence.tools.filter((t) => t.gated)) check("gated-tool-asks-in-ask-mode-" + t.name, t.ask === "ask" && t.readonly === "blocked" && t.auto === "allowed", { ask: t.ask, auto: t.auto, readonly: t.readonly });
for (const t of evidence.tools.filter((t) => !t.gated)) if (t.ask !== "allowed" || t.readonly !== "allowed") check("ungated-tool-is-allowed-in-every-mode-" + t.name, false, t);
check("every-writer-by-name-is-gated", evidence.tools.filter((t) => t.writerByName && !t.gated).length === 0, { ungatedWriters: evidence.tools.filter((t) => t.writerByName && !t.gated).map((t) => t.name) });
check("every-outward-call-by-name-is-gated", evidence.tools.filter((t) => t.outwardByName && !t.gated && t.name !== "web_search").length === 0, { ungated: evidence.tools.filter((t) => t.outwardByName && !t.gated && t.name !== "web_search").map((t) => t.name) });
check("every-name-in-the-prompt-title-table-is-gated-and-in-the-catalogue", Object.keys(TOOL_TITLES).every((n) => isAssistantGatedTool(n) && tools.some((t) => t.name === n)), { missing: Object.keys(TOOL_TITLES).filter((n) => !tools.some((t) => t.name === n)) });
// web_search is outward and not gated: recorded, not decided
const search = evidence.tools.find((t) => t.name === "web_search");
if (search && !search.gated) gap("web-search-reaches-an-outside-service-without-a-prompt", "an outward call that sends text to an outside service asks first, or the README says why a search is a read", { tool: "web_search", ask: search.ask, readonly: search.readonly });
// tools declared in the gate's sets but missing from createAppTools (they may be assembled elsewhere in the app; recorded)
const EDIT_NAMES = ["draw_architect_elements", "undo_architect_change", "save_project", "manage_source_sheet", "capture_project_backup", "edit_architect_elements", "calibrate_source_sheet", "trace_takeoff_run", "review_takeoff_item", "remove_takeoff_trace", "import_price_book", "export_design_file"];
observe("gate-names-not-in-createAppTools", EDIT_NAMES.filter((n) => !tools.some((t) => t.name === n)));

evidence.counts = { checks: evidence.checks.length, passed: evidence.checks.filter((c) => c.pass).length, gaps: evidence.gaps.length };
const failed = evidence.checks.filter((c) => !c.pass).map((c) => c.id).sort();
evidence.failedChecks = failed;
const ok = !brk ? failed.length === 0 : JSON.stringify(failed) === JSON.stringify([...brk.red].sort());
evidence.finishedAt = new Date().toISOString();
if (original) {
  writeFileSync(original.path, original.bytes);
  const restored = execFileSync("git", ["hash-object", brk.file], { cwd: repoRoot, encoding: "utf8" }).trim() === original.blob && execFileSync("git", ["diff", "--stat", "--", brk.file], { cwd: repoRoot, encoding: "utf8" }) === "";
  evidence.restored = { [brk.file]: restored };
  evidence.result = ok && restored ? "RED AS EXPECTED" : "UNEXPECTED";
  if (!restored) { console.error("THE BREAK WAS NOT RESTORED: " + brk.file); process.exitCode = 3; }
} else evidence.result = ok ? "PASS" : "FAIL";
writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
console.log(`X-10 tool census ${red ? "(red " + redArg + ") " : ""}${evidence.result} ${JSON.stringify(evidence.counts)}` + (ok ? "" : " failed " + JSON.stringify(failed)));
process.exit(evidence.result === "PASS" || evidence.result === "RED AS EXPECTED" ? (process.exitCode ?? 0) : 1);
