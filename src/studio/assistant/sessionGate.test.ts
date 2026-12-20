import test from "node:test";
import assert from "node:assert/strict";
import { createLiveGateEvaluator, type StudioGateSnapshot } from "./sessionGate.ts";
import { connectAppMcp } from "./mcp.ts";
import { saveScopeChecklistState } from "../scopeChecklist.ts";

function makeMemoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    clear() { data.clear(); },
    getItem(k: string) { return data.has(k) ? data.get(k)! : null; },
    key(i: number) { return [...data.keys()][i] ?? null; },
    removeItem(k: string) { data.delete(k); },
    setItem(k: string, v: string) { data.set(k, String(v)); },
  };
}

function baseSnapshot(overrides: Partial<StudioGateSnapshot> = {}): StudioGateSnapshot {
  return {
    job: {
      id: "proj-gate-1",
      revision: 3,
      documents: [],
      calibrations: [],
      runs: [],
    },
    persistenceHydrated: true,
    persistenceRecoveryBlocked: false,
    persistenceError: null,
    ...overrides,
  };
}

test("createLiveGateEvaluator blocks G0 writes during recovery-blocked state and allows reads", async () => {
  const storage = makeMemoryStorage();
  let executed = 0;
  const evaluator = createLiveGateEvaluator(
    () => baseSnapshot({ persistenceRecoveryBlocked: true }),
    () => storage,
  );
  const session = await connectAppMcp(
    [
      {
        name: "read_project_context",
        description: "Read context",
        inputSchema: { type: "object" },
        execute: async () => ({ content: [{ type: "text", text: '{"ok":true}' }] }),
      },
      {
        name: "draw_architect_elements",
        description: "Draw",
        inputSchema: { type: "object" },
        execute: async () => {
          executed += 1;
          return { content: [{ type: "text", text: '{"saved":true}' }] };
        },
      },
    ],
    { evaluateGate: evaluator },
  );

  try {
    const readRes = await session.client.callTool({ name: "read_project_context", arguments: {} });
    assert.notEqual(readRes.isError, true);

    const blocked = await session.client.callTool({ name: "draw_architect_elements", arguments: {} });
    assert.equal(blocked.isError, true);
    assert.equal(executed, 0);
    const body = JSON.parse((blocked.content as Array<{ text: string }>)[0]!.text);
    assert.equal(body.status, "blocked-by-gate");
    assert.equal(body.blockedBy, "G0_IDENTITY");
  } finally {
    await session.close();
  }
});

test("createLiveGateEvaluator enforces G4 commercial scope gate on material-pdf while permitting dxf", async () => {
  const storage = makeMemoryStorage();
  saveScopeChecklistState("proj-gate-1", {
    jobType: "house",
    overrides: {},
  }, storage);

  let exportCalls = 0;
  const evaluator = createLiveGateEvaluator(() => baseSnapshot(), () => storage);
  const session = await connectAppMcp(
    [
      {
        name: "export_design_file",
        description: "Export",
        inputSchema: { type: "object" },
        execute: async (args) => {
          exportCalls += 1;
          const format = (args as Record<string, unknown>).format;
          return { content: [{ type: "text", text: JSON.stringify({ exported: format }) }] };
        },
      },
    ],
    { evaluateGate: evaluator },
  );

  try {
    const blockedMaterial = await session.client.callTool({
      name: "export_design_file",
      arguments: { format: "material-pdf" },
    });
    assert.equal(blockedMaterial.isError, true);
    assert.equal(exportCalls, 0);
    const body = JSON.parse((blockedMaterial.content as Array<{ text: string }>)[0]!.text);
    assert.equal(body.blockedBy, "G4_COMMERCIAL_SCOPE");

    const allowedDxf = await session.client.callTool({
      name: "export_design_file",
      arguments: { format: "dxf" },
    });
    assert.notEqual(allowedDxf.isError, true);
    assert.equal(exportCalls, 1);
  } finally {
    await session.close();
  }
});

test("createLiveGateEvaluator fails closed (G0_IDENTITY BLOCK) on null snapshot, empty job.id, and whitespace job.id while keeping reads open", async () => {
  const storage = makeMemoryStorage();
  const cases: Array<{ label: string; getSnap: () => StudioGateSnapshot | null }> = [
    { label: "null snapshot", getSnap: () => null },
    {
      label: "empty job.id",
      getSnap: () =>
        baseSnapshot({
          job: { id: "", revision: 1, documents: [], calibrations: [], runs: [] },
        }),
    },
    {
      label: "whitespace job.id",
      getSnap: () =>
        baseSnapshot({
          job: { id: "   ", revision: 1, documents: [], calibrations: [], runs: [] },
        }),
    },
  ];

  for (const c of cases) {
    let executed = 0;
    const evaluator = createLiveGateEvaluator(c.getSnap, () => storage);
    const session = await connectAppMcp(
      [
        {
          name: "read_project_context",
          description: "Read context",
          inputSchema: { type: "object" },
          execute: async () => ({ content: [{ type: "text", text: '{"ok":true}' }] }),
        },
        {
          name: "draw_architect_elements",
          description: "Draw",
          inputSchema: { type: "object" },
          execute: async () => {
            executed += 1;
            return { content: [{ type: "text", text: '{"saved":true}' }] };
          },
        },
        {
          name: "capture_project_backup",
          description: "Backup",
          inputSchema: { type: "object" },
          execute: async () => {
            executed += 1;
            return { content: [{ type: "text", text: '{"saved":true}' }] };
          },
        },
      ],
      { evaluateGate: evaluator },
    );
    try {
      const readRes = await session.client.callTool({ name: "read_project_context", arguments: {} });
      assert.notEqual(readRes.isError, true, `${c.label}: read must remain allowed`);

      const drawRes = await session.client.callTool({ name: "draw_architect_elements", arguments: {} });
      assert.equal(drawRes.isError, true, `${c.label}: draw must fail closed`);
      const drawBody = JSON.parse((drawRes.content as Array<{ text: string }>)[0]!.text);
      assert.equal(drawBody.status, "blocked-by-gate");
      assert.equal(drawBody.blockedBy, "G0_IDENTITY");

      const backupRes = await session.client.callTool({ name: "capture_project_backup", arguments: {} });
      assert.equal(backupRes.isError, true, `${c.label}: backup must fail closed`);
      const backupBody = JSON.parse((backupRes.content as Array<{ text: string }>)[0]!.text);
      assert.equal(backupBody.blockedBy, "G0_IDENTITY");
      assert.equal(executed, 0, `${c.label}: governed tools must never execute`);
    } finally {
      await session.close();
    }
  }
});
