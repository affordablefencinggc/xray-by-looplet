import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve, delimiter } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport, getDefaultEnvironment } from '@modelcontextprotocol/sdk/client/stdio.js';

const cachedPythonByKey = new Map<string, string>();

function pythonHasMcpPackage(command: string): boolean {
  try {
    const res = spawnSync(command, ['-c', 'import mcp'], {
      stdio: 'ignore',
      timeout: 4000,
      windowsHide: true,
    });
    return res.status === 0;
  } catch {
    return false;
  }
}

function resolveExternalMcpPython(root: string): string {
  const envPython = process.env.XRAY_PYTHON?.trim() || '';
  const cacheKey = `${root}::${envPython}`;
  const cached = cachedPythonByKey.get(cacheKey);
  if (cached) return cached;

  const localAppData = process.env.LOCALAPPDATA || resolve(homedir(), 'AppData', 'Local');
  const winPythons =
    process.platform === 'win32'
      ? [
          resolve(localAppData, 'Programs', 'Python', 'Python313', 'python.exe'),
          resolve(localAppData, 'Programs', 'Python', 'Python312', 'python.exe'),
          resolve(localAppData, 'Programs', 'Python', 'Python311', 'python.exe'),
          resolve(localAppData, 'Programs', 'Python', 'Python310', 'python.exe'),
        ]
      : [];

  const fileCandidates = [
    envPython || null,
    resolve(root, '.venv/Scripts/python.exe'),
    resolve(root, '.venv/bin/python'),
    ...winPythons,
    resolve(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe'),
  ].filter((value): value is string => Boolean(value && existsSync(value)));

  const pathFallback = process.platform === 'win32' ? 'python' : 'python3';
  const orderedToProbe = envPython
    ? [...fileCandidates, pathFallback]
    : [
        ...fileCandidates.filter((c) => !c.includes('codex-runtimes')),
        pathFallback,
        ...fileCandidates.filter((c) => c.includes('codex-runtimes')),
      ];

  const seen = new Set<string>();
  const uniqueCandidates = orderedToProbe.filter((c) => {
    const k = c.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  // Prefer the first Python executable that actually has the `mcp` package installed.
  const verified = uniqueCandidates.find((cmd) => pythonHasMcpPackage(cmd));
  const chosen = verified || uniqueCandidates[0] || pathFallback;
  cachedPythonByKey.set(cacheKey, chosen);
  return chosen;
}

export function externalMcpConfig(root = process.cwd()) {
  if (!existsSync(resolve(root, 'engine/server/mcp_server.py'))) throw Error('The external MCP engine is not installed on this host.');
  const command = resolveExternalMcpPython(root);
  return { mcpServers: { 'xray-by-looplet': { command, args: ['-m', 'engine.server.mcp_server'], cwd: root,
    env: { PYTHONPATH: [resolve(root, 'engine/python'), resolve(root, 'engine'), root].join(delimiter) } } } };
}
export function allowExternalMcpSetup(request: Request) {
  const url = new URL(request.url);
  return ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    && (!request.headers.get('origin') || request.headers.get('origin') === url.origin)
    && !['cross-site', 'same-site'].includes(request.headers.get('sec-fetch-site') || '');
}
let checking: Promise<{ tools: string[]; engine: unknown }> | null = null;
export function verifyExternalMcp() {
  if (checking) return checking;
  checking = (async () => {
    const config = externalMcpConfig().mcpServers['xray-by-looplet'];
    const transport = new StdioClientTransport({ ...config, env: { ...getDefaultEnvironment(), ...config.env }, stderr: 'pipe' });
    const client = new Client({ name: 'xray-external-connection-check', version: '1.0.0' });
    transport.stderr?.on('data', () => {});
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        (async () => {
          await client.connect(transport);
          const discovered = await client.listTools();
          const engine = await client.callTool({ name: 'engine_info', arguments: {} });
          if (engine.isError) throw Error('External engine_info check failed.');
          return { tools: discovered.tools.map(tool => tool.name), engine };
        })(),
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject(Error('External MCP did not respond within 25 seconds.')), 25000); }),
      ]);
    } finally { clearTimeout(timer); await client.close(); await transport.close(); }
  })().finally(() => { checking = null; });
  return checking;
}
