//! Native Claude transport via Anthropic's official Claude CLI OAuth browser sign-in.
//! No API keys are stored or requested by X-Ray — Claude CLI owns browser OAuth credentials.
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    env, fs,
    io::{Read, Write},
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
    thread,
    time::{Duration, Instant},
};
use tauri::State;

const SCHEMA: &str = include_str!("../../src/studio/assistant/chatGptOutput.json");
const MIB: usize = 1024 * 1024;
const MAX_IMAGES: usize = 8;
pub const MAX_IMAGE_BYTES: usize = 12 * MIB;
const FAILED: &str = "Claude could not complete the request. Check your connection and try again.";
const CANCELLED: &str = "Claude request cancelled.";
const INVALID: &str = "The Claude request is invalid or too large.";
const TIMEOUT: &str = "Claude took too long. Try a shorter request.";
const BUSY: &str = "Finish or cancel the current Claude request first.";
const SIGN_IN: &str = "Sign in to Claude in your browser first (no API key needed).";
const UNAVAILABLE: &str = "X-Ray could not find the Claude CLI on this computer. Install Claude Code to use browser sign-in.";

type Checked<T> = Result<T, &'static str>;

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClaudeTurn {
    pub request_id: String,
    pub prompt: String,
    #[serde(default)]
    pub images: Vec<ClaudeImage>,
    pub timeout_ms: u64,
    #[serde(default)]
    pub web_search: bool,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClaudeImage {
    pub mime_type: String,
    pub data: String,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ClaudeSource {
    title: String,
    url: String,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ClaudeReply {
    text: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    input_tokens: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    output_tokens: Option<u64>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    sources: Vec<ClaudeSource>,
}

#[derive(Serialize)]
pub struct ClaudeConnection {
    state: &'static str,
    message: &'static str,
}

fn conn(state: &'static str, message: &'static str) -> ClaudeConnection {
    ClaudeConnection { state, message }
}

enum Kind {
    Status,
    Login,
    Logout,
    Turn(String),
}

struct Job {
    kind: Kind,
    stopped: AtomicBool,
    child: Mutex<Option<Child>>,
}

impl Job {
    fn new(kind: Kind) -> Arc<Self> {
        Arc::new(Self {
            kind,
            stopped: AtomicBool::new(false),
            child: Mutex::new(None),
        })
    }

    fn stop(&self) {
        self.stopped.store(true, Ordering::Release);
        if let Ok(mut guard) = self.child.lock() {
            if let Some(child) = guard.as_mut() {
                let _ = child.kill();
            }
        }
    }

    fn run(
        &self,
        mut cmd: Command,
        stdin_bytes: Option<&[u8]>,
        timeout: Duration,
    ) -> Checked<(bool, String)> {
        if self.stopped.load(Ordering::Acquire) {
            return Err(CANCELLED);
        }
        cmd.stdin(if stdin_bytes.is_some() {
            Stdio::piped()
        } else {
            Stdio::null()
        })
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            cmd.creation_flags(CREATE_NO_WINDOW);
        }

        let mut child = cmd.spawn().map_err(|_| UNAVAILABLE)?;
        let stdin_pipe = child.stdin.take();
        let stdout_pipe = child.stdout.take().ok_or(FAILED)?;

        {
            let mut slot = self.child.lock().map_err(|_| FAILED)?;
            if self.stopped.load(Ordering::Acquire) {
                let _ = child.kill();
                let _ = child.wait();
                return Err(CANCELLED);
            }
            *slot = Some(child);
        }

        if let (Some(mut pipe), Some(bytes)) = (stdin_pipe, stdin_bytes) {
            let owned = bytes.to_vec();
            thread::spawn(move || {
                let _ = pipe.write_all(&owned);
            });
        }

        let reader = thread::spawn(move || {
            let mut buf = Vec::new();
            let _ = stdout_pipe.take((4 * MIB) as u64).read_to_end(&mut buf);
            String::from_utf8_lossy(&buf).into_owned()
        });

        let start = Instant::now();
        let success = loop {
            if self.stopped.load(Ordering::Acquire) {
                if let Ok(mut slot) = self.child.lock() {
                    if let Some(c) = slot.as_mut() {
                        let _ = c.kill();
                        let _ = c.wait();
                    }
                    *slot = None;
                }
                return Err(CANCELLED);
            }
            if start.elapsed() > timeout {
                if let Ok(mut slot) = self.child.lock() {
                    if let Some(c) = slot.as_mut() {
                        let _ = c.kill();
                        let _ = c.wait();
                    }
                    *slot = None;
                }
                return Err(TIMEOUT);
            }
            let done = {
                let mut slot = self.child.lock().map_err(|_| FAILED)?;
                match slot.as_mut() {
                    Some(c) => match c.try_wait() {
                        Ok(Some(status)) => {
                            *slot = None;
                            Some(status.success())
                        }
                        Ok(None) => None,
                        Err(_) => {
                            *slot = None;
                            Some(false)
                        }
                    },
                    None => Some(false),
                }
            };
            if let Some(ok) = done {
                break ok;
            }
            thread::sleep(Duration::from_millis(60));
        };

        let out = reader.join().unwrap_or_default();
        Ok((success, out))
    }
}

#[derive(Default, Clone)]
pub struct ClaudeState {
    slot: Arc<Mutex<Option<Arc<Job>>>>,
    failed_login: Arc<AtomicBool>,
    verified_login: Arc<AtomicBool>,
}

struct Lease {
    state: ClaudeState,
    job: Arc<Job>,
}

impl Drop for Lease {
    fn drop(&mut self) {
        if let Ok(mut slot) = self.state.slot.lock() {
            slot.take();
        }
    }
}

impl ClaudeState {
    fn reserve(&self, kind: Kind) -> Checked<Lease> {
        let mut slot = self.slot.lock().map_err(|_| FAILED)?;
        if slot.is_some() {
            return Err(BUSY);
        }
        let job = Job::new(kind);
        *slot = Some(job.clone());
        Ok(Lease {
            state: self.clone(),
            job,
        })
    }

    fn current(&self) -> Option<Arc<Job>> {
        self.slot.lock().ok()?.clone()
    }

    pub fn cancel_all(&self) {
        if let Some(job) = self.current() {
            job.stop();
        }
    }
}

fn discover_claude() -> Option<PathBuf> {
    let mut candidates = Vec::new();
    if cfg!(windows) {
        if let Some(home) = env::var_os("USERPROFILE") {
            let h = PathBuf::from(home);
            candidates.push(h.join(".local/bin/claude.exe"));
            candidates.push(h.join(".claude/local/claude.exe"));
        }
        if let Some(local) = env::var_os("LOCALAPPDATA") {
            candidates.push(PathBuf::from(local).join("Programs/claude/claude.exe"));
        }
        if let Some(appdata) = env::var_os("APPDATA") {
            let npm = PathBuf::from(&appdata).join("npm");
            candidates.push(
                npm.join("node_modules/@anthropic-ai/claude-code/bin/claude.exe"),
            );
            candidates.push(npm.join("claude.exe"));
            candidates.push(npm.join("claude.cmd"));
        }
    } else {
        if let Some(home) = env::var_os("HOME") {
            let h = PathBuf::from(home);
            candidates.push(h.join(".local/bin/claude"));
            candidates.push(h.join(".claude/local/claude"));
        }
        candidates.push(PathBuf::from("/opt/homebrew/bin/claude"));
        candidates.push(PathBuf::from("/usr/local/bin/claude"));
        candidates.push(PathBuf::from("/usr/bin/claude"));
    }

    if let Some(path_var) = env::var_os("PATH") {
        for dir in env::split_paths(&path_var) {
            if cfg!(windows) {
                candidates.push(dir.join("claude.exe"));
                candidates.push(dir.join("claude.cmd"));
            } else {
                candidates.push(dir.join("claude"));
            }
        }
    }

    candidates
        .into_iter()
        .find(|p| p.is_absolute() && p.is_file())
}

pub fn validate_turn_payload(turn: &ClaudeTurn) -> Checked<()> {
    if turn.request_id.is_empty()
        || turn.request_id.len() > 128
        || !(10_000..=300_000).contains(&turn.timeout_ms)
        || turn.prompt.trim().is_empty()
        || turn.prompt.len() > 12 * MIB
        || turn.images.len() > MAX_IMAGES
    {
        return Err(INVALID);
    }
    let mut total_img_bytes: usize = 0;
    for img in &turn.images {
        if !matches!(
            img.mime_type.as_str(),
            "image/png" | "image/jpeg" | "image/webp"
        ) || img.data.is_empty()
        {
            return Err(INVALID);
        }
        total_img_bytes = total_img_bytes.saturating_add(img.data.len());
        if total_img_bytes > MAX_IMAGE_BYTES {
            return Err(INVALID);
        }
    }
    Ok(())
}

fn find_node_exe(near: &Path) -> Option<PathBuf> {
    let sibling = near.join(if cfg!(windows) { "node.exe" } else { "node" });
    if sibling.is_absolute() && sibling.is_file() {
        return Some(sibling);
    }
    let path_var = env::var_os("PATH")?;
    for dir in env::split_paths(&path_var) {
        let cand = dir.join(if cfg!(windows) { "node.exe" } else { "node" });
        if cand.is_absolute() && cand.is_file() {
            return Some(cand);
        }
    }
    None
}

/// Parses a standard Windows npm `.cmd` shim to resolve `(node.exe, entrypoint.js)` directly,
/// avoiding `cmd.exe /C` shell quoting hazards and orphaned `node.exe` children on cancel/timeout.
pub fn resolve_npm_cmd_shim(exe: &Path) -> Option<(PathBuf, PathBuf)> {
    let is_cmd = exe
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| e.eq_ignore_ascii_case("cmd") || e.eq_ignore_ascii_case("bat"));
    if !is_cmd {
        return None;
    }
    let meta = fs::metadata(exe).ok()?;
    if meta.len() > 16 * 1024 {
        return None;
    }
    let text = fs::read_to_string(exe).ok()?;
    let parent = exe.parent()?;
    let canon_parent = fs::canonicalize(parent).ok()?;
    for token in text.split('"') {
        let trimmed = token.trim();
        let rel = trimmed
            .strip_prefix("%dp0%\\")
            .or_else(|| trimmed.strip_prefix("%dp0%/"))
            .or_else(|| trimmed.strip_prefix("%~dp0\\"))
            .or_else(|| trimmed.strip_prefix("%~dp0/"));
        let Some(rel_path) = rel else { continue };
        let lower = rel_path.to_ascii_lowercase();
        if !(lower.ends_with(".js") || lower.ends_with(".mjs") || lower.ends_with(".cjs")) {
            continue;
        }
        if rel_path.contains("..") {
            continue;
        }
        let candidate = parent.join(rel_path.replace('/', std::path::MAIN_SEPARATOR_STR));
        if let Ok(canon_script) = fs::canonicalize(&candidate) {
            if canon_script.is_file() && canon_script.starts_with(&canon_parent) {
                let node = find_node_exe(parent)?;
                return Some((node, canon_script));
            }
        }
    }
    None
}

/// Resolves an npm `.cmd` shim that delegates directly to a native `.exe` binary
/// (e.g. `@anthropic-ai/claude-code/bin/claude.exe`), bypassing `cmd.exe /C` completely.
pub fn resolve_npm_cmd_exe(exe: &Path) -> Option<PathBuf> {
    let is_cmd = exe
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| e.eq_ignore_ascii_case("cmd") || e.eq_ignore_ascii_case("bat"));
    if !is_cmd {
        return None;
    }
    let meta = fs::metadata(exe).ok()?;
    if meta.len() > 16 * 1024 {
        return None;
    }
    let text = fs::read_to_string(exe).ok()?;
    let parent = exe.parent()?;
    let canon_parent = fs::canonicalize(parent).ok()?;
    for token in text.split('"') {
        let trimmed = token.trim();
        let rel = trimmed
            .strip_prefix("%dp0%\\")
            .or_else(|| trimmed.strip_prefix("%dp0%/"))
            .or_else(|| trimmed.strip_prefix("%~dp0\\"))
            .or_else(|| trimmed.strip_prefix("%~dp0/"));
        let Some(rel_path) = rel else { continue };
        if !rel_path.to_ascii_lowercase().ends_with(".exe") || rel_path.contains("..") {
            continue;
        }
        let candidate = parent.join(rel_path.replace('/', std::path::MAIN_SEPARATOR_STR));
        if let Ok(canon_exe) = fs::canonicalize(&candidate) {
            if canon_exe.is_file() && canon_exe.starts_with(&canon_parent) {
                return Some(canon_exe);
            }
        }
    }
    None
}

