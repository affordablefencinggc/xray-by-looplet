//! Local Streamable HTTP MCP Server for X-Ray Desktop (`http://127.0.0.1:47821/mcp`).
//!
//! Pure `std::net::TcpListener` (zero extra crates). Exposes:
//! - `GET /` — static HTML "Connect X-Ray to your AI" host recipe page (Looplet CRM parity)
//! - `GET /health` — JSON health + live Grant Level & Plan Mode status
//! - `POST /mcp` — JSON-RPC 2.0 Streamable HTTP MCP (`initialize`, `ping`, `tools/list`, `tools/call`)
//!   enforcing server-side Grant Level (`read` | `drafts`) and Plan Mode brake, and guiding every
//!   connected AI host (ChatGPT, Claude, Claude Code, Codex, Cursor, Gemini CLI, VS Code) via
//!   `xray_bootstrap` and `get_engineering_playbook`.
use serde::Serialize;
use serde_json::{json, Value};
use std::{
    io::{Read, Write},
    net::{TcpListener, TcpStream},
    sync::{Arc, Mutex},
    thread,
    time::Duration,
};
use tauri::State;

pub const MCP_HTTP_PORT: u16 = 47821;
pub const MCP_CATALOG_VERSION: &str = "x2";

#[derive(Clone)]
pub struct McpHttpConfig {
    pub grant_level: String,
    pub plan_mode: bool,
    pub listening: bool,
    pub port: u16,
}

impl Default for McpHttpConfig {
    fn default() -> Self {
        Self {
            grant_level: "read".to_string(),
            plan_mode: false,
            listening: false,
            port: MCP_HTTP_PORT,
        }
    }
}

#[derive(Clone, Default)]
pub struct McpHttpState {
    pub config: Arc<Mutex<McpHttpConfig>>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct McpHttpStatus {
    pub listening: bool,
    pub endpoint: String,
    pub help_url: String,
    pub catalog: &'static str,
    pub grant_level: String,
    pub plan_mode: bool,
}

impl McpHttpState {
    pub fn snapshot(&self) -> McpHttpStatus {
        let cfg = self.config.lock().map(|g| g.clone()).unwrap_or_default();
        McpHttpStatus {
            listening: cfg.listening,
            endpoint: format!("http://127.0.0.1:{}/mcp", cfg.port),
            help_url: format!("http://127.0.0.1:{}/", cfg.port),
            catalog: MCP_CATALOG_VERSION,
            grant_level: cfg.grant_level,
            plan_mode: cfg.plan_mode,
        }
    }
}

pub fn start_local_mcp_http(state: McpHttpState) {
    let bind_addr = format!("127.0.0.1:{MCP_HTTP_PORT}");
    let listener = match TcpListener::bind(&bind_addr) {
        Ok(l) => l,
        Err(_) => return,
    };
    if let Ok(mut cfg) = state.config.lock() {
        cfg.listening = true;
        cfg.port = MCP_HTTP_PORT;
    }
    thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let st = state.clone();
            thread::spawn(move || {
                let _ = handle_connection(stream, st);
            });
        }
    });
}

fn write_http(mut stream: TcpStream, status: &str, content_type: &str, body: &str) {
    let response = format!(
        "HTTP/1.1 {status}\r\n\
         Content-Type: {content_type}\r\n\
         Content-Length: {}\r\n\
         Cache-Control: no-store\r\n\
         X-Content-Type-Options: nosniff\r\n\
         Access-Control-Allow-Origin: http://127.0.0.1\r\n\
         Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n\
         Access-Control-Allow-Headers: Content-Type, Accept, Mcp-Session-Id\r\n\
         Connection: close\r\n\r\n\
         {body}",
        body.len()
    );
    let _ = stream.write_all(response.as_bytes());
    let _ = stream.flush();
}

