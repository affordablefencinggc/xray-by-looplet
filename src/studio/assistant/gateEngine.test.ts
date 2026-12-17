import test from "node:test";
import assert from "node:assert/strict";
import { createDefaultJob } from "../domain.ts";
import type { Pane } from "../store.ts";
import { emptyProject } from "../architect/model.ts";
import { createAppTools, type AppToolPort } from "./appTools.ts";
import { connectAppMcp } from "./mcp.ts";
import {
  evaluateProjectGates,
  evaluateToolGateEnforcement,
  formatGateBrief,
} from "./gateEngine.ts";
import { describeToolReceipt } from "./toolReceipt.ts";
import { executeCreateBcfIssue, executeUpdateScopeChecklist, executeUpdateSiteSurvey } from "./formTools.ts";
import { SCOPE_TRADES } from "../scopeChecklist.ts";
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
  return {
    value: emptyPriceBookLibrary(jobId),
    raw: null,
    blocked: false,
    error: null,
  };
}

test("evaluateProjectGates computes accurate G0..G5 states from live persisted stores", () => {
  const job = createDefaultJob();
  const storage = makeMemoryStorage();

  // Baseline blank project: G0 PASS, G1 HOLD (no survey), G2 PASS (0 holds), G3 HOLD (0 walls), G4 HOLD (0 lines), G5 PASS.
  const blank = evaluateProjectGates({
    projectId: job.id,
    projectRevision: job.revision,
    persistenceHydrated: true,
    persistenceRecoveryBlocked: false,
    persistenceError: null,
    job,
    storage,
    priceBooksSession: emptyPriceSession(job.id),
    designWallCount: 0,
    designRevision: 1,
  });
  assert.equal(blank.gates.G0_IDENTITY.status, "PASS");
  assert.equal(blank.gates.G1_SITE_SURVEY.status, "HOLD");
  assert.equal(blank.gates.G2_CONSTRAINTS_HOLDS.status, "PASS");
  assert.equal(blank.gates.G3_GEOMETRY_SCALE.status, "HOLD");
  assert.equal(blank.gates.G4_COMMERCIAL_SCOPE.status, "HOLD");
  assert.equal(blank.gates.G5_BACKUP_PARITY.status, "PASS");

  // Add unsigned survey + Engineering Hold BCF + active house scope checklist.
  executeUpdateSiteSurvey(job.id, { expectedJobId: job.id, loadPreset: "lot412-draft", surveySigned: false }, storage);
  executeCreateBcfIssue(job.id, { expectedJobId: job.id, title: "ENGINEERING HOLD: Class P bored piers", description: "Class P reactive clay requires RPEQ bored piers." }, { storage, design: emptyProject(job.id) });
  executeUpdateScopeChecklist(job.id, { expectedJobId: job.id, jobType: "house" }, storage);

  const mid = evaluateProjectGates({
    projectId: job.id,
    projectRevision: job.revision,
    persistenceHydrated: true,
    persistenceRecoveryBlocked: false,
    persistenceError: null,
    job,
    storage,
    priceBooksSession: emptyPriceSession(job.id),
    designWallCount: 8,
    designRevision: 2,
  });
  assert.equal(mid.gates.G1_SITE_SURVEY.status, "PROVISIONAL");
  assert.equal(mid.gates.G2_CONSTRAINTS_HOLDS.status, "HOLD");
  assert.equal(mid.gates.G3_GEOMETRY_SCALE.status, "PASS");
  assert.equal(mid.gates.G4_COMMERCIAL_SCOPE.status, "HOLD");
  assert.ok(Number(mid.gates.G4_COMMERCIAL_SCOPE.metrics.unresolvedScopeCount) > 0);

  const brief = formatGateBrief(mid);
  assert.ok(brief.startsWith("[xray:gate-vector]\n"));
  assert.match(brief, /G4_COMMERCIAL_SCOPE/);
});

