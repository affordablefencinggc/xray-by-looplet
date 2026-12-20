//! Local Streamable HTTP MCP Server + Live WebView Tool-Call Relay (`http://127.0.0.1:47821/mcp`).
//!
//! Pure `std::net::TcpListener` (zero extra crates). Exposes:
//! - `GET /` — static HTML "Connect X-Ray to your AI" host recipe page (Looplet CRM parity)
//! - `GET /health` — JSON health + live Grant Level, Plan Mode & Live WebView Bridge status
//! - `POST /mcp` — JSON-RPC 2.0 Streamable HTTP MCP (`initialize`, `ping`, `tools/list`, `tools/call`)
//!   that forwards calls LIVE into the open X-Ray WebView workspace (all 62+ CAD, structural,
//!   egress, MEP vertical risers & AIQS tools) while enforcing server-side Grant Level & Plan Mode!
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    io::{Read, Write},
    net::{TcpListener, TcpStream},
    sync::{
        atomic::{AtomicU64, AtomicUsize, Ordering},
        mpsc, Arc, Mutex,
    },
    thread,
    time::Duration,
};
use tauri::{AppHandle, Emitter, State};

pub const MCP_HTTP_PORT: u16 = 47821;
pub const MCP_CATALOG_VERSION: &str = "x2";
const MAX_REQUEST_BYTES: usize = 2 * 1024 * 1024;
const MAX_CONCURRENT_CONNS: usize = 16;
pub const MCP_BRIDGE_CALL_EVENT: &str = "xray:mcp-bridge-call";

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
    pub app_handle: Arc<Mutex<Option<AppHandle>>>,
    pub live_tools: Arc<Mutex<Vec<Value>>>,
    pub pending: Arc<Mutex<HashMap<String, mpsc::Sender<Value>>>>,
    pub next_call_id: Arc<AtomicU64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct McpHttpStatus {
    pub listening: bool,
    pub webview_bridged: bool,
    pub live_tool_count: usize,
    pub endpoint: String,
    pub help_url: String,
    pub catalog: &'static str,
    pub grant_level: String,
    pub plan_mode: bool,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct BridgeCallPayload {
    call_id: String,
    name: String,
    arguments: Value,
    grant_level: String,
    plan_mode: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BridgeResponseInput {
    pub call_id: String,
    pub result: Value,
}

impl McpHttpState {
    pub fn snapshot(&self) -> McpHttpStatus {
        let cfg = self.config.lock().map(|g| g.clone()).unwrap_or_default();
        let tool_count = self.live_tools.lock().map(|t| t.len()).unwrap_or(0);
        let bridged = self
            .app_handle
            .lock()
            .map(|h| h.is_some())
            .unwrap_or(false)
            && tool_count > 0;
        McpHttpStatus {
            listening: cfg.listening,
            webview_bridged: bridged,
            live_tool_count: tool_count,
            endpoint: format!("http://127.0.0.1:{}/mcp", cfg.port),
            help_url: format!("http://127.0.0.1:{}/", cfg.port),
            catalog: MCP_CATALOG_VERSION,
            grant_level: cfg.grant_level,
            plan_mode: cfg.plan_mode,
        }
    }

    pub fn bind_app(&self, handle: AppHandle) {
        if let Ok(mut slot) = self.app_handle.lock() {
            *slot = Some(handle);
        }
    }

    fn dispatch_to_webview(
        &self,
        name: &str,
        arguments: Value,
        cfg: &McpHttpConfig,
    ) -> Option<Value> {
        let handle = self.app_handle.lock().ok()?.clone()?;
        let has_tools = self
            .live_tools
            .lock()
            .map(|t| !t.is_empty())
            .unwrap_or(false);
        if !has_tools {
            return None;
        }
        let seq = self.next_call_id.fetch_add(1, Ordering::Relaxed) + 1;
        let call_id = format!("ext-mcp-{seq}");
        let (tx, rx) = mpsc::channel::<Value>();
        if let Ok(mut map) = self.pending.lock() {
            map.insert(call_id.clone(), tx);
        }
        let payload = BridgeCallPayload {
            call_id: call_id.clone(),
            name: name.to_string(),
            arguments,
            grant_level: cfg.grant_level.clone(),
            plan_mode: cfg.plan_mode,
        };
        if handle.emit(MCP_BRIDGE_CALL_EVENT, payload).is_err() {
            if let Ok(mut map) = self.pending.lock() {
                map.remove(&call_id);
            }
            return None;
        }
        let result = rx.recv_timeout(Duration::from_secs(120)).ok();
        if let Ok(mut map) = self.pending.lock() {
            map.remove(&call_id);
        }
        result
    }
}

struct ConnGuard(Arc<AtomicUsize>);
impl Drop for ConnGuard {
    fn drop(&mut self) {
        self.0.fetch_sub(1, Ordering::AcqRel);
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
    let active_conns = Arc::new(AtomicUsize::new(0));
    thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            if active_conns.fetch_add(1, Ordering::AcqRel) >= MAX_CONCURRENT_CONNS {
                active_conns.fetch_sub(1, Ordering::AcqRel);
                write_http(
                    stream,
                    "503 Service Unavailable",
                    "application/json; charset=utf-8",
                    r#"{"ok":false,"error":"Too many concurrent local MCP requests."}"#,
                );
                continue;
            }
            let st = state.clone();
            let _guard_counter = active_conns.clone();
            thread::spawn(move || {
                let _guard = ConnGuard(_guard_counter);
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
         Connection: close\r\n\r\n\
         {body}",
        body.len()
    );
    let _ = stream.write_all(response.as_bytes());
    let _ = stream.flush();
}

enum ParsedRequest {
    Ok {
        method: String,
        path: String,
        headers: HashMap<String, String>,
        body: String,
    },
    PayloadTooLarge,
}

fn read_http_request(stream: &mut TcpStream) -> Option<ParsedRequest> {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(10)));
    let mut raw = Vec::new();
    let mut buf = [0u8; 4096];
    let mut header_end = None;
    let mut content_length: usize = 0;

    while raw.len() <= MAX_REQUEST_BYTES + 65_536 {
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
                if content_length > MAX_REQUEST_BYTES {
                    return Some(ParsedRequest::PayloadTooLarge);
                }
            } else if raw.len() > 65_536 {
                return Some(ParsedRequest::PayloadTooLarge);
            }
        }
        if let Some(end) = header_end {
            if raw.len() >= end + content_length {
                break;
            }
        }
    }

    let end = header_end?;
    if content_length > MAX_REQUEST_BYTES {
        return Some(ParsedRequest::PayloadTooLarge);
    }
    let header_str = String::from_utf8_lossy(&raw[..end]);
    let mut lines = header_str.lines();
    let first = lines.next()?;
    let mut parts = first.split_whitespace();
    let method = parts.next()?.to_string();
    let path = parts.next()?.to_string();
    let mut headers = HashMap::new();
    for line in lines {
        if let Some((k, v)) = line.split_once(':') {
            headers.insert(k.trim().to_ascii_lowercase(), v.trim().to_string());
        }
    }
    let body = String::from_utf8_lossy(&raw[end..raw.len().min(end + content_length)]).into_owned();
    Some(ParsedRequest::Ok {
        method,
        path,
        headers,
        body,
    })
}

