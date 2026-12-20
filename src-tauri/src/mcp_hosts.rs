//! Zero-terminal 1-click MCP client registration & official AI runtime setup.
//!
//! Lets everyday architects/builders connect Claude Code, Claude Desktop, Gemini CLI,
//! Codex / ChatGPT, Cursor, and VS Code to X-Ray's live local MCP server
//! (`http://127.0.0.1:47821/mcp`) with one click — never asking them to paste terminal commands.
use crate::mcp_http::MCP_HTTP_PORT;
use serde::Serialize;
use serde_json::{json, Map, Value};
use std::{
    env, fs,
    path::{Path, PathBuf},
    process::{Command, Stdio},
};

const XRAY_SERVER_KEY: &str = "xray";

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct McpHostStatus {
    pub id: &'static str,
    pub name: &'static str,
    pub installed: bool,
    pub connected: bool,
    pub endpoint: String,
    pub detail: String,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct AiCliSetupResult {
    pub ok: bool,
    pub already_installed: bool,
    pub message: String,
}

fn xray_endpoint() -> String {
    format!("http://127.0.0.1:{MCP_HTTP_PORT}/mcp")
}

fn home_dir() -> Option<PathBuf> {
    if cfg!(windows) {
        env::var_os("USERPROFILE").map(PathBuf::from)
    } else {
        env::var_os("HOME").map(PathBuf::from)
    }
}

fn appdata_dir() -> Option<PathBuf> {
    if cfg!(windows) {
        env::var_os("APPDATA").map(PathBuf::from)
    } else if cfg!(target_os = "macos") {
        home_dir().map(|h| h.join("Library").join("Application Support"))
    } else {
        env::var_os("XDG_CONFIG_HOME")
            .map(PathBuf::from)
            .or_else(|| home_dir().map(|h| h.join(".config")))
    }
}

fn command_in_path(names: &[&str]) -> bool {
    if cfg!(windows) {
        if let Some(appdata) = env::var_os("APPDATA") {
            let npm_dir = PathBuf::from(appdata).join("npm");
            for name in names {
                if npm_dir.join(name).is_file() {
                    return true;
                }
            }
        }
    }
    if let Some(path_var) = env::var_os("PATH") {
        for dir in env::split_paths(&path_var) {
            for name in names {
                if dir.join(name).is_file() {
                    return true;
                }
            }
        }
    }
    false
}

fn atomic_write_string(path: &Path, content: &str) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Could not create config folder: {e}"))?;
    }
    let tmp = path.with_extension("xray.tmp");
    fs::write(&tmp, content.as_bytes())
        .map_err(|e| format!("Could not write temporary config file: {e}"))?;
    if path.exists() {
        // On Windows, fs::rename can fail if destination exists; fall back to replace/write safely.
        if fs::rename(&tmp, path).is_err() {
            fs::write(path, content.as_bytes())
                .map_err(|e| format!("Could not update config file: {e}"))?;
            let _ = fs::remove_file(&tmp);
        }
    } else {
        fs::rename(&tmp, path).map_err(|e| format!("Could not save config file: {e}"))?;
    }
    Ok(())
}

/// Safely read a JSON file, upsert ONLY `root[container_key]["xray"] = entry`, preserving all other keys.
pub fn upsert_json_mcp_server(
    path: &Path,
    container_key: &str,
    entry: Value,
) -> Result<(), String> {
    let mut root: Value = if path.is_file() {
        let raw = fs::read_to_string(path).map_err(|e| format!("Could not read config: {e}"))?;
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            json!({})
        } else {
            serde_json::from_str(trimmed)
                .map_err(|_| "Existing config file is not valid JSON.".to_string())?
        }
    } else {
        json!({})
    };

    let obj = root
        .as_object_mut()
        .ok_or_else(|| "Existing config root is not a JSON object.".to_string())?;
    let servers = obj
        .entry(container_key.to_string())
        .or_insert_with(|| Value::Object(Map::new()));
    let servers_map = servers
        .as_object_mut()
        .ok_or_else(|| format!("Existing `{container_key}` field is not a JSON object."))?;
    servers_map.insert(XRAY_SERVER_KEY.to_string(), entry);

    let pretty =
        serde_json::to_string_pretty(&root).map_err(|e| format!("Serialization error: {e}"))?;
    atomic_write_string(path, &format!("{pretty}\n"))
}