fn claude_command(exe: &Path) -> Command {
    if let Some(native_exe) = resolve_npm_cmd_exe(exe) {
        return Command::new(native_exe);
    }
    if let Some((node, script)) = resolve_npm_cmd_shim(exe) {
        let mut cmd = Command::new(node);
        cmd.arg(script);
        return cmd;
    }
    #[cfg(windows)]
    if exe
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| e.eq_ignore_ascii_case("cmd") || e.eq_ignore_ascii_case("bat"))
    {
        let mut cmd = Command::new("cmd.exe");
        cmd.arg("/C").arg(exe);
        return cmd;
    }
    Command::new(exe)
}

fn check_logged_in(exe: &Path, job: &Job) -> Checked<bool> {
    let mut cmd = claude_command(exe);
    cmd.args(["auth", "status"]);
    let (ok, stdout) = job.run(cmd, None, Duration::from_secs(12))?;
    if !ok {
        return Ok(false);
    }
    if let Ok(val) = serde_json::from_str::<Value>(stdout.trim()) {
        return Ok(val.get("loggedIn").and_then(Value::as_bool) == Some(true));
    }
    Ok(stdout.to_ascii_lowercase().contains("\"loggedin\": true")
        || stdout.to_ascii_lowercase().contains("logged in"))
}