pub fn is_allowed_loopback_host(host: Option<&str>, port: u16) -> bool {
    match host {
        Some(h) => {
            let low = h.trim().to_ascii_lowercase();
            low == format!("127.0.0.1:{port}")
                || low == format!("localhost:{port}")
                || low == format!("[::1]:{port}")
        }
        None => false,
    }
}

fn help_html(port: u16) -> String {
    let url = format!("http://127.0.0.1:{port}/mcp");
    format!(
        r#"<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Connect X-Ray by Looplet to your AI</title><style>:root{{color-scheme:light dark;font-family:system-ui,sans-serif}}body{{margin:0;padding:24px;max-width:680px;margin-inline:auto;line-height:1.55}}code{{display:block;padding:12px;border:1px solid #8884;border-radius:8px;word-break:break-all;user-select:all}}h1{{margin-top:0}}</style></head><body><h1>Connect X-Ray by Looplet to your AI</h1><p>Use this live local MCP connector URL in Claude Code, Codex CLI, Cursor, VS Code, or Gemini CLI. External tool calls drive your open X-Ray 2D/3D workspace directly under your Grant Level and Plan Mode controls. Zero API keys required.</p><code>{url}</code><h2>Quick commands</h2><p><strong>Claude Code:</strong></p><code>claude mcp add --transport http --scope user xray {url}</code><p><strong>Codex CLI:</strong></p><code>codex mcp add xray --url {url}</code><p><strong>Gemini CLI:</strong></p><code>gemini mcp add --transport http --scope user xray {url}</code><p>Then start a new chat and ask: <em>"Using X-Ray, call xray_bootstrap and tell me my active project, readiness gates, and available engineering solvers."</em></p></body></html>"#
    )
}

