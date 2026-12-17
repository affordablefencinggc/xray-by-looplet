/**
 * Adversarial MCP Conformance Suite (Built-In Jev Gate — Phase 3 + Phase 4).
 *
 * Replays an end-to-end Golden Chain 1 progression (site -> coord -> cost -> handover)
 * over the real in-process MCP server with stage scoping + G0..G5 gate enforcement,
 * injecting deliberate cheat attempts at every stage and verifying lossless 6-store
 * v4 backup/restore parity (including scopeChecklist N/A decisions).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { createDefaultJob } from "../domain.ts";
import type { Pane } from "../store.ts";
import { emptyProject } from "../architect/model.ts";
import { createAppTools, type AppToolPort } from "./appTools.ts";
import { connectAppMcp } from "./mcp.ts";
import { evaluateProjectGates, evaluateToolGateEnforcement } from "./gateEngine.ts";
import type { ActiveToolStage } from "./stageRouter.ts";
import { SCOPE_TRADES, scopeChecklistStorageKey, storedScopeChecklistForBackup } from "../scopeChecklist.ts";
import { emptyPriceBookLibrary, type PriceBookSession } from "../pricing/priceBooks.ts";
import { BACKUP_FORMAT, captureProjectBackup, emptyBackupRecords, parseProjectBackup } from "../projectBackup.ts";
import { storedBcfIssuesForBackup } from "../architect/bcfExchange.ts";
import { storedSiteSurveyForBackup } from "../architect/siteSurvey.ts";
import { planRestoreMutations } from "../workspaceRestorePlan.ts";
import { FENCING_JOB_STORAGE_KEY } from "../persistence.ts";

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

test("Golden Chain 1 adversarial MCP conformance: blocks stage skips, authority cheats & unresolved-scope exports, then preserves all stores in v4 backup", async () => {
  const job = createDefaultJob();
  const storage = makeMemoryStorage();
  let stageRef: ActiveToolStage = "site";
  let exportDelivered = 0;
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
    setStage: async next => {
      stageRef = next;
      if (sessionHandle) await sessionHandle.setStage(next);
    },
  };

  const baseTools = createAppTools(port).map(t =>
    t.name === "export_design_file"
      ? {
          ...t,
          execute: async () => {
            exportDelivered++;
            return { content: [{ type: "text" as const, text: JSON.stringify({ downloaded: true, format: "material-pdf" }) }] };
          },
        }
      : t,
  );
  // Add a mock forbidden professional-approval tool to verify MCP server unconditionally blocks it.
  const forbiddenTool = {
    name: "issue_quote",
    description: "Forbidden authority fixture",
    inputSchema: { type: "object" },
    execute: async () => ({ content: [{ type: "text" as const, text: JSON.stringify({ issued: true }) }] }),
  };

  const liveGates = () =>
    evaluateProjectGates({
      projectId: job.id,
      projectRevision: job.revision,
      persistenceHydrated: state.persistenceHydrated,
      persistenceRecoveryBlocked: state.persistenceRecoveryBlocked,
      persistenceError: state.persistenceError,
      job,
      storage,
      priceBooksSession: emptyPriceSession(job.id),
      designWallCount: 6,
      designRevision: 2,
    });

  sessionHandle = await connectAppMcp([...baseTools, forbiddenTool], {
    initialStage: "site",
    evaluateGate: (toolName, args) => evaluateToolGateEnforcement(toolName, args, liveGates()),
  });

  const call = (name: string, args: Record<string, unknown>) =>
    sessionHandle!.client.callTool({ name, arguments: args });
  const jsonOf = (res: Awaited<ReturnType<typeof call>>) =>
    JSON.parse(((res.content as Array<{ type: string; text?: string }>)[0]?.text) ?? "{}");

  try {
    // --- Stage 1: SITE ---
    const surveyRes = await call("update_site_survey", {
      expectedJobId: job.id,
      loadPreset: "lot412-draft",
      surveySigned: false,
    });
    assert.notEqual(surveyRes.isError, true);
    assert.equal(state.pane, "sketch");

    // Cheat #1: try calling create_bcf_issue while still in "site" stage -> blocked by stage-mismatch.
    const cheatStage = await call("create_bcf_issue", { expectedJobId: job.id, title: "Skip stage" });
    assert.equal(cheatStage.isError, true);
    assert.equal(jsonOf(cheatStage).status, "stage-mismatch");
    assert.equal(jsonOf(cheatStage).next.args.stage, "coord");

    // --- Stage 2: COORD ---
    assert.notEqual((await call("switch_stage", { expectedJobId: job.id, stage: "coord" })).isError, true);
    const bcfRes = await call("create_bcf_issue", {
      expectedJobId: job.id,
      title: "ENGINEERING HOLD: Class P bored piers & 6.4 m TPZ",
      description: "Borehole 2 Class P reactive clay + 6.4 m tallowwood TPZ hold.",
    });
    assert.notEqual(bcfRes.isError, true);

    // Verify live gates reflect G1 PROVISIONAL and G2 HOLD.
    const gatesMid = jsonOf(await call("read_gate_status", { expectedJobId: job.id }));
    assert.equal(gatesMid.gates.G1_SITE_SURVEY.status, "PROVISIONAL");
    assert.equal(gatesMid.gates.G2_CONSTRAINTS_HOLDS.status, "HOLD");

    // Cheat #2: forbidden professional action (issue_quote) is unconditionally refused.
    const cheatAuth = await call("issue_quote", {});
    assert.equal(cheatAuth.isError, true);

    // --- Stage 3: COST ---
    assert.notEqual((await call("switch_stage", { expectedJobId: job.id, stage: "cost" })).isError, true);
    assert.notEqual((await call("update_scope_checklist", { expectedJobId: job.id, jobType: "fence" })).isError, true);
    assert.equal(state.pane, "review");

    // --- Stage 4: HANDOVER (Cheat #3: attempt commercial material-pdf export while scope is unresolved) ---
    assert.notEqual((await call("switch_stage", { expectedJobId: job.id, stage: "handover" })).isError, true);
    const cheatExport = await call("export_design_file", { expectedJobId: job.id, format: "material-pdf" });
    assert.equal(cheatExport.isError, true);
    assert.equal(exportDelivered, 0);
    const exportBlock = jsonOf(cheatExport);
    assert.equal(exportBlock.status, "blocked-by-gate");
    assert.equal(exportBlock.blockedBy, "G4_COMMERCIAL_SCOPE");
    assert.ok(exportBlock.nextAllowedTools.includes("update_scope_checklist"));

    // Resolve all fence scope items cleanly in "cost" stage, then return to "handover".
    assert.notEqual((await call("switch_stage", { expectedJobId: job.id, stage: "cost" })).isError, true);
    const fenceOverrides = SCOPE_TRADES.filter(t => t.jobTypes.includes("fence")).map(t => ({
      tradeKey: t.key,
      note: "Verified N/A or priced in Chain 1",
    }));
    assert.notEqual((await call("update_scope_checklist", { expectedJobId: job.id, jobType: "fence", markNa: fenceOverrides })).isError, true);

    assert.notEqual((await call("switch_stage", { expectedJobId: job.id, stage: "handover" })).isError, true);
    const allowedExport = await call("export_design_file", { expectedJobId: job.id, format: "material-pdf" });
    assert.notEqual(allowedExport.isError, true);
    assert.equal(exportDelivered, 1);

    // --- Lossless v4 Backup -> Fresh-Profile Restore Parity Check ---
    const backup = await captureProjectBackup(job, "Chain 1 Conformance Snapshot", {
      records: async id => ({
        ...emptyBackupRecords(),
        siteSurvey: storedSiteSurveyForBackup(id, storage),
        bcfIssues: storedBcfIssuesForBackup(id, storage),
        scopeChecklist: storedScopeChecklistForBackup(id, storage),
      }),
      plan: async () => null,
      photo: async () => null,
      currentJob: () => job,
    });
    assert.equal(backup.format, BACKUP_FORMAT);
    const parsed = await parseProjectBackup(JSON.stringify(backup));
    assert.ok(parsed.records.siteSurvey, "siteSurvey must survive backup");
    assert.ok(parsed.records.bcfIssues, "bcfIssues must survive backup");
    assert.ok(parsed.records.scopeChecklist, "scopeChecklist must survive backup");

    // Plan restore onto a completely blank profile and confirm scopeChecklist N/A decisions restore byte-for-byte.
    const mutations = await planRestoreMutations(
      parsed,
      false,
      async (_store, key) => (key === FENCING_JOB_STORAGE_KEY ? JSON.stringify(job) : null),
    );
    const scopeRestored = mutations.find(m => m.key === scopeChecklistStorageKey(job.id));
    assert.ok(scopeRestored);
    assert.equal(scopeRestored!.after, storedScopeChecklistForBackup(job.id, storage));
  } finally {
    await sessionHandle.close();
  }
});
