import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { CallToolRequestSchema, ListToolsRequestSchema, ToolListChangedNotificationSchema, type Tool, type CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { checkProfessionalAction } from './workPacket.ts';
import type { GateRejectionPacket } from './gateEngine.ts';
import { checkStageToolScope, filterToolsForStage, type ActiveToolStage } from './stageRouter.ts';
import { evaluateMcpGovernanceCall, filterToolsByGovernance, type McpGovernancePolicy } from './mcpGovernance.ts';

export type AssistantTool = {
  name: string;
  description: string;
  inputSchema: object;
  execute: (args: unknown) => Promise<{ content: Array<{ type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string }>; isError?: boolean }>;
};

export type AppMcpOptions = {
  /** Initial active workflow stage ("all" exposes every tool; focused stages expose core + stage tools). */
  initialStage?: ActiveToolStage;
  /** Optional server-side domain gate evaluator checked inside CallToolRequestSchema before execution. */
  evaluateGate?: (toolName: string, args: Record<string, unknown>) => GateRejectionPacket | null | Promise<GateRejectionPacket | null>;
  /** Optional live MCP governance policy (Grant Levels, Tool Groups, Plan Mode brake). */
  getGovernancePolicy?: () => McpGovernancePolicy;
  /** True when serving an external AI app connection (tighter grant-level messaging). */
  isExternalClient?: boolean;
  /** Called whenever MCP `notifications/tools/list_changed` refreshes the client tool list. */
  onToolsChanged?: (tools: Tool[], stage: ActiveToolStage) => void;
};

/** Genuine MCP initialization, discovery, dynamic stage scoping (`listChanged`) and execution, without a network listener. */
export async function connectAppMcp(tools: readonly AssistantTool[], options: AppMcpOptions = {}) {
  const names = new Set(tools.map(tool => tool.name));
  if (names.size !== tools.length) throw Error('Duplicate MCP tool names.');
  let currentStage: ActiveToolStage = options.initialStage ?? 'all';
  let listChangedCount = 0;

  const server = new Server(
    { name: 'xray-workspace', version: '1.0.0' },
    { capabilities: { tools: { listChanged: true } } },
  );
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    const stageVisible = filterToolsForStage(tools, currentStage);
    const visible = options.getGovernancePolicy
      ? filterToolsByGovernance(stageVisible, options.getGovernancePolicy(), {
          isExternalClient: Boolean(options.isExternalClient),
        })
      : stageVisible;
    return { tools: visible.map(({ name, description, inputSchema }) => ({ name, description, inputSchema } as Tool)) };
  });
  server.setRequestHandler(CallToolRequestSchema, async request => {
    const tool = tools.find(item => item.name === request.params.name);
    if (!tool) throw Error(`Unknown X-Ray tool: ${request.params.name}`);
    try {
      checkProfessionalAction(tool.name);
      const stageMismatch = checkStageToolScope(tool.name, currentStage);
      if (stageMismatch) {
        return { isError: true, content: [{ type: 'text' as const, text: JSON.stringify(stageMismatch) }] } as CallToolResult;
      }
      const rawArgs = (request.params.arguments && typeof request.params.arguments === 'object' && !Array.isArray(request.params.arguments))
        ? (request.params.arguments as Record<string, unknown>)
        : {};
      if (options.getGovernancePolicy) {
        const decision = evaluateMcpGovernanceCall(tool.name, options.getGovernancePolicy(), { isExternalClient: options.isExternalClient });
        if (decision.action === 'refuse') {
          return {
            isError: true,
            content: [{ type: 'text' as const, text: JSON.stringify({ ok: false, code: decision.code, group: decision.group ?? null, applied: false, message: decision.message }) }],
          } as CallToolResult;
        }
        if (decision.action === 'preview') {
          return {
            content: [{ type: 'text' as const, text: JSON.stringify({ ok: true, planMode: decision.code === 'PLAN_MODE_ACTIVE', code: decision.code, group: decision.group ?? null, applied: false, tool: tool.name, preview: rawArgs, message: decision.message }) }],
          } as CallToolResult;
        }
      }
      if (options.evaluateGate) {
        const rejection = await options.evaluateGate(tool.name, rawArgs);
        if (rejection) {
          return { isError: true, content: [{ type: 'text' as const, text: JSON.stringify(rejection) }] } as CallToolResult;
        }
      }
      return await tool.execute(request.params.arguments ?? {}) as CallToolResult;
    }
    catch (error) { return { isError: true, content: [{ type: 'text' as const, text: error instanceof Error ? error.message : 'Tool execution failed.' }] }; }
  });
  const client = new Client({ name: 'xray-live-assistant', version: '1.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const handle = {
    client,
    tools: [] as Tool[],
    getStage: () => currentStage,
    getListChangedCount: () => listChangedCount,
    setStage: async (nextStage: ActiveToolStage): Promise<Tool[]> => {
      if (nextStage === currentStage) return handle.tools;
      currentStage = nextStage;
      await server.sendToolListChanged();
      const refreshed = await client.listTools();
      handle.tools = refreshed.tools;
      options.onToolsChanged?.(refreshed.tools, currentStage);
      return refreshed.tools;
    },
    refreshTools: async (): Promise<Tool[]> => {
      await server.sendToolListChanged();
      const refreshed = await client.listTools();
      handle.tools = refreshed.tools;
      options.onToolsChanged?.(refreshed.tools, currentStage);
      return refreshed.tools;
    },
    close: async () => { await client.close(); await server.close(); },
  };
  client.setNotificationHandler(ToolListChangedNotificationSchema, async () => {
    listChangedCount++;
  });
  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    const discovered = await client.listTools();
    handle.tools = discovered.tools;
    return handle;
  } catch (error) { await client.close(); await server.close(); throw error; }
}