test("adversarial MCP gate enforcement blocks material-pdf export while scope items remain unresolved, then passes once cleared", async () => {
  const job = createDefaultJob();
  const storage = makeMemoryStorage();
  executeUpdateScopeChecklist(job.id, { expectedJobId: job.id, jobType: "fence" }, storage);

  let exportExecuted = 0;
  const currentVector = () => evaluateProjectGates({
    projectId: job.id,
    projectRevision: job.revision,
    persistenceHydrated: true,
    persistenceRecoveryBlocked: false,
    persistenceError: null,
    job,
    storage,
    priceBooksSession: emptyPriceSession(job.id),
    designWallCount: 4,
    designRevision: 2,
  });

  const session = await connectAppMcp(
    [
      {
        name: "export_design_file",
        description: "Fixture export",
        inputSchema: { type: "object" },
        execute: async () => {
          exportExecuted++;
          return { content: [{ type: "text", text: JSON.stringify({ downloaded: true }) }] };
        },
      },
    ],
    {
      evaluateGate: (toolName, args) => evaluateToolGateEnforcement(toolName, args, currentVector()),
    },
  );

  try {
    // 1. Cheat attempt: try to export material-pdf while fence scope checklist has unresolved trades.
    const blocked = await session.client.callTool({
      name: "export_design_file",
      arguments: { expectedJobId: job.id, format: "material-pdf" },
    });
    assert.equal(blocked.isError, true);
    assert.equal(exportExecuted, 0, "Handler must NOT execute when blocked by G4 gate");

    const rawText = (blocked.content as Array<{ type: string; text?: string }>)[0]?.text ?? "";
    const packet = JSON.parse(rawText);
    assert.equal(packet.status, "blocked-by-gate");
    assert.equal(packet.blockedBy, "G4_COMMERCIAL_SCOPE");
    assert.ok(packet.nextAllowedTools.includes("update_scope_checklist"));

    // Plain-English UI receipt must NEVER leak raw JSON braces.
    const uiReceipt = describeToolReceipt({ toolName: "export_design_file", text: rawText, failed: true });
    assert.equal(uiReceipt.status, "failed");
    assert.doesNotMatch(uiReceipt.summary, /[{}]/);
    assert.match(uiReceipt.summary, /Blocked by project gate/i);

    // 2. Clear all fence scope trades explicitly via update_scope_checklist.
    const fenceKeys = SCOPE_TRADES.filter(t => t.jobTypes.includes("fence")).map(t => ({ tradeKey: t.key, note: "Verified N/A" }));
    executeUpdateScopeChecklist(job.id, { expectedJobId: job.id, jobType: "fence", markNa: fenceKeys }, storage);

    // 3. Re-try export_design_file: now permitted!
    const allowed = await session.client.callTool({
      name: "export_design_file",
      arguments: { expectedJobId: job.id, format: "material-pdf" },
    });
    assert.notEqual(allowed.isError, true);
    assert.equal(exportExecuted, 1);
  } finally {
    await session.close();
  }
});

test("adversarial MCP gate enforcement blocks writes & backups when G0_IDENTITY is recovery-blocked", async () => {
  const job = createDefaultJob();
  const storage = makeMemoryStorage();
  let backupExecuted = 0;

  const blockedVector = evaluateProjectGates({
    projectId: job.id,
    projectRevision: job.revision,
    persistenceHydrated: true,
    persistenceRecoveryBlocked: true,
    persistenceError: null,
    job,
    storage,
    priceBooksSession: emptyPriceSession(job.id),
  });

  const session = await connectAppMcp(
    [
      {
        name: "capture_project_backup",
        description: "Fixture backup",
        inputSchema: { type: "object" },
        execute: async () => {
          backupExecuted++;
          return { content: [{ type: "text", text: "{}" }] };
        },
      },
    ],
    {
      evaluateGate: (toolName, args) => evaluateToolGateEnforcement(toolName, args, blockedVector),
    },
  );

  try {
    const res = await session.client.callTool({ name: "capture_project_backup", arguments: { expectedJobId: job.id, name: "Should block" } });
    assert.equal(res.isError, true);
    assert.equal(backupExecuted, 0);
    const body = JSON.parse((res.content as Array<{ type: string; text?: string }>)[0]?.text ?? "{}");
    assert.equal(body.blockedBy, "G0_IDENTITY");
    assert.equal(body.severity, "BLOCK");
  } finally {
    await session.close();
  }
});

test("read_gate_status tool executes over real MCP and produces a plain-English receipt", async () => {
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
    priceBooks: () => emptyPriceSession(job.id),
  };
  const tools = createAppTools(port);
  const gateTool = tools.find(t => t.name === "read_gate_status")!;
  const res = await gateTool.execute({ expectedJobId: job.id });
  assert.notEqual(res.isError, true);
  const rawText = res.content[0]?.type === "text" ? res.content[0].text : "";
  const parsed = JSON.parse(rawText);
  assert.equal(parsed.version, "xray.gates/1");
  assert.equal(parsed.totalGates, 6);

  const uiReceipt = describeToolReceipt({ toolName: "read_gate_status", text: rawText });
  assert.equal(uiReceipt.title, "Checked project readiness gates");
  assert.match(uiReceipt.summary, /\d+\/6 gates passed/);
  assert.doesNotMatch(uiReceipt.summary, /[{}]/);
});