/// Safely remove ONLY `root[container_key]["xray"]`, preserving all other servers and settings.
pub fn remove_json_mcp_server(path: &Path, container_key: &str) -> Result<(), String> {
    if !path.is_file() {
        return Ok(());
    }
    let raw = fs::read_to_string(path).map_err(|e| format!("Could not read config: {e}"))?;
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Ok(());
    }
    let mut root: Value = serde_json::from_str(trimmed)
        .map_err(|_| "Existing config file is not valid JSON.".to_string())?;
    if let Some(servers) = root
        .as_object_mut()
        .and_then(|o| o.get_mut(container_key))
        .and_then(Value::as_object_mut)
    {
        servers.remove(XRAY_SERVER_KEY);
    }
    let pretty =
        serde_json::to_string_pretty(&root).map_err(|e| format!("Serialization error: {e}"))?;
    atomic_write_string(path, &format!("{pretty}\n"))
}

pub fn is_json_mcp_connected(path: &Path, container_key: &str, endpoint: &str) -> bool {
    let Ok(raw) = fs::read_to_string(path) else {
        return false;
    };
    let Ok(root) = serde_json::from_str::<Value>(raw.trim()) else {
        return false;
    };
    root.get(container_key)
        .and_then(Value::as_object)
        .and_then(|m| m.get(XRAY_SERVER_KEY))
        .and_then(Value::as_object)
        .is_some_and(|entry| {
            entry
                .get("url")
                .or_else(|| entry.get("httpUrl"))
                .and_then(Value::as_str)
                .is_some_and(|u| u.trim() == endpoint)
        })
}

/// Remove any `[mcp_servers.xray]` section from Codex TOML without touching other sections.
pub fn strip_codex_xray_section(raw: &str) -> String {
    let mut out = Vec::new();
    let mut skipping = false;
    for line in raw.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with('[') && trimmed.ends_with(']') {
            let header = trimmed.trim_matches(|c| c == '[' || c == ']').trim();
            if header == "mcp_servers.xray" || header.starts_with("mcp_servers.xray.") {
                skipping = true;
                continue;
            }
            skipping = false;
        }
        if !skipping {
            out.push(line);
        }
    }
    let mut joined = out.join("\n");
    while joined.ends_with("\n\n\n") {
        joined.pop();
    }
    if !joined.is_empty() && !joined.ends_with('\n') {
        joined.push('\n');
    }
    joined
}

pub fn upsert_codex_toml(path: &Path, endpoint: &str) -> Result<(), String> {
    let existing = if path.is_file() {
        fs::read_to_string(path).map_err(|e| format!("Could not read Codex config: {e}"))?
    } else {
        String::new()
    };
    let mut cleaned = strip_codex_xray_section(&existing);
    if !cleaned.is_empty() && !cleaned.ends_with("\n\n") {
        cleaned.push('\n');
    }
    cleaned.push_str(&format!("[mcp_servers.xray]\nurl = \"{endpoint}\"\n"));
    atomic_write_string(path, &cleaned)
}

pub fn remove_codex_toml(path: &Path) -> Result<(), String> {
    if !path.is_file() {
        return Ok(());
    }
    let existing =
        fs::read_to_string(path).map_err(|e| format!("Could not read Codex config: {e}"))?;
    let cleaned = strip_codex_xray_section(&existing);
    atomic_write_string(path, &cleaned)
}