fn read_http_request(stream: &mut TcpStream) -> Option<(String, String, String)> {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
    let mut raw = Vec::new();
    let mut buf = [0u8; 4096];
    let mut header_end = None;
    let mut content_length: usize = 0;

    while raw.len() < 1024 * 1024 {
        let n = match stream.read(&mut buf) {
            Ok(0) => break,
            Ok(n) => n,
            Err(_) => break,
        };
        raw.extend_from_slice(&buf[..n]);
        if header_end.is_none() {
            if let Some(pos) = raw.windows(4).position(|w| w == b"\r\n\r\n") {
                header_end = Some(pos + 4);
                let header_str = String::from_utf8_lossy(&raw[..pos]);
                for line in header_str.lines() {
                    if let Some((k, v)) = line.split_once(':') {
                        if k.trim().eq_ignore_ascii_case("content-length") {
                            content_length = v.trim().parse().unwrap_or(0);
                        }
                    }
                }
            }
        }
        if let Some(end) = header_end {
            if raw.len() >= end + content_length {
                break;
            }
        }
    }

    let end = header_end?;
    let header_str = String::from_utf8_lossy(&raw[..end]);
    let mut lines = header_str.lines();
    let first = lines.next()?;
    let mut parts = first.split_whitespace();
    let method = parts.next()?.to_string();
    let path = parts.next()?.to_string();
    let body = String::from_utf8_lossy(&raw[end..raw.len().min(end + content_length)]).into_owned();
    Some((method, path, body))
}

fn help_html(port: u16) -> String {
    let url = format!("http://127.0.0.1:{port}/mcp");
    format!(
        r#"<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Connect X-Ray by Looplet to your AI</title><style>:root{{color-scheme:light dark;font-family:system-ui,sans-serif}}body{{margin:0;padding:24px;max-width:680px;margin-inline:auto;line-height:1.55}}code{{display:block;padding:12px;border:1px solid #8884;border-radius:8px;word-break:break-all;user-select:all}}h1{{margin-top:0}}</style></head><body><h1>Connect X-Ray by Looplet to your AI</h1><p>Use this local MCP connector URL in Claude Code, Codex CLI, Cursor, VS Code, or Gemini CLI. No API keys required.</p><code>{url}</code><h2>Quick commands</h2><p><strong>Claude Code:</strong></p><code>claude mcp add --transport http --scope user xray {url}</code><p><strong>Codex CLI:</strong></p><code>codex mcp add xray --url {url}</code><p><strong>Gemini CLI:</strong></p><code>gemini mcp add --transport http --scope user xray {url}</code><p>Then start a new chat and ask: <em>"Using X-Ray, call xray_bootstrap and tell me the available engineering solvers."</em></p></body></html>"#
    )
}

fn external_tool_catalog(grant_level: &str) -> Vec<Value> {
    let mut tools = vec![
        json!({
            "name": "xray_bootstrap",
            "description": "Call first in any new session. Returns X-Ray MCP catalog version, active governance policy (grant level & plan mode), hard safety boundaries, and ordered engineering recipes.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false },
            "annotations": { "readOnlyHint": true, "destructiveHint": false, "idempotentHint": true, "openWorldHint": false }
        }),
        json!({
            "name": "get_engineering_playbook",
            "description": "Returns X-Ray's deterministic Australian engineering workflow recipes (High-Rise Parametric Tower, AS/NZS 1170/3600/2159 Structural Solver, 2D Dijkstra NCC Egress, MEP Vertical Risers, AIQS Cost Plan).",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false },
            "annotations": { "readOnlyHint": true, "destructiveHint": false, "idempotentHint": true, "openWorldHint": false }
        }),
        json!({
            "name": "xray_engine_status",
            "description": "Read-only status of the local X-Ray Desktop MCP bridge, active Grant Level, Plan Mode brake, and supported engineering solvers.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false },
            "annotations": { "readOnlyHint": true, "destructiveHint": false, "idempotentHint": true, "openWorldHint": false }
        }),
    ];
    if grant_level == "drafts" {
        tools.push(json!({
            "name": "propose_engineering_plan",
            "description": "Record a structured multi-step engineering plan (tower spec, structural wind region, egress audit, MEP risers, AIQS cost plan) ready for execution inside X-Ray Desktop.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "title": { "type": "string" },
                    "steps": { "type": "array", "items": { "type": "string" } }
                },
                "required": ["title", "steps"],
                "additionalProperties": false
            },
            "annotations": { "readOnlyHint": false, "destructiveHint": false, "idempotentHint": true, "openWorldHint": false }
        }));
    }
    tools
}

