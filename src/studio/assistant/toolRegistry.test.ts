import test from "node:test";
import assert from "node:assert/strict";
import { createDefaultJob } from "../domain.ts";
import type { Pane } from "../store.ts";
import { emptyProject } from "../architect/model.ts";
import { createAppTools, type AppToolPort } from "./appTools.ts";
import {
  GOVERNED_TOOL_CONTRACTS,
  assertRegistryCoversAppTools,
  buildPermissionTitles,
  buildReceiptDictionaries,
  getToolContract,
  getToolsByStage,
} from "./toolRegistry.ts";
import { isAssistantEditTool, isAssistantEffectfulTool, isAssistantGatedTool } from "./skills.ts";
import { TOOL_TITLES } from "./permissions.ts";
import { emptyWorkflow, nextToolStep, recordWorkflowResult, type RoutingContext } from "./workflowRouting.ts";

function makeMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    clear() { map.clear(); },
    getItem(k: string) { return map.has(k) ? map.get(k)! : null; },
    key(i: number) { return [...map.keys()][i] ?? null; },
    removeItem(k: string) { map.delete(k); },
    setItem(k: string, v: string) { map.set(k, v); },
  };
}

function makeFixture() {
  const job = createDefaultJob();
  const storage = makeMemoryStorage();
  const state = {
    job,
    pane: "overview" as Pane,
    sheet: 0,
    hydrationStatus: "ready",
    persistenceHydrated: true,
    persistenceRecoveryBlocked: false,
    persistenceError: null as string | null,
    lastSavedJobRevision: job.revision as number | null,
    setPane(pane: Pane) { state.pane = pane; },
    saveCurrentProject() { return { ok: true, error: null as string | null }; },
  };
  const port: AppToolPort = {
    getState: () => state,
    architect: async () => ({ pendingDraft: false, project: emptyProject(job.id) }),
    architectAvailable: () => false,
    capture: async () => ({ content: [{ type: "image", mimeType: "image/png", data: "fixture" }] }),
    storage,
  };
  return { state, storage, tools: createAppTools(port) };
}

test("declarative tool registry covers 100% of createAppTools with zero duplicate names", () => {
  const { tools } = makeFixture();
  const names = tools.map(t => t.name);
  assert.doesNotThrow(() => assertRegistryCoversAppTools(names));

  const registryNames = GOVERNED_TOOL_CONTRACTS.map(c => c.name);
  assert.equal(new Set(registryNames).size, registryNames.length, "Duplicate tool names in GOVERNED_TOOL_CONTRACTS");

  assert.throws(
    () => assertRegistryCoversAppTools([...names, "rogue_ungated_tool"]),
    /Unregistered MCP tools found.*rogue_ungated_tool/,
  );
});

test("skills.ts, permissions.ts and toolReceipt.ts all derive cleanly from toolRegistry.ts", () => {
  const permTitles = buildPermissionTitles();
  assert.deepEqual(TOOL_TITLES, permTitles);

  const receipts = buildReceiptDictionaries();
  for (const contract of GOVERNED_TOOL_CONTRACTS) {
    assert.equal(receipts.titles[contract.name], contract.doneTitle);
    assert.equal(receipts.attempts[contract.name], contract.attemptTitle);
    assert.equal(isAssistantEditTool(contract.name), contract.kind === "edit", contract.name);
    assert.equal(isAssistantEffectfulTool(contract.name), contract.kind === "effectful", contract.name);
    assert.equal(isAssistantGatedTool(contract.name), contract.kind !== "read", contract.name);
    if (contract.kind !== "read") {
      assert.equal(TOOL_TITLES[contract.name], contract.attemptTitle, contract.name);
    }
  }

  assert.ok(getToolsByStage("core").some(c => c.name === "read_gate_status"));
  assert.ok(getToolsByStage("site").some(c => c.name === "update_site_survey"));
  assert.ok(getToolsByStage("cost").some(c => c.name === "add_priced_line"));
});

test("form tools declare autoOpenPaneOnWrite and auto-navigate to their live pane before writing", async () => {
  const { state, tools } = makeFixture();
  const run = (name: string, args: unknown) => tools.find(t => t.name === name)!.execute(args);

  assert.equal(getToolContract("update_site_survey")?.pane, "sketch");
  assert.equal(getToolContract("update_scope_checklist")?.pane, "review");
  assert.equal(getToolContract("add_priced_line")?.pane, "cost");

  state.pane = "overview";
  const surveyRes = await run("update_site_survey", { expectedJobId: state.job.id, lotPlan: "Lot 412 RP214890", council: "City of Gold Coast" });
  assert.notEqual(surveyRes.isError, true);
  assert.equal(state.pane, "sketch");

  const scopeRes = await run("update_scope_checklist", { expectedJobId: state.job.id, jobType: "house" });
  assert.notEqual(scopeRes.isError, true);
  assert.equal(state.pane, "review");

  // Pending trace blocks unsafe auto-pane switching.
  state.pane = "measure";
  (state as { pending?: unknown[] }).pending = [{ x: 1, y: 2 }];
  await run("create_bcf_issue", { expectedJobId: state.job.id, title: "HOLD: verify datum" });
  assert.equal(state.pane, "measure");
});

test("workflowRouting enforces read_price_books before add_priced_line and import_price_book", () => {
  const c: RoutingContext = {
    projectId: "job-1",
    projectRevision: 1,
    designRevision: 1,
    sourceKey: "src-1",
    sheet: 0,
    architectReady: false,
    pane: "cost",
    renderedSceneSha256: null,
  };

  let wf = emptyWorkflow();
  wf = recordWorkflowResult(wf, "read_workflow_route", { expectedJobId: "job-1", workflow: "inspect" }, { content: [{ type: "text", text: "{}" }] }, c, c);
  wf = recordWorkflowResult(wf, "read_project_context", {}, { content: [{ type: "text", text: JSON.stringify({ projectId: "job-1", projectRevision: 1 }) }] }, c, c);

  // Attempting to add_priced_line before reading price books is steered to read_price_books.
  const pre = nextToolStep(wf, "add_priced_line", { expectedJobId: "job-1" }, c);
  assert.equal(pre?.tool, "read_price_books");

  // Attempting read_gate_status passes straight through as an unbound read.
  assert.equal(nextToolStep(emptyWorkflow(), "read_gate_status", { expectedJobId: "job-1" }, c), null);

  // After reading price books, add_priced_line is unblocked.
  wf = recordWorkflowResult(wf, "read_price_books", { expectedJobId: "job-1" }, { content: [{ type: "text", text: JSON.stringify({ books: [] }) }] }, c, c);
  assert.equal(nextToolStep(wf, "add_priced_line", { expectedJobId: "job-1" }, c), null);
});