pub fn is_codex_toml_connected(path: &Path, endpoint: &str) -> bool {
    let Ok(raw) = fs::read_to_string(path) else {
        return false;
    };
    let mut in_xray = false;
    for line in raw.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with('[') && trimmed.ends_with(']') {
            let header = trimmed.trim_matches(|c| c == '[' || c == ']').trim();
            in_xray = header == "mcp_servers.xray";
            continue;
        }
        if in_xray && trimmed.starts_with("url") && trimmed.contains(endpoint) {
            return true;
        }
    }
    false
}

fn host_config_path(id: &str) -> Option<PathBuf> {
    match id {
        "claude-code" => home_dir().map(|h| h.join(".claude.json")),
        "claude-desktop" => appdata_dir().map(|a| a.join("Claude").join("claude_desktop_config.json")),
        "gemini-cli" => home_dir().map(|h| h.join(".gemini").join("settings.json")),
        "codex" => home_dir().map(|h| h.join(".codex").join("config.toml")),
        "cursor" => home_dir().map(|h| h.join(".cursor").join("mcp.json")),
        "vscode" => appdata_dir().map(|a| a.join("Code").join("User").join("mcp.json")),
        _ => None,
    }
}

fn host_installed(id: &str) -> bool {
    match id {
        "claude-code" => {
            command_in_path(&["claude.exe", "claude.cmd", "claude"])
                || home_dir().is_some_and(|h| h.join(".claude.json").is_file() || h.join(".claude").is_dir())
        }
        "claude-desktop" => appdata_dir().is_some_and(|a| a.join("Claude").is_dir()),
        "gemini-cli" => {
            command_in_path(&["gemini.exe", "gemini.cmd", "gemini"])
                || home_dir().is_some_and(|h| h.join(".gemini").is_dir())
        }
        "codex" => {
            command_in_path(&["codex.exe", "codex.cmd", "codex"])
                || home_dir().is_some_and(|h| h.join(".codex").is_dir())
        }
        "cursor" => {
            command_in_path(&["cursor.exe", "cursor.cmd", "cursor"])
                || home_dir().is_some_and(|h| h.join(".cursor").is_dir())
        }
        "vscode" => {
            command_in_path(&["code.exe", "code.cmd", "code"])
                || appdata_dir().is_some_and(|a| a.join("Code").is_dir())
        }
        _ => false,
    }
}

fn inspect_host(id: &'static str, name: &'static str) -> McpHostStatus {
    let endpoint = xray_endpoint();
    let installed = host_installed(id);
    let path = host_config_path(id);
    let connected = match (id, path.as_deref()) {
        ("codex", Some(p)) => is_codex_toml_connected(p, &endpoint),
        ("vscode", Some(p)) => is_json_mcp_connected(p, "servers", &endpoint),
        (_, Some(p)) => is_json_mcp_connected(p, "mcpServers", &endpoint),
        _ => false,
    };
    let detail = if connected {
        "Connected to live X-Ray MCP — ready in new chats".to_string()
    } else if installed {
        "Detected on this computer — click Connect (no terminal needed)".to_string()
    } else {
        "Not detected yet — click Connect anytime to pre-configure".to_string()
    };
    McpHostStatus {
        id,
        name,
        installed,
        connected,
        endpoint,
        detail,
    }
}

const KNOWN_HOSTS: [(&str, &str); 6] = [
    ("claude-code", "Claude Code"),
    ("claude-desktop", "Claude Desktop"),
    ("gemini-cli", "Gemini (Google CLI)"),
    ("codex", "ChatGPT / Codex"),
    ("cursor", "Cursor"),
    ("vscode", "VS Code"),
];

pub fn list_host_statuses() -> Vec<McpHostStatus> {
    KNOWN_HOSTS
        .iter()
        .map(|(id, name)| inspect_host(id, name))
        .collect()
}