fn playbook_json() -> Value {
    json!({
        "version": "xray.playbook/v2",
        "catalog": MCP_CATALOG_VERSION,
        "hardBoundaries": [
            "Never invent site boundaries, survey sign-offs, or geotechnical parameters.",
            "Never issue, certify, or email quotes/engineering certificates; X-Ray produces traceable internal drafts only.",
            "Always run deterministic X-Ray solvers and report actual receipts."
        ],
        "solvers": [
            "generate_parametric_tower (grid-aligned basements, podium, transfer beams, curtain wall, lifts, 2 remote fire stairs, bored piers)",
            "run_structural_analysis (AS/NZS 1170 Regions A-D wind + AS 3600/4100 columns/beams/punching shear + AS 2159 bored piers + autoSize)",
            "run_code_compliance_audit (2D navigable-grid Dijkstra NCC D1.4/D1.6 egress + AS 2419 36m hydrant + AS 1428.1 accessibility)",
            "run_mep_coordination (per-storey Python A* routing + HVAC/hydraulic/fire/electrical physics + 4 full-height 3D vertical risers)",
            "run_qs_cost_plan (composite AIQS/NRM AUD elemental cost plan, concrete/formwork/rebar kg/m3, GFA/NLA efficiency)"
        ]
    })
}

fn handle_mcp_rpc(body: &str, state: &McpHttpState) -> Value {
    let req: Value = match serde_json::from_str(body) {
        Ok(v) => v,
        Err(_) => {
            return json!({
                "jsonrpc": "2.0",
                "id": Value::Null,
                "error": { "code": -32700, "message": "Invalid JSON-RPC payload." }
            });
        }
    };
    let id = req.get("id").cloned().unwrap_or(Value::Null);
    let method = req.get("method").and_then(Value::as_str).unwrap_or("");
    let cfg = state.config.lock().map(|g| g.clone()).unwrap_or_default();

    match method {
        "initialize" => json!({
            "jsonrpc": "2.0",
            "id": id,
            "result": {
                "protocolVersion": "2025-03-26",
                "capabilities": { "tools": { "listChanged": true } },
                "serverInfo": { "name": "xray-by-looplet-mcp", "version": "1.0.0" },
                "instructions": "Call xray_bootstrap first. X-Ray enforces server-side Grant Levels and Plan Mode. Never invent geometry, survey sign-offs, or compliance passes."
            }
        }),
        "notifications/initialized" | "ping" => json!({
            "jsonrpc": "2.0",
            "id": id,
            "result": {}
        }),
        "tools/list" => json!({
            "jsonrpc": "2.0",
            "id": id,
            "result": { "tools": external_tool_catalog(&cfg.grant_level) }
        }),
        "tools/call" => {
            let params = req.get("params").cloned().unwrap_or(json!({}));
            let name = params.get("name").and_then(Value::as_str).unwrap_or("");
            let args = params.get("arguments").cloned().unwrap_or(json!({}));
            match name {
                "xray_bootstrap" => {
                    let payload = json!({
                        "server": "xray-by-looplet-mcp",
                        "catalog": MCP_CATALOG_VERSION,
                        "endpoint": format!("http://127.0.0.1:{}/mcp", cfg.port),
                        "governance": {
                            "grantLevel": cfg.grant_level,
                            "planMode": cfg.plan_mode
                        },
                        "playbook": playbook_json()
                    });
                    json!({
                        "jsonrpc": "2.0",
                        "id": id,
                        "result": { "content": [{ "type": "text", "text": payload.to_string() }] }
                    })
                }
                "get_engineering_playbook" => json!({
                    "jsonrpc": "2.0",
                    "id": id,
                    "result": { "content": [{ "type": "text", "text": playbook_json().to_string() }] }
                }),
                "xray_engine_status" => {
                    let payload = json!({
                        "ok": true,
                        "policy": "SAFE_BUILD",
                        "catalog": MCP_CATALOG_VERSION,
                        "grantLevel": cfg.grant_level,
                        "planMode": cfg.plan_mode,
                        "transport": "streamable-http",
                        "endpoint": format!("http://127.0.0.1:{}/mcp", cfg.port)
                    });
                    json!({
                        "jsonrpc": "2.0",
                        "id": id,
                        "result": { "content": [{ "type": "text", "text": payload.to_string() }] }
                    })
                }
                "propose_engineering_plan" => {
                    if cfg.grant_level == "read" {
                        let refusal = json!({
                            "ok": false,
                            "code": "GRANT_LEVEL_READ_ONLY",
                            "applied": false,
                            "message": "This AI connection is Read-only in X-Ray (MCP → Governance). Switch Grant Level to Drafts & Edits in X-Ray."
                        });
                        return json!({
                            "jsonrpc": "2.0",
                            "id": id,
                            "result": { "isError": true, "content": [{ "type": "text", "text": refusal.to_string() }] }
                        });
                    }
                    let resp = json!({
                        "ok": true,
                        "planMode": cfg.plan_mode,
                        "applied": !cfg.plan_mode,
                        "plan": args,
                        "message": if cfg.plan_mode {
                            "Plan mode is ON in X-Ray. Preview returned with nothing saved."
                        } else {
                            "Engineering plan accepted for X-Ray Desktop."
                        }
                    });
                    json!({
                        "jsonrpc": "2.0",
                        "id": id,
                        "result": { "content": [{ "type": "text", "text": resp.to_string() }] }
                    })
                }
                _ => json!({
                    "jsonrpc": "2.0",
                    "id": id,
                    "error": { "code": -32601, "message": format!("Unknown X-Ray MCP tool: {name}") }
                }),
            }
        }
        _ => json!({
            "jsonrpc": "2.0",
            "id": id,
            "error": { "code": -32601, "message": format!("Method not found: {method}") }
        }),
    }
}

