import test from "node:test";
import assert from "node:assert/strict";
import {
  ALWAYS_OPEN_PLUMBING_TOOLS,
  MCP_TOOL_GROUPS,
  XRAY_ENGINEERING_PLAYBOOK,
  defaultGovernancePolicy,
  evaluateMcpGovernanceCall,
  filterToolsByGovernance,
  groupForTool,
} from "./mcpGovernance.ts";
import { GOVERNED_TOOL_CONTRACTS } from "./toolRegistry.ts";

test("every governed X-Ray tool maps deterministically to a known group or always-open plumbing", () => {
  const validGroups = new Set(MCP_TOOL_GROUPS.map((g) => g.key));
  for (const contract of GOVERNED_TOOL_CONTRACTS) {
    const group = groupForTool(contract.name);
    if (group === null) {
      assert.ok(ALWAYS_OPEN_PLUMBING_TOOLS.has(contract.name), `${contract.name} mapped null without plumbing entry`);
    } else {
      assert.ok(validGroups.has(group), `Unknown group ${group} for ${contract.name}`);
    }
  }
  assert.equal(groupForTool("run_structural_analysis"), "engineering_solvers");
  assert.equal(groupForTool("generate_parametric_tower"), "author_design");
  assert.equal(groupForTool("run_qs_cost_plan"), "qs_costing");
  assert.equal(groupForTool("unknown_future_tool"), "author_design"); // fail-closed
});

test("Grant Level defaults fail-closed (read) and blocks all external write tools while keeping reads and plumbing open", () => {
  const policy = defaultGovernancePolicy();
  assert.equal(policy.grantLevel, "read", "External MCP connections must default fail-closed to read-only");
  assert.equal(evaluateMcpGovernanceCall("read_project_context", policy, { isExternalClient: true }).action, "proceed");
  assert.equal(evaluateMcpGovernanceCall("run_qs_cost_plan", policy, { isExternalClient: true }).action, "proceed");
  assert.equal(evaluateMcpGovernanceCall("xray_bootstrap", policy, { isExternalClient: true }).action, "proceed");

  for (const writeTool of ["generate_parametric_tower", "run_mep_coordination"]) {
    const blocked = evaluateMcpGovernanceCall(writeTool, policy, { isExternalClient: true });
    assert.equal(blocked.action, "refuse");
    if (blocked.action === "refuse") {
      assert.equal(blocked.code, "GRANT_LEVEL_READ_ONLY");
      assert.match(blocked.message, /Read-only/);
    }
  }

  const filtered = filterToolsByGovernance(
    [{ name: "xray_bootstrap" }, { name: "run_qs_cost_plan" }, { name: "generate_parametric_tower" }, { name: "run_mep_coordination" }],
    policy,
    { isExternalClient: true },
  );
  assert.deepEqual(
    filtered.map((t) => t.name),
    ["xray_bootstrap", "run_qs_cost_plan"],
  );
});

test("Tool Group off hides and refuses calls; ask and Plan Mode turn writes into non-destructive previews", () => {
  const base = defaultGovernancePolicy();
  const offPolicy = { ...base, groupLevels: { ...base.groupLevels, author_design: "off" as const } };
  const offDecision = evaluateMcpGovernanceCall("draw_architect_elements", offPolicy);
  assert.equal(offDecision.action, "refuse");
  if (offDecision.action === "refuse") assert.equal(offDecision.code, "TOOL_GROUP_OFF");
  assert.equal(
    filterToolsByGovernance([{ name: "draw_architect_elements" }, { name: "read_project_context" }], offPolicy).length,
    1,
  );

  const askPolicy = { ...base, groupLevels: { ...base.groupLevels, engineering_solvers: "ask" as const } };
  const askDecision = evaluateMcpGovernanceCall("run_structural_analysis", askPolicy);
  assert.equal(askDecision.action, "preview");
  if (askDecision.action === "preview") assert.equal(askDecision.code, "TOOL_GROUP_ASK");

  const planPolicy = { ...base, planMode: true };
  const planDecision = evaluateMcpGovernanceCall("generate_parametric_tower", planPolicy);
  assert.equal(planDecision.action, "preview");
  if (planDecision.action === "preview") assert.equal(planDecision.code, "PLAN_MODE_ACTIVE");
  assert.equal(evaluateMcpGovernanceCall("run_code_compliance_audit", planPolicy).action, "proceed");
  assert.ok(XRAY_ENGINEERING_PLAYBOOK.recipes.high_rise_enterprise_tower.steps.length >= 6);
});