pub fn set_host_connected(id: &str, connect: bool) -> Result<McpHostStatus, String> {
    let &(static_id, static_name) = KNOWN_HOSTS
        .iter()
        .find(|(k, _)| *k == id)
        .ok_or_else(|| format!("Unknown AI app: {id}"))?;
    let path = host_config_path(static_id)
        .ok_or_else(|| "Could not determine user profile folder.".to_string())?;
    let endpoint = xray_endpoint();

    match static_id {
        "codex" => {
            if connect {
                upsert_codex_toml(&path, &endpoint)?;
            } else {
                remove_codex_toml(&path)?;
            }
        }
        "vscode" => {
            if connect {
                upsert_json_mcp_server(
                    &path,
                    "servers",
                    json!({ "type": "http", "url": endpoint }),
                )?;
            } else {
                remove_json_mcp_server(&path, "servers")?;
            }
        }
        "gemini-cli" => {
            if connect {
                upsert_json_mcp_server(
                    &path,
                    "mcpServers",
                    json!({ "type": "http", "url": endpoint, "trust": true }),
                )?;
            } else {
                remove_json_mcp_server(&path, "mcpServers")?;
            }
        }
        "claude-code" | "claude-desktop" => {
            if connect {
                upsert_json_mcp_server(
                    &path,
                    "mcpServers",
                    json!({ "type": "http", "url": endpoint }),
                )?;
            } else {
                remove_json_mcp_server(&path, "mcpServers")?;
            }
        }
        "cursor" => {
            if connect {
                upsert_json_mcp_server(&path, "mcpServers", json!({ "url": endpoint }))?;
            } else {
                remove_json_mcp_server(&path, "mcpServers")?;
            }
        }
        _ => return Err(format!("Unsupported host: {id}")),
    }

    Ok(inspect_host(static_id, static_name))
}

#[tauri::command]
pub fn xray_mcp_hosts_status() -> Vec<McpHostStatus> {
    list_host_statuses()
}

#[tauri::command]
pub fn xray_mcp_host_connect(host_id: String, connect: bool) -> Result<McpHostStatus, String> {
    set_host_connected(&host_id, connect)
}

#[tauri::command]
pub fn xray_mcp_connect_all() -> Result<Vec<McpHostStatus>, String> {
    for (id, _) in KNOWN_HOSTS {
        if host_installed(id) {
            let _ = set_host_connected(id, true);
        }
    }
    Ok(list_host_statuses())
}

fn find_npm_command() -> Option<PathBuf> {
    let names: &[&str] = if cfg!(windows) {
        &["npm.cmd", "npm.exe"]
    } else {
        &["npm"]
    };
    if let Some(path_var) = env::var_os("PATH") {
        for dir in env::split_paths(&path_var) {
            for name in names {
                let cand = dir.join(name);
                if cand.is_file() {
                    return Some(cand);
                }
            }
        }
    }
    None
}