fn handle_connection(mut stream: TcpStream, state: McpHttpState) -> Option<()> {
    let (method, path, body) = read_http_request(&mut stream)?;
    if method == "OPTIONS" {
        write_http(stream, "204 No Content", "text/plain", "");
        return Some(());
    }
    match (method.as_str(), path.as_str()) {
        ("GET", "/") => {
            let port = state.config.lock().map(|g| g.port).unwrap_or(MCP_HTTP_PORT);
            write_http(stream, "200 OK", "text/html; charset=utf-8", &help_html(port));
        }
        ("GET", "/health") => {
            let status = state.snapshot();
            let json_body = serde_json::to_string(&status).unwrap_or_else(|_| "{}".into());
            write_http(stream, "200 OK", "application/json; charset=utf-8", &json_body);
        }
        ("POST", "/mcp") => {
            let reply = handle_mcp_rpc(&body, &state);
            let json_body = reply.to_string();
            write_http(stream, "200 OK", "application/json; charset=utf-8", &json_body);
        }
        _ => {
            write_http(
                stream,
                "404 Not Found",
                "application/json; charset=utf-8",
                r#"{"ok":false,"error":"Not found. Use POST /mcp or GET /health."}"#,
            );
        }
    }
    Some(())
}

#[tauri::command]
pub fn xray_mcp_http_status(state: State<'_, McpHttpState>) -> McpHttpStatus {
    state.snapshot()
}

#[tauri::command]
pub fn xray_mcp_http_configure(
    state: State<'_, McpHttpState>,
    grant_level: String,
    plan_mode: bool,
) -> McpHttpStatus {
    if let Ok(mut cfg) = state.config.lock() {
        cfg.grant_level = if grant_level == "drafts" {
            "drafts".to_string()
        } else {
            "read".to_string()
        };
        cfg.plan_mode = plan_mode;
    }
    state.snapshot()
}
