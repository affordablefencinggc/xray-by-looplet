import test from "node:test";
import assert from "node:assert/strict";
import { createDefaultJob } from "../domain.ts";
import type { Pane } from "../store.ts";
import { emptyProject } from "../architect/model.ts";
import { createAppTools, type AppToolPort } from "./appTools.ts";
import { connectAppMcp } from "./mcp.ts";
import {
  ACTIVE_TOOL_STAGES,
  defaultStageForPane,
  filterToolsForStage,
  formatStageBrief,
  type ActiveToolStage,
} from "./stageRouter.ts";
import { GOVERNED_TOOL_CONTRACTS } from "./toolRegistry.ts";
import { emptyPriceBookLibrary, type PriceBookSession } from "../pricing/priceBooks.ts";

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

function emptyPriceSession(jobId: string): PriceBookSession {
  return { value: emptyPriceBookLibrary(jobId), raw: null, blocked: false, error: null };
}

test("progressive stage disclosure cuts exposed tools to focused core + stage subsets", () => {
  const allCount = GOVERNED_TOOL_CONTRACTS.length;
  assert.ok(allCount >= 48);

  const siteTools = filterToolsForStage(GOVERNED_TOOL_CONTRACTS, "site");
  assert.ok(siteTools.length < allCount * 0.4, `Expected focused site stage (<40% of ${allCount}), got ${siteTools.length}`);
  assert.ok(siteTools.some(t => t.name === "update_site_survey"));
  assert.ok(siteTools.some(t => t.name === "switch_stage"));
  assert.equal(siteTools.some(t => t.name === "add_priced_line"), false);
  assert.equal(siteTools.some(t => t.name === "draw_architect_elements"), false);

  const costTools = filterToolsForStage(GOVERNED_TOOL_CONTRACTS, "cost");
  assert.ok(costTools.some(t => t.name === "add_priced_line"));
  assert.ok(costTools.some(t => t.name === "update_scope_checklist"));
  assert.equal(costTools.some(t => t.name === "update_site_survey"), false);

  assert.equal(defaultStageForPane("sketch"), "design");
  assert.equal(defaultStageForPane("cost"), "cost");
  assert.equal(defaultStageForPane("proof"), "handover");
  assert.equal(defaultStageForPane("measure"), "takeoff");

  const brief = formatStageBrief("cost");
  assert.ok(brief.startsWith("[xray:stage-brief]\n"));
  assert.match(brief, /"activeStage":"cost"/);
  assert.ok(ACTIVE_TOOL_STAGES.includes("handover"));
});

test("MCP server emits live notifications/tools/list_changed on stage switch and refuses off-stage tool calls", async () => {
  const job = createDefaultJob();
  const storage = makeMemoryStorage();
  let stageRef: ActiveToolStage = "site";
  let sessionHandle: Awaited<ReturnType<typeof connectAppMcp>> | null = null;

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
    priceBooks: () => emptyPriceSession(job.id),
    getStage: () => stageRef,
    setStage: async nextStage => {
      stageRef = nextStage;
      if (sessionHandle) await sessionHandle.setStage(nextStage);
    },
  };

  const tools = createAppTools(port);
  const changedEvents: Array<{ count: number; stage: ActiveToolStage }> = [];
  sessionHandle = await connectAppMcp(tools, {
    initialStage: "site",
    onToolsChanged: (refreshed, stage) => changedEvents.push({ count: refreshed.length, stage }),
  });

  try {
    // 1. In "site" stage, only core + site tools are listed.
    assert.ok(sessionHandle.tools.some(t => t.name === "update_site_survey"));
    assert.equal(sessionHandle.tools.some(t => t.name === "update_scope_checklist"), false);

    // 2. Trying to call an off-stage tool ("update_scope_checklist" in stage "site") returns stage-mismatch steering.
    const offStage = await sessionHandle.client.callTool({
      name: "update_scope_checklist",
      arguments: { expectedJobId: job.id, jobType: "house" },
    });
    assert.equal(offStage.isError, true);
    const mismatch = JSON.parse((offStage.content as Array<{ type: string; text?: string }>)[0]?.text ?? "{}");
    assert.equal(mismatch.status, "stage-mismatch");
    assert.equal(mismatch.activeStage, "site");
    assert.equal(mismatch.requiredStage, "cost");
    assert.equal(mismatch.next.tool, "switch_stage");
    assert.equal(mismatch.next.args.stage, "cost");

    // 3. Call switch_stage("cost") through real MCP — triggers notifications/tools/list_changed and unlocks cost tools!
    const switched = await sessionHandle.client.callTool({
      name: "switch_stage",
      arguments: { expectedJobId: job.id, stage: "cost" },
    });
    assert.notEqual(switched.isError, true);
    const receipt = JSON.parse((switched.content as Array<{ type: string; text?: string }>)[0]?.text ?? "{}");
    assert.equal(receipt.ok, true);
    assert.equal(receipt.previousStage, "site");
    assert.equal(receipt.activeStage, "cost");
    assert.ok(sessionHandle.getListChangedCount() >= 1, "Expected MCP notifications/tools/list_changed");
    assert.equal(changedEvents.at(-1)?.stage, "cost");
    assert.ok(sessionHandle.tools.some(t => t.name === "update_scope_checklist"));
    assert.equal(sessionHandle.tools.some(t => t.name === "update_site_survey"), false);

    // 4. Now update_scope_checklist succeeds cleanly in "cost" stage!
    const ok = await sessionHandle.client.callTool({
      name: "update_scope_checklist",
      arguments: { expectedJobId: job.id, jobType: "fence" },
    });
    assert.notEqual(ok.isError, true);
  } finally {
    await sessionHandle.close();
  }
});
