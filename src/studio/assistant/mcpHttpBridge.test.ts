import test from "node:test";
import assert from "node:assert/strict";
import { buildExternalToolDescriptors, executeExternalMcpBridgeCall } from "./mcpHttpBridge.ts";
import { defaultGovernancePolicy } from "./mcpGovernance.ts";

function parseTextPayload(result: unknown): Record<string, unknown> {
  const res = result as { content?: Array<{ type: string; text?: string }> };
  const text = res.content?.[0]?.text ?? "{}";
  return JSON.parse(text) as Record<string, unknown>;
}

test("buildExternalToolDescriptors annotates read-only vs write tools accurately", () => {
  const descriptors = buildExternalToolDescriptors([
    { name: "xray_bootstrap", description: "Bootstrap", inputSchema: { type: "object" } },
    { name: "read_project_context", description: "Read context", inputSchema: { type: "object" } },
    { name: "get_run_state", description: "Read run state", inputSchema: { type: "object" } },
    { name: "generate_parametric_tower", description: "Generate tower", inputSchema: { type: "object" } },
    { name: "run_structural_analysis", description: "Structural", inputSchema: { type: "object" } },
    { name: "web_search", description: "Search", inputSchema: { type: "object" } },
  ]);

  const byName = new Map(descriptors.map((d) => [d.name, d]));
  assert.equal(byName.get("xray_bootstrap")?.annotations.readOnlyHint, true);
  assert.equal(byName.get("read_project_context")?.annotations.readOnlyHint, true);
  assert.equal(byName.get("get_run_state")?.annotations.readOnlyHint, true);
  assert.equal(byName.get("generate_parametric_tower")?.annotations.readOnlyHint, false);
  assert.equal(byName.get("run_structural_analysis")?.annotations.readOnlyHint, false);
  assert.equal(byName.get("web_search")?.annotations.openWorldHint, true);
});

test("executeExternalMcpBridgeCall blocks writes under read-only grantLevel while allowing reads", async () => {
  let called = 0;
  const writeResult = (await executeExternalMcpBridgeCall(
    {
      callId: "c1",
      name: "generate_parametric_tower",
      arguments: { levels: 20 },
      grantLevel: "read",
      planMode: false,
    },
    {
      getPolicy: () => defaultGovernancePolicy(),
      callTool: async () => {
        called += 1;
        return { content: [{ type: "text", text: '{"ok":true}' }] };
      },
    },
  )) as { isError?: boolean };

  assert.equal(called, 0);
  assert.equal(writeResult.isError, true);
  assert.equal(parseTextPayload(writeResult).code, "GRANT_LEVEL_READ_ONLY");

  const readResult = (await executeExternalMcpBridgeCall(
    {
      callId: "c2",
      name: "read_project_context",
      arguments: {},
      grantLevel: "read",
      planMode: false,
    },
    {
      getPolicy: () => defaultGovernancePolicy(),
      callTool: async (name) => {
        called += 1;
        return { content: [{ type: "text", text: JSON.stringify({ ok: true, tool: name }) }] };
      },
    },
  )) as { isError?: boolean };

  assert.equal(called, 1);
  assert.equal(readResult.isError, undefined);
  assert.equal(parseTextPayload(readResult).tool, "read_project_context");
});

test("executeExternalMcpBridgeCall enforces Tool Groups (off) and Plan Mode brake", async () => {
  let called = 0;
  const disabledPolicy = defaultGovernancePolicy();
  disabledPolicy.groupLevels.author_design = "off";

  const offResult = (await executeExternalMcpBridgeCall(
    {
      callId: "c3",
      name: "generate_parametric_tower",
      arguments: { levels: 15 },
      grantLevel: "drafts",
      planMode: false,
    },
    {
      getPolicy: () => disabledPolicy,
      callTool: async () => {
        called += 1;
        return { content: [{ type: "text", text: '{"ok":true}' }] };
      },
    },
  )) as { isError?: boolean };

  assert.equal(called, 0);
  assert.equal(offResult.isError, true);
  assert.equal(parseTextPayload(offResult).code, "TOOL_GROUP_OFF");

  const planResult = (await executeExternalMcpBridgeCall(
    {
      callId: "c4",
      name: "generate_parametric_tower",
      arguments: { levels: 15, name: "Preview Tower" },
      grantLevel: "drafts",
      planMode: true,
    },
    {
      getPolicy: () => defaultGovernancePolicy(),
      callTool: async () => {
        called += 1;
        return { content: [{ type: "text", text: '{"ok":true}' }] };
      },
    },
  )) as { isError?: boolean };

  assert.equal(called, 0);
  assert.equal(planResult.isError, undefined);
  const planBody = parseTextPayload(planResult);
  assert.equal(planBody.code, "PLAN_MODE_ACTIVE");
  assert.equal(planBody.applied, false);
  assert.equal(planBody.planMode, true);
});

test("executeExternalMcpBridgeCall blocks forbidden authority tools and runs pointer choreography on drafts", async () => {
  let called = 0;
  const forbidden = (await executeExternalMcpBridgeCall(
    {
      callId: "c5",
      name: "issue_quote",
      arguments: {},
      grantLevel: "drafts",
      planMode: false,
    },
    {
      getPolicy: () => defaultGovernancePolicy(),
      callTool: async () => {
        called += 1;
        return { content: [{ type: "text", text: "{}" }] };
      },
    },
  )) as { isError?: boolean };

  assert.equal(called, 0);
  assert.equal(forbidden.isError, true);

  const events: string[] = [];
  const allowed = (await executeExternalMcpBridgeCall(
    {
      callId: "c6",
      name: "run_qs_cost_plan",
      arguments: { projectId: "demo-1" },
      grantLevel: "drafts",
      planMode: false,
    },
    {
      getPolicy: () => defaultGovernancePolicy(),
      callTool: async (name, args) => {
        called += 1;
        events.push(`call:${name}:${String(args.projectId)}`);
        return { content: [{ type: "text", text: JSON.stringify({ ok: true, grandTotalIncGstAud: 53530000 }) }] };
      },
      onToolStart: (name) => events.push(`start:${name}`),
      onToolEnd: (name, isError) => events.push(`end:${name}:${isError}`),
    },
  )) as { isError?: boolean };

  assert.equal(called, 1);
  assert.equal(allowed.isError, undefined);
  assert.deepEqual(events, [
    "start:run_qs_cost_plan",
    "call:run_qs_cost_plan:demo-1",
    "end:run_qs_cost_plan:false",
  ]);
  assert.equal(parseTextPayload(allowed).grandTotalIncGstAud, 53530000);
});