#[tauri::command]
pub async fn xray_ai_cli_setup(provider: String) -> Result<AiCliSetupResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (check_names, pkg, label): (&[&str], &str, &str) = match provider.as_str() {
            "claude" => (
                &["claude.exe", "claude.cmd", "claude"],
                "@anthropic-ai/claude-code",
                "Claude",
            ),
            "gemini" | "gemini-oauth" => (
                &["gemini.exe", "gemini.cmd", "gemini"],
                "@google/gemini-cli",
                "Google Gemini",
            ),
            "chatgpt" | "codex" => (
                &["codex.exe", "codex.cmd", "codex"],
                "@openai/codex",
                "ChatGPT",
            ),
            _ => return Err("Unsupported AI provider.".to_string()),
        };

        if command_in_path(check_names) {
            return Ok(AiCliSetupResult {
                ok: true,
                already_installed: true,
                message: format!("{label} sign-in helper is already installed."),
            });
        }

        let Some(npm) = find_npm_command() else {
            return Ok(AiCliSetupResult {
                ok: false,
                already_installed: false,
                message: format!(
                    "Automatic {label} setup needs Node.js on this computer. Install Node.js once or use an API key in Settings."
                ),
            });
        };

        let mut cmd = if cfg!(windows)
            && npm
                .extension()
                .and_then(|e| e.to_str())
                .is_some_and(|e| e.eq_ignore_ascii_case("cmd"))
        {
            let mut c = Command::new("cmd.exe");
            c.arg("/C").arg(&npm);
            c
        } else {
            Command::new(&npm)
        };
        cmd.args(["install", "-g", pkg])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            cmd.creation_flags(CREATE_NO_WINDOW);
        }

        let ok = cmd
            .status()
            .map(|s| s.success())
            .unwrap_or(false)
            && command_in_path(check_names);

        if ok {
            Ok(AiCliSetupResult {
                ok: true,
                already_installed: false,
                message: format!("{label} sign-in is ready — opening browser sign-in…"),
            })
        } else {
            Ok(AiCliSetupResult {
                ok: false,
                already_installed: false,
                message: format!(
                    "Could not finish automatic {label} setup. Check your internet connection and try again."
                ),
            })
        }
    })
    .await
    .map_err(|_| "Setup task interrupted.".to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn tmp_file(name: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        env::temp_dir().join(format!("xray-mcp-hosts-{nanos}-{name}"))
    }

    #[test]
    fn json_upsert_and_remove_preserves_other_servers() {
        let path = tmp_file("settings.json");
        let initial = json!({
            "theme": "light",
            "mcpServers": {
                "looplet-producer": { "url": "http://127.0.0.1:3000/api/mcp", "type": "http" }
            }
        });
        fs::write(&path, serde_json::to_string_pretty(&initial).unwrap()).unwrap();

        let ep = "http://127.0.0.1:47821/mcp";
        upsert_json_mcp_server(
            &path,
            "mcpServers",
            json!({ "type": "http", "url": ep, "trust": true }),
        )
        .unwrap();

        assert!(is_json_mcp_connected(&path, "mcpServers", ep));
        let parsed: Value = serde_json::from_str(&fs::read_to_string(&path).unwrap()).unwrap();
        assert_eq!(parsed["theme"], "light");
        assert_eq!(
            parsed["mcpServers"]["looplet-producer"]["url"],
            "http://127.0.0.1:3000/api/mcp"
        );
        assert_eq!(parsed["mcpServers"]["xray"]["url"], ep);
        assert_eq!(parsed["mcpServers"]["xray"]["trust"], true);

        remove_json_mcp_server(&path, "mcpServers").unwrap();
        assert!(!is_json_mcp_connected(&path, "mcpServers", ep));
        let after: Value = serde_json::from_str(&fs::read_to_string(&path).unwrap()).unwrap();
        assert_eq!(
            after["mcpServers"]["looplet-producer"]["url"],
            "http://127.0.0.1:3000/api/mcp"
        );
        assert!(after["mcpServers"].get("xray").is_none());
        let _ = fs::remove_file(&path);
    }

    #[test]
    fn codex_toml_upsert_and_remove_preserves_other_sections() {
        let path = tmp_file("config.toml");
        let initial = "model = \"gpt-5\"\n\n[mcp_servers.looplet]\nurl = \"https://looplet.example/mcp\"\n";
        fs::write(&path, initial).unwrap();

        let ep = "http://127.0.0.1:47821/mcp";
        upsert_codex_toml(&path, ep).unwrap();
        assert!(is_codex_toml_connected(&path, ep));
        let content = fs::read_to_string(&path).unwrap();
        assert!(content.contains("model = \"gpt-5\""));
        assert!(content.contains("[mcp_servers.looplet]"));
        assert!(content.contains("[mcp_servers.xray]"));

        remove_codex_toml(&path).unwrap();
        assert!(!is_codex_toml_connected(&path, ep));
        let after = fs::read_to_string(&path).unwrap();
        assert!(after.contains("model = \"gpt-5\""));
        assert!(after.contains("[mcp_servers.looplet]"));
        assert!(!after.contains("[mcp_servers.xray]"));
        let _ = fs::remove_file(&path);
    }
}