fn auth(state: ClaudeState, action: &str) -> Checked<ClaudeConnection> {
    let pending = conn("pending", "Finish signing in to Claude in your browser.");
    if let Some(job) = state.current() {
        if matches!(job.kind, Kind::Login) {
            if action == "cancel" {
                job.stop();
                return Ok(conn("signedOut", "Claude sign-in cancelled."));
            }
            if matches!(action, "login" | "status") {
                return Ok(pending);
            }
        }
    }
    let exe = discover_claude().ok_or(UNAVAILABLE)?;
    match action {
        "status" | "cancel" => {}
        "login" => {
            let lease = state.reserve(Kind::Login)?;
            state.failed_login.store(false, Ordering::Release);
            let exe_bg = exe.clone();
            tauri::async_runtime::spawn_blocking(move || {
                let already = check_logged_in(&exe_bg, &lease.job).unwrap_or(false);
                let done = if already {
                    Ok(true)
                } else {
                    let mut cmd = claude_command(&exe_bg);
                    cmd.args(["auth", "login"]);
                    lease
                        .job
                        .run(cmd, None, Duration::from_secs(300))
                        .map(|(ok, _)| ok)
                };
                let failed =
                    !matches!(done, Ok(true)) && !lease.job.stopped.load(Ordering::Acquire);
                lease.state.failed_login.store(failed, Ordering::Release);
                drop(lease);
            });
            return Ok(pending);
        }
        "logout" => {
            let lease = state.reserve(Kind::Logout)?;
            state.failed_login.store(false, Ordering::Release);
            state.verified_login.store(false, Ordering::Release);
            let mut cmd = claude_command(&exe);
            cmd.args(["auth", "logout"]);
            let _ = lease.job.run(cmd, None, Duration::from_secs(12))?;
            return Ok(conn("signedOut", "Signed out of Claude in X-Ray."));
        }
        _ => return Err(INVALID),
    }

    if check_logged_in(&exe, &Job::new(Kind::Status))? {
        state.verified_login.store(true, Ordering::Release);
        Ok(conn(
            "connected",
            "Claude is signed in via claude.ai (no API key).",
        ))
    } else {
        state.verified_login.store(false, Ordering::Release);
        if state.failed_login.swap(false, Ordering::AcqRel) {
            return Err(FAILED);
        }
        Ok(conn("signedOut", SIGN_IN))
    }
}

