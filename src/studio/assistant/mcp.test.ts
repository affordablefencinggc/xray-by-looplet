import test from 'node:test';
import assert from 'node:assert/strict';
import { connectAppMcp } from './mcp.ts';
import { defaultGovernancePolicy, type McpGovernancePolicy } from './mcpGovernance.ts';

test('real MCP handshake discovers and calls a tool with its arguments', async () => {
  let received: unknown;
  const session = await connectAppMcp([{ name: 'measure', description: 'Measure fixture', inputSchema: { type: 'object', properties: { length: { type: 'number' } } }, execute: async args => { received = args; return { content: [{ type: 'text', text: 'Length: 4 m' }] }; } }]);
  try {
    assert.equal(session.client.getServerVersion()?.name, 'xray-workspace');
    assert.equal(session.tools[0].name, 'measure');
    const result = await session.client.callTool({ name: 'measure', arguments: { length: 4 } });
    assert.deepEqual(received, { length: 4 });
    assert.deepEqual(result.content, [{ type: 'text', text: 'Length: 4 m' }]);
    await assert.rejects(session.client.callTool({ name: 'missing', arguments: {} }), /Unknown/);
  } finally { await session.close(); }
});
test('tool failures remain MCP errors, never successful operations', async () => {
  const session = await connectAppMcp([{ name: 'save', description: 'Refused save', inputSchema: { type: 'object' }, execute: async () => { throw Error('Revision changed'); } }]);
  try { const result = await session.client.callTool({ name: 'save' }); assert.equal(result.isError, true); assert.match(JSON.stringify(result.content), /Revision changed/); }
  finally { await session.close(); }
});

test('raw MCP clients cannot bypass the professional authority gate', async () => {
  let issued = 0;
  const session = await connectAppMcp([{ name: 'issue_instruction', description: 'Issue fixture', inputSchema: { type: 'object' }, execute: async () => { issued++; return { content: [] }; } }]);
  try {
    const result = await session.client.callTool({ name: 'issue_instruction', arguments: { approved: true, role: 'engineer' } });
    assert.equal(result.isError, true); assert.equal(issued, 0);
    assert.match(JSON.stringify(result.content), /verified human authority/);
  } finally { await session.close(); }
});

test('connectAppMcp enforces live Grant Level, Tool Groups and Plan Mode brake on tools/list and tools/call', async () => {
  let runs = 0;
  let policy: McpGovernancePolicy = { ...defaultGovernancePolicy(), grantLevel: 'read' };
  const session = await connectAppMcp(
    [
      { name: 'xray_bootstrap', description: 'Bootstrap', inputSchema: { type: 'object' }, execute: async () => ({ content: [{ type: 'text', text: '{"ok":true}' }] }) },
      { name: 'generate_parametric_tower', description: 'Tower', inputSchema: { type: 'object' }, execute: async () => { runs++; return { content: [{ type: 'text', text: '{"saved":true}' }] }; } },
    ],
    { getGovernancePolicy: () => policy, isExternalClient: true },
  );
  try {
    assert.deepEqual(session.tools.map(t => t.name), ['xray_bootstrap']);
    const refused = await session.client.callTool({ name: 'generate_parametric_tower', arguments: {} });
    assert.equal(refused.isError, true);
    assert.match(JSON.stringify(refused.content), /GRANT_LEVEL_READ_ONLY/);
    assert.equal(runs, 0);

    // Switch to drafts + Plan Mode brake -> tool is visible, call returns non-destructive preview without running!
    policy = { ...defaultGovernancePolicy(), grantLevel: 'drafts', planMode: true };
    const refreshed = await session.refreshTools();
    assert.deepEqual(refreshed.map(t => t.name), ['xray_bootstrap', 'generate_parametric_tower']);
    const preview = await session.client.callTool({ name: 'generate_parametric_tower', arguments: { name: 'Preview Tower' } });
    assert.notEqual(preview.isError, true);
    assert.match(JSON.stringify(preview.content), /PLAN_MODE_ACTIVE/);
    assert.equal(runs, 0);

    // Turn Plan Mode off -> tool runs cleanly!
    policy = { ...defaultGovernancePolicy(), grantLevel: 'drafts', planMode: false };
    const executed = await session.client.callTool({ name: 'generate_parametric_tower', arguments: { name: 'Real Tower' } });
    assert.notEqual(executed.isError, true);
    assert.equal(runs, 1);
  } finally { await session.close(); }
});
