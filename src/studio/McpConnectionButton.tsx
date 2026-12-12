import { useState } from 'react';
import { Plug, RefreshCw, Copy } from 'lucide-react';
import { WorkspaceDialog } from './WorkspaceDialog';
import { ChatGptConnect } from './assistant/ChatGptConnect';
import { useLiveAssistant } from './liveAssistantState';
import { GLOSSARY } from "./glossary";
import { safeErrorText } from "../lib/credentialShapes";

export function McpConnectionButton() {
  const [open, setOpen] = useState(false), [checking, setChecking] = useState(false);
  const [config, setConfig] = useState(''), [status, setStatus] = useState('');
  const [tools, setTools] = useState<string[]>([]);
  const [standaloneDesktop, setStandaloneDesktop] = useState(false);

  async function readJsonOrDetectStandalone(response: Response): Promise<Record<string, unknown> | null> {
    const ct = response.headers.get('content-type') || '';
    const text = await response.text();
    if (!ct.includes('application/json') || text.trimStart().startsWith('<')) {
      return null;
    }
    return JSON.parse(text) as Record<string, unknown>;
  }

  async function load() {
    setStandaloneDesktop(false);
    setStatus('Loading external model connection settings…');
    try {
      const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
      const response = await fetch('/api/mcp-connection');
      const data = await readJsonOrDetectStandalone(response);
      if (!data) {
        setStandaloneDesktop(true);
        setConfig('');
        setStatus(
          isTauri
            ? 'External stdio MCP requires the local X-Ray server. Live Assistant connects to workspace tools separately.'
            : 'External stdio MCP is not enabled on this hosted web server. Use the built-in Live Assistant, or run X-Ray locally to expose stdio MCP for Claude Desktop / Cursor.',
        );
        return;
      }
      if (!response.ok) throw Error(safeErrorText(data.error, 'External MCP request failed.'));
      setConfig(JSON.stringify(data.config, null, 2));
      setStatus('Configuration ready. Test the external MCP server below.');
    } catch (error) {
      setStatus(error instanceof Error ? safeErrorText(error.message, 'External MCP configuration unavailable.') : 'External MCP configuration unavailable.');
    }
  }
  async function inspect() {
    setChecking(true); setTools([]); setStatus('Starting an external MCP client and testing the engine…');
    try {
      const response = await fetch('/api/mcp-connection', { method: 'POST' });
      const data = await readJsonOrDetectStandalone(response);
      if (!data) {
        setStandaloneDesktop(true);
        setStatus('External stdio MCP testing is available when running the local X-Ray server. Built-in Live Assistant works directly inside the desktop app.');
        return;
      }
      if (!response.ok) throw Error(safeErrorText(data.error, 'External MCP check failed.'));
      const toolList = Array.isArray(data.tools) ? (data.tools as string[]) : [];
      setTools(toolList);
      setStatus(`External MCP verified: ${toolList.length} engine tools discovered and engine_info executed successfully.`);
    } catch (error) { setStatus(error instanceof Error ? safeErrorText(error.message, 'External MCP check failed.') : 'External MCP check failed.'); }
    finally { setChecking(false); }
  }
  return <>
    <button type="button" className="pill" aria-label="MCP connections" title={GLOSSARY.mcp} onClick={() => setOpen(true)}><Plug size={16} /> MCP</button>
    {open && <WorkspaceDialog title="AI connections" onClose={() => setOpen(false)}>
      <div className="mcp-connection-body">
        <ChatGptConnect mode="dialog" onReady={() => {
          setOpen(false);
          useLiveAssistant.setState({ open: true });
        }} />
        <details className="external-mcp-details" onToggle={event => { if (event.currentTarget.open) void load(); }}>
        <summary>Advanced · External MCP clients (stdio)</summary>
        <p>Connect Claude Desktop, Cursor or another MCP-compatible client to the X-Ray engine on this computer. Your external model launches the server when it connects.</p>
        <p role="status">{status}</p>
        {!standaloneDesktop && (
          <>
            <button type="button" className="pill" disabled={checking || !config} onClick={() => void inspect()}><RefreshCw size={16} /> Test external connection</button>
            <p>Transport: <strong>stdio</strong>. No URL, port or built-in model selection is required.</p>
            <details open><summary>External client configuration</summary><pre>{config || 'Configuration unavailable on this host.'}</pre></details>
            <button type="button" className="pill" disabled={!config} onClick={() => { void navigator.clipboard.writeText(config).then(() => setStatus('External MCP configuration copied.'), () => setStatus('Clipboard unavailable. Select the configuration text to copy it.')); }}><Copy size={16} /> Copy configuration</button>
          </>
        )}
        <p>These engine tools read source files, perform takeoff and calibration, and produce marked PDFs and wireframe scenes. They do not control the open chat or automatically read this browser’s unsaved project.</p>
        {!!tools.length && <details><summary>Verified external tools ({tools.length})</summary><ul>{tools.map(name => <li key={name}>{name}</li>)}</ul></details>}
        </details>
      </div>
    </WorkspaceDialog>}
  </>;
}