#[tauri::command]
pub async fn xray_claude_connection(
    state: State<'_, ClaudeState>,
    action: String,
) -> Result<ClaudeConnection, String> {
    let state = state.inner().clone();
    let result = tauri::async_runtime::spawn_blocking(move || auth(state, &action))
        .await
        .unwrap_or(Err(FAILED));
    Ok(match result {
        Ok(value) => value,
        Err(UNAVAILABLE) => conn("unavailable", UNAVAILABLE),
        Err(reason) => conn("failed", reason),
    })
}

#[tauri::command]
pub fn xray_claude_cancel(state: State<'_, ClaudeState>, request_id: String) {
    if let Some(job) = state.current() {
        if matches!(&job.kind, Kind::Turn(id) if id == &request_id) {
            job.stop();
        }
    }
}

/// CLI flags for fast, isolated headless structured-output turns.
/// `--strict-mcp-config`, `--setting-sources ""`, and `--disable-slash-commands` prevent Claude CLI
/// from booting the user's global MCP servers, hooks, plugins, or skills (which otherwise hang turns
/// for 90-180s). `--effort low` keeps single-step tool routing crisp instead of multi-minute thinking.
/// When images are attached, uses `--input-format stream-json --output-format stream-json --verbose`
/// so Claude receives real base64 multimodal image blocks.
pub fn build_turn_args(compact_schema: &str, multimodal: bool) -> Vec<&str> {
    let mut args = vec!["-p"];
    if multimodal {
        args.extend(["--input-format", "stream-json", "--output-format", "stream-json", "--verbose"]);
    } else {
        args.extend(["--output-format", "json"]);
    }
    args.extend([
        "--json-schema",
        compact_schema,
        "--tools",
        "",
        "--strict-mcp-config",
        "--setting-sources",
        "",
        "--disable-slash-commands",
        "--effort",
        "low",
        "--no-session-persistence",
        "--permission-mode",
        "default",
    ]);
    args
}

