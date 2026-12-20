import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Copy, ExternalLink, Plug, RefreshCw, ShieldCheck } from "lucide-react";
import { WorkspaceDialog } from "./WorkspaceDialog";
import { ChatGptConnect } from "./assistant/ChatGptConnect";
import { ClaudeConnect } from "./assistant/ClaudeConnect";
import { GeminiOAuthConnect } from "./assistant/GeminiOAuthConnect";
import {
  MCP_TOOL_GROUPS,
  XRAY_MCP_CATALOG_VERSION,
  XRAY_MCP_HTTP_DEFAULT_URL,
  useMcpGovernance,
  type McpGrantLevel,
  type McpToolGroupLevel,
} from "./assistant/mcpGovernance";
import { buildXrayConnectRecipes, XRAY_CONNECT_TEST_QUESTION } from "./assistant/mcpConnectRecipes";
import { useLiveAssistant } from "./liveAssistantState";
import { GLOSSARY } from "./glossary";
import { safeErrorText } from "../lib/credentialShapes";

type LocalMcpStatus = {
  listening: boolean;
  endpoint: string;
  helpUrl: string;
  catalog: string;
  grantLevel: string;
  planMode: boolean;
  webviewBridged?: boolean;
  liveToolCount?: number;
};

const isNativeDesktop = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export function McpConnectionButton() {
  const [open, setOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const [config, setConfig] = useState("");
  const [status, setStatus] = useState("");
  const [tools, setTools] = useState<string[]>([]);
  const [standaloneDesktop, setStandaloneDesktop] = useState(false);
  const [localHttp, setLocalHttp] = useState<LocalMcpStatus | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const policy = useMcpGovernance((s) => s.policy);
  const setGrantLevel = useMcpGovernance((s) => s.setGrantLevel);
  const setPlanMode = useMcpGovernance((s) => s.setPlanMode);
  const setGroupLevel = useMcpGovernance((s) => s.setGroupLevel);

  async function syncNativeMcpGovernance(nextGrant: McpGrantLevel, nextPlan: boolean) {
    if (!isNativeDesktop()) return;
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const updated = await invoke<LocalMcpStatus>("xray_mcp_http_configure", {
        grantLevel: nextGrant,
        planMode: nextPlan,
      });
      setLocalHttp(updated);
    } catch {
      /* ignore when outside desktop bridge */
    }
  }

  useEffect(() => {
    if (!open || !isNativeDesktop()) return;
    let active = true;
    void (async () => {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        const st = await invoke<LocalMcpStatus>("xray_mcp_http_configure", {
          grantLevel: policy.grantLevel,
          planMode: policy.planMode,
        });
        if (active) setLocalHttp(st);
      } catch {
        /* ignore */
      }
    })();
    return () => {
      active = false;
    };
  }, [open, policy.grantLevel, policy.planMode]);

  function copyValue(id: string, value: string) {
    void navigator.clipboard.writeText(value).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
    });
  }

  async function readJsonOrDetectStandalone(response: Response): Promise<Record<string, unknown> | null> {
    const ct = response.headers.get("content-type") || "";
    const text = await response.text();
    if (!ct.includes("application/json") || text.trimStart().startsWith("<")) {
      return null;
    }
    return JSON.parse(text) as Record<string, unknown>;
  }

  async function load() {
    setStandaloneDesktop(false);
    setStatus("Loading external stdio MCP settings…");
    try {
      const response = await fetch("/api/mcp-connection");
      const data = await readJsonOrDetectStandalone(response);
      if (!data) {
        setStandaloneDesktop(true);
        setConfig("");
        setStatus(
          isNativeDesktop()
            ? "Use the live local Streamable HTTP MCP endpoint above (http://127.0.0.1:47821/mcp) to connect Claude Code, Codex, Cursor, VS Code or Gemini CLI."
            : "External stdio MCP requires the local X-Ray server. Use the built-in Live Assistant, or run X-Ray Desktop to expose local MCP.",
        );
        return;
      }
      if (!response.ok) throw Error(safeErrorText(data.error, "External MCP request failed."));
      setConfig(JSON.stringify(data.config, null, 2));
      setStatus("Configuration ready. Test the external MCP server below.");
    } catch (error) {
      setStatus(
        error instanceof Error
          ? safeErrorText(error.message, "External MCP configuration unavailable.")
          : "External MCP configuration unavailable.",
      );
    }
  }

  async function inspect() {
    setChecking(true);
    setTools([]);
    setStatus("Starting an external MCP client and testing the engine…");
    try {
      const response = await fetch("/api/mcp-connection", { method: "POST" });
      const data = await readJsonOrDetectStandalone(response);
      if (!data) {
        setStandaloneDesktop(true);
        setStatus(
          "External stdio MCP testing is available when running the local X-Ray web server. In X-Ray Desktop, use the live Streamable HTTP MCP server above.",
        );
        return;
      }
      if (!response.ok) throw Error(safeErrorText(data.error, "External MCP check failed."));
      const toolList = Array.isArray(data.tools) ? (data.tools as string[]) : [];
      setTools(toolList);
      setStatus(`External MCP verified: ${toolList.length} engine tools discovered and engine_info executed successfully.`);
    } catch (error) {
      setStatus(
        error instanceof Error
          ? safeErrorText(error.message, "External MCP check failed.")
          : "External MCP check failed.",
      );
    } finally {
      setChecking(false);
    }
  }

  const endpointUrl = localHttp?.endpoint || XRAY_MCP_HTTP_DEFAULT_URL;
  const recipes = buildXrayConnectRecipes(endpointUrl);

  return (
    <>
      <button
        type="button"
        className="pill"
        aria-label="MCP connections"
        title={GLOSSARY.mcp}
        onClick={() => setOpen(true)}
      >
        <Plug size={16} /> MCP
      </button>
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <WorkspaceDialog title={`AI & MCP connections · ${XRAY_MCP_CATALOG_VERSION}`} onClose={() => setOpen(false)}>
          <div className="mcp-connection-body" style={{ display: "grid", gap: "14px" }}>
            <section aria-label="One-click provider login" style={{ display: "grid", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                <strong>1. Sign in with your AI account (no API key)</strong>
                <small style={{ opacity: 0.72 }}>Browser OAuth · Provider keeps your credentials</small>
              </div>
              <ChatGptConnect
                mode="dialog"
                onReady={() => {
                  setOpen(false);
                  useLiveAssistant.setState({ open: true });
                }}
              />
              <ClaudeConnect
                mode="dialog"
                onReady={() => {
                  setOpen(false);
                  useLiveAssistant.setState({ open: true });
                }}
              />
              <GeminiOAuthConnect
                mode="dialog"
                onReady={() => {
                  setOpen(false);
                  useLiveAssistant.setState({ open: true });
                }}
              />
            </section>

            <section
              aria-label="MCP server governance"
              style={{
                display: "grid",
                gap: "10px",
                padding: "14px",
                borderRadius: "10px",
                border: "1px solid var(--color-line)",
                background: "var(--color-paper, #faf8f3)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
                <strong style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <ShieldCheck size={16} /> 2. Guided MCP Server & Governance
                </strong>
                <small style={{ fontWeight: 600, color: localHttp?.listening ? "#15803d" : "inherit" }}>
                  {localHttp?.listening
                    ? localHttp.webviewBridged && (localHttp.liveToolCount ?? 0) > 0
                      ? `Live · ${endpointUrl} · ${localHttp.liveToolCount} live tools bridged`
                      : `Live · ${endpointUrl}`
                    : `Desktop endpoint · ${endpointUrl}`}
                </small>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center" }}>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "13px" }}>
                  <span>Grant level</span>
                  <select
                    aria-label="MCP grant level"
                    value={policy.grantLevel}
                    onChange={(e) => {
                      const next = e.target.value === "read" ? "read" : "drafts";
                      setGrantLevel(next);
                      void syncNativeMcpGovernance(next, policy.planMode);
                    }}
                  >
                    <option value="drafts">Drafts &amp; Edits (with gates)</option>
                    <option value="read">Read-only (no writes)</option>
                  </select>
                </label>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "13px", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={policy.planMode}
                    onChange={(e) => {
                      setPlanMode(e.target.checked);
                      void syncNativeMcpGovernance(policy.grantLevel, e.target.checked);
                    }}
                  />
                  <span>Plan mode brake (preview writes without saving)</span>
                </label>
                <button
                  type="button"
                  className="pill"
                  onClick={() => copyValue("mcp-url", endpointUrl)}
                >
                  {copiedId === "mcp-url" ? <Check size={14} /> : <Copy size={14} />}
                  {copiedId === "mcp-url" ? "Copied URL" : "Copy MCP URL"}
                </button>
              </div>

              <details>
                <summary style={{ cursor: "pointer", fontSize: "13px", fontWeight: 600 }}>
                  Tool groups ({MCP_TOOL_GROUPS.length} server-enforced groups)
                </summary>
                <div style={{ display: "grid", gap: "6px", marginTop: "8px" }}>
                  {MCP_TOOL_GROUPS.map((group) => (
                    <div
                      key={group.key}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "10px",
                        fontSize: "12px",
                        padding: "6px 8px",
                        borderRadius: "6px",
                        border: "1px solid var(--color-line)",
                      }}
                    >
                      <span style={{ minWidth: 0 }}>
                        <strong>{group.label}</strong>
                        <br />
                        <small style={{ opacity: 0.72 }}>{group.description}</small>
                      </span>
                      <select
                        aria-label={`Tool group ${group.label}`}
                        value={policy.groupLevels[group.key]}
                        onChange={(e) => setGroupLevel(group.key, e.target.value as McpToolGroupLevel)}
                      >
                        {group.allowedLevels.map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl === "off" ? "Off" : lvl === "ask" ? "Ask me first" : "Allowed"}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </details>
            </section>

            <details>
              <summary style={{ cursor: "pointer", fontWeight: 600 }}>
                3. Connect external AI apps (Claude, ChatGPT, Codex, Cursor, Gemini CLI, VS Code)
              </summary>
              <div style={{ display: "grid", gap: "8px", marginTop: "10px" }}>
                <p style={{ margin: 0, fontSize: "13px", opacity: 0.8 }}>
                  Any connected AI app calls <code>xray_bootstrap</code> first so X-Ray guides it through the right structural,
                  egress, MEP and QS steps automatically. Test question: <em>“{XRAY_CONNECT_TEST_QUESTION}”</em>
                </p>
                {recipes.map((recipe) => (
                  <div
                    key={recipe.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "10px",
                      padding: "8px 10px",
                      borderRadius: "8px",
                      border: "1px solid var(--color-line)",
                      flexWrap: "wrap",
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <strong>{recipe.name}</strong>{" "}
                      <small style={{ opacity: 0.7 }}>· {recipe.effort}</small>
                      <div style={{ fontSize: "12px", opacity: 0.78 }}>{recipe.enableInChatHint}</div>
                    </div>
                    {recipe.primary.kind === "link" ? (
                      <a
                        className="pill"
                        href={recipe.primary.value}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink size={14} /> {recipe.primary.label}
                      </a>
                    ) : (
                      <button
                        type="button"
                        className="pill"
                        onClick={() => copyValue(recipe.id, recipe.primary.value)}
                      >
                        {copiedId === recipe.id ? <Check size={14} /> : <Copy size={14} />}
                        {copiedId === recipe.id ? "Copied" : recipe.primary.label}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </details>

            <details
              className="external-mcp-details"
              onToggle={(event) => {
                if (event.currentTarget.open) void load();
              }}
            >
              <summary>Advanced · External MCP clients (stdio)</summary>
              <p>
                Connect Claude Desktop, Cursor or another MCP-compatible client to the X-Ray engine on this computer.
                Your external model launches the server when it connects.
              </p>
              <p role="status">{status}</p>
              {!standaloneDesktop && (
                <>
                  <button
                    type="button"
                    className="pill"
                    disabled={checking || !config}
                    onClick={() => void inspect()}
                  >
                    <RefreshCw size={16} /> Test external connection
                  </button>
                  <p>
                    Transport: <strong>stdio</strong>. No URL, port or built-in model selection is required.
                  </p>
                  <details open>
                    <summary>External client configuration</summary>
                    <pre>{config || "Configuration unavailable on this host."}</pre>
                  </details>
                  <button
                    type="button"
                    className="pill"
                    disabled={!config}
                    onClick={() => {
                      void navigator.clipboard.writeText(config).then(
                        () => setStatus("External MCP configuration copied."),
                        () => setStatus("Clipboard unavailable. Select the configuration text to copy it."),
                      );
                    }}
                  >
                    <Copy size={16} /> Copy configuration
                  </button>
                </>
              )}
              {!!tools.length && (
                <details>
                  <summary>Verified external tools ({tools.length})</summary>
                  <ul>
                    {tools.map((name) => (
                      <li key={name}>{name}</li>
                    ))}
                  </ul>
                </details>
              )}
            </details>
          </div>
        </WorkspaceDialog>,
          document.querySelector(".workbench") ?? document.body,
        )}
    </>
  );
}