fn static_fallback_catalog(grant_level: &str) -> Vec<Value> {
    let mut tools = vec![
        json!({
            "name": "xray_bootstrap",
            "description": "Call first in any new session. Returns X-Ray MCP catalog version, active governance policy, hard safety boundaries, and ordered engineering recipes.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false },
            "annotations": { "readOnlyHint": true, "destructiveHint": false, "idempotentHint": true, "openWorldHint": false }
        }),
        json!({
            "name": "get_engineering_playbook",
            "description": "Returns X-Ray's deterministic Australian engineering workflow recipes.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false },
            "annotations": { "readOnlyHint": true, "destructiveHint": false, "idempotentHint": true, "openWorldHint": false }
        }),
        json!({
            "name": "xray_engine_status",
            "description": "Read-only status of the local X-Ray Desktop MCP bridge, active Grant Level, and Plan Mode brake.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false },
            "annotations": { "readOnlyHint": true, "destructiveHint": false, "idempotentHint": true, "openWorldHint": false }
        }),
    ];
    if grant_level == "drafts" {
        tools.push(json!({
            "name": "propose_engineering_plan",
            "description": "Record a structured multi-step engineering plan ready for execution inside X-Ray Desktop.",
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
            "generate_parametric_tower",
            "run_structural_analysis",
            "run_code_compliance_audit",
            "run_mep_coordination",
            "run_qs_cost_plan"
        ]
    })
}

fn tool_is_read_only(tool: &Value) -> bool {
    tool.get("annotations")
        .and_then(|a| a.get("readOnlyHint"))
        .and_then(Value::as_bool)
        == Some(true)
}

pub fn handle_mcp_rpc(body: &str, state: &McpHttpState) -> Value {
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
                "instructions": "Call xray_bootstrap first. X-Ray enforces server-side Grant Levels, Tool Groups, and Plan Mode. Tool calls drive the live open X-Ray Desktop 2D/3D workspace directly."
            }
        }),
        "notifications/initialized" | "ping" => json!({
            "jsonrpc": "2.0",
            "id": id,
            "result": {}
        }),
        "tools/list" => {
            let live = state.live_tools.lock().map(|t| t.clone()).unwrap_or_default();
            let tools: Vec<Value> = if !live.is_empty() {
                if cfg.grant_level == "read" {
                    live.into_iter().filter(tool_is_read_only).collect()
                } else {
                    live
                }
            } else {
                static_fallback_catalog(&cfg.grant_level)
            };
            json!({
                "jsonrpc": "2.0",
                "id": id,
                "result": { "tools": tools }
            })
        }
        "tools/call" => {
            let params = req.get("params").cloned().unwrap_or(json!({}));
            let name = params.get("name").and_then(Value::as_str).unwrap_or("");
            let args = params.get("arguments").cloned().unwrap_or(json!({}));

            if name == "xray_engine_status" {
                let st = state.snapshot();
                let payload = json!({
                    "ok": true,
                    "policy": "SAFE_BUILD",
                    "catalog": MCP_CATALOG_VERSION,
                    "webviewBridged": st.webview_bridged,
                    "liveToolCount": st.live_tool_count,
                    "grantLevel": st.grant_level,
                    "planMode": st.plan_mode,
                    "transport": "streamable-http",
                    "endpoint": st.endpoint
                });
                return json!({
                    "jsonrpc": "2.0",
                    "id": id,
                    "result": { "content": [{ "type": "text", "text": payload.to_string() }] }
                });
            }

            // Fail-closed Grant Level check on the server BEFORE touching the WebView!
            if cfg.grant_level == "read" {
                let live = state.live_tools.lock().map(|t| t.clone()).unwrap_or_default();
                let known_read = live
                    .iter()
                    .find(|t| t.get("name").and_then(Value::as_str) == Some(name))
                    .map(tool_is_read_only)
                    .unwrap_or_else(|| {
                        matches!(name, "xray_bootstrap" | "get_engineering_playbook")
                    });
                if !known_read {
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
            }

            // Forward live into the open X-Ray Desktop WebView workspace!
            if let Some(live_result) = state.dispatch_to_webview(name, args.clone(), &cfg) {
                return json!({
                    "jsonrpc": "2.0",
                    "id": id,
                    "result": live_result
                });
            }

            // Static fallback if WebView has not finished hydrating yet
            match name {
                "xray_bootstrap" => {
                    let payload = json!({
                        "server": "xray-by-looplet-mcp",
                        "catalog": MCP_CATALOG_VERSION,
                        "webviewBridged": false,
                        "endpoint": format!("http://127.0.0.1:{}/mcp", cfg.port),
                        "governance": { "grantLevel": cfg.grant_level, "planMode": cfg.plan_mode },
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
                _ => json!({
                    "jsonrpc": "2.0",
                    "id": id,
                    "error": { "code": -32601, "message": format!("X-Ray workspace is still loading or unknown tool: {name}") }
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
    let (method, path, headers, body) = match read_http_request(&mut stream)? {
        ParsedRequest::PayloadTooLarge => {
            write_http(
                stream,
                "413 Payload Too Large",
                "application/json; charset=utf-8",
                r#"{"ok":false,"error":"Request body exceeds 2 MiB limit."}"#,
            );
            return Some(());
        }
        ParsedRequest::Ok {
            method,
            path,
            headers,
            body,
        } => (method, path, headers, body),
    };

    let port = state.config.lock().map(|g| g.port).unwrap_or(MCP_HTTP_PORT);
    // C-01: Defend against DNS rebinding — only exact loopback Host headers are accepted.
    if !is_allowed_loopback_host(headers.get("host").map(|s| s.as_str()), port) {
        write_http(
            stream,
            "403 Forbidden",
            "application/json; charset=utf-8",
            r#"{"ok":false,"error":"Forbidden Host header. X-Ray MCP only accepts direct loopback requests."}"#,
        );
        return Some(());
    }

    if method == "OPTIONS" {
        write_http(
            stream,
            "403 Forbidden",
            "application/json; charset=utf-8",
            r#"{"ok":false,"error":"Cross-origin browser requests are blocked on local X-Ray MCP."}"#,
        );
        return Some(());
    }
    match (method.as_str(), path.as_str()) {
        ("GET", "/") => {
            write_http(stream, "200 OK", "text/html; charset=utf-8", &help_html(port));
        }
        ("GET", "/health") => {
            let status = state.snapshot();
            let json_body = serde_json::to_string(&status).unwrap_or_else(|_| "{}".into());
            write_http(stream, "200 OK", "application/json; charset=utf-8", &json_body);
        }
        ("POST", "/mcp") => {
            // C-01: Defend against browser CSRF / drive-by fetch(). Native CLI/desktop MCP clients
            // never send a browser Origin header or cross-site Sec-Fetch-Site.
            if headers.contains_key("origin")
                || headers
                    .get("sec-fetch-site")
                    .map(|v| v.eq_ignore_ascii_case("cross-site"))
                    .unwrap_or(false)
            {
                write_http(
                    stream,
                    "403 Forbidden",
                    "application/json; charset=utf-8",
                    r#"{"ok":false,"error":"Browser cross-origin requests are not allowed on local X-Ray MCP."}"#,
                );
                return Some(());
            }
            let content_type = headers
                .get("content-type")
                .map(|s| s.to_ascii_lowercase())
                .unwrap_or_default();
            if !content_type.starts_with("application/json") {
                write_http(
                    stream,
                    "415 Unsupported Media Type",
                    "application/json; charset=utf-8",
                    r#"{"ok":false,"error":"POST /mcp requires Content-Type: application/json."}"#,
                );
                return Some(());
            }
            // MCP Streamable HTTP 2025-03-26: JSON-RPC notifications (no `id`) receive 202 Accepted.
            let is_notification = serde_json::from_str::<Value>(&body)
                .ok()
                .is_some_and(|v| {
                    v.get("id").is_none()
                        && v.get("method")
                            .and_then(Value::as_str)
                            .is_some_and(|m| m.starts_with("notifications/"))
                });
            if is_notification {
                write_http(stream, "202 Accepted", "application/json; charset=utf-8", "");
                return Some(());
            }
            let reply = handle_mcp_rpc(&body, &state);
            let json_body = reply.to_string();
            write_http(stream, "200 OK", "application/json; charset=utf-8", &json_body);
        }
        ("GET", "/mcp") => {
            // Streamable HTTP spec: 405 tells clients server-initiated SSE stream is not offered.
            write_http(
                stream,
                "405 Method Not Allowed",
                "application/json; charset=utf-8",
                r#"{"ok":false,"error":"GET /mcp SSE stream is not enabled; use POST /mcp."}"#,
            );
        }
        ("DELETE", "/mcp") => {
            write_http(stream, "204 No Content", "application/json; charset=utf-8", "");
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

#[tauri::command]
pub fn xray_mcp_http_register_tools(
    state: State<'_, McpHttpState>,
    tools: Vec<Value>,
) -> McpHttpStatus {
    if let Ok(mut slot) = state.live_tools.lock() {
        *slot = tools;
    }
    state.snapshot()
}

#[tauri::command]
pub fn xray_mcp_http_respond(state: State<'_, McpHttpState>, input: BridgeResponseInput) -> bool {
    let tx = state
        .pending
        .lock()
        .ok()
        .and_then(|mut map| map.remove(&input.call_id));
    if let Some(sender) = tx {
        sender.send(input.result).is_ok()
    } else {
        false
    }
}