/// Builds a Claude CLI `stream-json` multimodal user message carrying text + base64 image blocks.
pub fn build_multimodal_stdin(prompt: &str, images: &[ClaudeImage]) -> Checked<Vec<u8>> {
    let mut content = Vec::with_capacity(images.len() + 1);
    content.push(serde_json::json!({ "type": "text", "text": prompt }));
    for img in images {
        content.push(serde_json::json!({
            "type": "image",
            "source": {
                "type": "base64",
                "media_type": img.mime_type,
                "data": img.data,
            }
        }));
    }
    let line = serde_json::json!({
        "type": "user",
        "message": {
            "role": "user",
            "content": content,
        }
    });
    let mut bytes = serde_json::to_vec(&line).map_err(|_| FAILED)?;
    bytes.push(b'\n');
    Ok(bytes)
}

/// Parses either a single `--output-format json` envelope or the final `type == "result"` line
/// from `--output-format stream-json`, normalizing minor schema quirks (e.g. empty `arguments`
/// or brief tool narration in `text`) so valid Claude tool calls are never rejected.
pub fn parse_claude_output(stdout: &str) -> Checked<ClaudeReply> {
    let trimmed = stdout.trim();
    let envelope: Value = if let Ok(v) = serde_json::from_str::<Value>(trimmed) {
        v
    } else {
        trimmed
            .lines()
            .rev()
            .filter_map(|line| serde_json::from_str::<Value>(line.trim()).ok())
            .find(|v| v.get("type").and_then(Value::as_str) == Some("result"))
            .ok_or(FAILED)?
    };
    let mut payload = envelope
        .get("structured_output")
        .cloned()
        .or_else(|| {
            envelope
                .get("result")
                .and_then(Value::as_str)
                .and_then(|s| serde_json::from_str::<Value>(s).ok())
        })
        .ok_or(FAILED)?;
    if let Some(obj) = payload.as_object_mut() {
        let kind = obj
            .get("kind")
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_string();
        if let Some(Value::String(args)) = obj.get_mut("arguments") {
            if args.trim().is_empty() {
                *args = "{}".to_string();
            }
        }
        if kind == "tool" {
            if let Some(Value::String(t)) = obj.get_mut("text") {
                if !t.is_empty() {
                    t.clear();
                }
            }
        } else if kind == "answer" {
            if let Some(Value::String(tool)) = obj.get_mut("tool") {
                if !tool.is_empty() {
                    tool.clear();
                }
            }
            obj.insert("arguments".to_string(), Value::String("{}".to_string()));
        }
    }
    let text = serde_json::to_string(&payload).map_err(|_| FAILED)?;
    let usage = envelope.get("usage");
    let input_tokens = usage
        .and_then(|u| u.get("input_tokens"))
        .and_then(Value::as_u64);
    let output_tokens = usage
        .and_then(|u| u.get("output_tokens"))
        .and_then(Value::as_u64);
    Ok(ClaudeReply {
        text,
        input_tokens,
        output_tokens,
        sources: Vec::new(),
    })
}

#[tauri::command]
pub async fn xray_claude_turn(
    state: State<'_, ClaudeState>,
    turn: ClaudeTurn,
) -> Result<ClaudeReply, String> {
    if let Err(reason) = validate_turn_payload(&turn) {
        return Err(reason.into());
    }
    let state = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let exe = discover_claude().ok_or(UNAVAILABLE)?;
        let lease = state.reserve(Kind::Turn(turn.request_id.clone()))?;
        if !state.verified_login.load(Ordering::Acquire) {
            if !check_logged_in(&exe, &lease.job)? {
                return Err(SIGN_IN);
            }
            state.verified_login.store(true, Ordering::Release);
        }
        let compact_schema = serde_json::from_str::<Value>(SCHEMA)
            .map_err(|_| FAILED)?
            .to_string();
        let multimodal = !turn.images.is_empty();
        let stdin_payload = if multimodal {
            build_multimodal_stdin(&turn.prompt, &turn.images)?
        } else {
            turn.prompt.as_bytes().to_vec()
        };
        let mut cmd = claude_command(&exe);
        cmd.current_dir(env::temp_dir());
        cmd.args(build_turn_args(&compact_schema, multimodal));
        let (ok, stdout) = lease.job.run(
            cmd,
            Some(&stdin_payload),
            Duration::from_millis(turn.timeout_ms),
        )?;
        if !ok || stdout.trim().is_empty() {
            if !check_logged_in(&exe, &lease.job).unwrap_or(true) {
                state.verified_login.store(false, Ordering::Release);
                return Err(SIGN_IN);
            }
            return Err(FAILED);
        }
        parse_claude_output(&stdout)
    })
    .await
    .map_err(|_| FAILED.to_string())?
    .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn turn_args_isolate_mcp_settings_and_cap_effort() {
        let text_args = build_turn_args("{\"type\":\"object\"}", false);
        assert!(text_args.contains(&"--strict-mcp-config"));
        assert!(text_args.contains(&"--setting-sources"));
        assert!(text_args.contains(&"--disable-slash-commands"));
        assert!(text_args.contains(&"--effort"));
        assert!(text_args.contains(&"low"));
        assert!(text_args.contains(&"--no-session-persistence"));
        assert!(text_args.contains(&"--tools"));
        assert!(text_args.contains(&"json"));

        let mm_args = build_turn_args("{\"type\":\"object\"}", true);
        assert!(mm_args.contains(&"--input-format"));
        assert!(mm_args.contains(&"stream-json"));
        assert!(mm_args.contains(&"--verbose"));
    }

    #[test]
    fn parse_claude_output_handles_ndjson_and_normalizes_tool_narration() {
        let ndjson = concat!(
            "{\"type\":\"system\",\"subtype\":\"init\"}\n",
            "{\"type\":\"result\",\"subtype\":\"success\",\"structured_output\":{\"kind\":\"tool\",\"text\":\"Checking design now\",\"tool\":\"read_architect_design\",\"arguments\":\"\"},\"usage\":{\"input_tokens\":10,\"output_tokens\":20}}\n"
        );
        let reply = parse_claude_output(ndjson).expect("ndjson result parses");
        let parsed: Value = serde_json::from_str(&reply.text).unwrap();
        assert_eq!(parsed["kind"], "tool");
        assert_eq!(parsed["text"], "");
        assert_eq!(parsed["tool"], "read_architect_design");
        assert_eq!(parsed["arguments"], "{}");
        assert_eq!(reply.input_tokens, Some(10));
        assert_eq!(reply.output_tokens, Some(20));
    }
}
