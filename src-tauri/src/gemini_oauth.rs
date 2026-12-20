//! Native Gemini CLI Google-OAuth transport (browser login — zero API keys).
//! Mirrors claude.rs & chatgpt.rs; Gemini CLI owns Google OAuth credentials under ~/.gemini/.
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

const MIB: usize = 1024 * 1024;
const MAX_IMAGES: usize = 8;
const MAX_IMAGE_BYTES: usize = 12 * MIB;
const FAILED: &str = "Gemini (Google login) could not complete the request. Check your connection and try again.";
const CANCELLED: &str = "Gemini request cancelled.";
const INVALID: &str = "The Gemini request is invalid or too large.";
const TIMEOUT: &str = "Gemini took too long. Try a shorter request.";
const BUSY: &str = "Finish or cancel the current Gemini request first.";
const SIGN_IN: &str = "Sign in with your Google account via Gemini CLI (no API key needed).";
const UNAVAILABLE: &str = "Install Google Gemini CLI (`npm i -g @google/gemini-cli`) on this computer for one-click Google account sign-in.";

type Checked<T> = Result<T, &'static str>;

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GeminiOAuthTurn {
    pub request_id: String,
    pub prompt: String,
    #[serde(default)]
    pub images: Vec<GeminiOAuthImage>,
    pub timeout_ms: u64,
    #[serde(default)]
    pub web_search: bool,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GeminiOAuthImage {
    pub mime_type: String,
    pub data: String,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct GeminiOAuthSource {
    title: String,
    url: String,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct GeminiOAuthReply {
    text: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    input_tokens: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    output_tokens: Option<u64>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    sources: Vec<GeminiOAuthSource>,
}

#[derive(Serialize)]
pub struct GeminiOAuthConnection {
    state: &'static str,
    message: &'static str,
}

fn conn(state: &'static str, message: &'static str) -> GeminiOAuthConnection {
    GeminiOAuthConnection { state, message }
}

enum Kind {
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
pub struct GeminiOAuthState {
    slot: Arc<Mutex<Option<Arc<Job>>>>,
    failed_login: Arc<AtomicBool>,
}

struct Lease {
    state: GeminiOAuthState,
    job: Arc<Job>,
}

impl Drop for Lease {
    fn drop(&mut self) {
        if let Ok(mut slot) = self.state.slot.lock() {
            slot.take();
        }
    }
}

impl GeminiOAuthState {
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

fn home_dir() -> Option<PathBuf> {
    if cfg!(windows) {
        env::var_os("USERPROFILE").map(PathBuf::from)
    } else {
        env::var_os("HOME").map(PathBuf::from)
    }
}

fn oauth_creds_path() -> Option<PathBuf> {
    Some(home_dir()?.join(".gemini").join("oauth_creds.json"))
}

fn has_valid_oauth_creds() -> bool {
    let Some(path) = oauth_creds_path() else {
        return false;
    };
    let Ok(text) = fs::read_to_string(&path) else {
        return false;
    };
    let Ok(val) = serde_json::from_str::<Value>(&text) else {
        return false;
    };
    val.get("refresh_token")
        .and_then(Value::as_str)
        .is_some_and(|s| !s.trim().is_empty())
        || val
            .get("access_token")
            .and_then(Value::as_str)
            .is_some_and(|s| !s.trim().is_empty())
}

fn discover_gemini() -> Option<PathBuf> {
    let mut candidates = Vec::new();
    if cfg!(windows) {
        if let Some(appdata) = env::var_os("APPDATA") {
            candidates.push(PathBuf::from(&appdata).join("npm/gemini.cmd"));
            candidates.push(PathBuf::from(&appdata).join("npm/gemini.exe"));
        }
    } else {
        if let Some(home) = home_dir() {
            candidates.push(home.join(".npm-global/bin/gemini"));
            candidates.push(home.join(".local/bin/gemini"));
        }
        candidates.push(PathBuf::from("/opt/homebrew/bin/gemini"));
        candidates.push(PathBuf::from("/usr/local/bin/gemini"));
        candidates.push(PathBuf::from("/usr/bin/gemini"));
    }

    if let Some(path_var) = env::var_os("PATH") {
        for dir in env::split_paths(&path_var) {
            if cfg!(windows) {
                candidates.push(dir.join("gemini.exe"));
                candidates.push(dir.join("gemini.cmd"));
            } else {
                candidates.push(dir.join("gemini"));
            }
        }
    }

    candidates
        .into_iter()
        .find(|p| p.is_absolute() && p.is_file())
}

fn xray_disconnected_marker_path() -> Option<PathBuf> {
    if cfg!(windows) {
        env::var_os("LOCALAPPDATA")
            .map(PathBuf::from)
            .map(|p| p.join("X-Ray by Looplet").join("gemini-oauth-disconnected"))
    } else {
        home_dir().map(|h| h.join(".config").join("xray-by-looplet").join("gemini-oauth-disconnected"))
    }
}

pub fn is_xray_disconnected_at(marker: Option<&Path>) -> bool {
    marker.is_some_and(|p| p.is_file())
}

pub fn set_xray_disconnected_at(marker: Option<&Path>, disconnected: bool) {
    let Some(path) = marker else { return };
    if disconnected {
        if let Some(parent) = path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let _ = fs::write(path, b"disconnected-in-xray\n");
    } else {
        let _ = fs::remove_file(path);
    }
}

pub fn validate_turn_payload(turn: &GeminiOAuthTurn) -> Checked<()> {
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

fn gemini_command(exe: &Path) -> Command {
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

fn normalize_turn_json(mut val: Value) -> Option<String> {
    let kind = val.get("kind").and_then(Value::as_str)?.to_string();
    if let Some(obj) = val.as_object_mut() {
        if kind == "tool" {
            let empty_args = obj
                .get("arguments")
                .and_then(Value::as_str)
                .map(|s| s.trim().is_empty())
                .unwrap_or(true);
            if empty_args {
                obj.insert("arguments".into(), Value::String("{}".into()));
            }
            if obj.get("text").and_then(Value::as_str).is_some_and(|s| !s.is_empty()) {
                obj.insert("text".into(), Value::String(String::new()));
            }
        }
    }
    Some(val.to_string())
}

pub fn extract_json_payload(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    // Try direct JSON envelope from `gemini --output-format json` (tolerate leading log lines)
    let json_candidate = trimmed
        .find('{')
        .map(|i| &trimmed[i..])
        .unwrap_or(trimmed);
    if let Ok(val) = serde_json::from_str::<Value>(json_candidate) {
        if val.get("kind").is_some() {
            return normalize_turn_json(val);
        }
        if let Some(resp) = val.get("response").and_then(Value::as_str) {
            if let Some(inner) = extract_json_payload(resp) {
                return Some(inner);
            }
        }
    }
    // Strip markdown code fences if model wrapped the JSON object
    let cleaned = trimmed
        .trim_start_matches("```json")
        .trim_start_matches("```")
        .trim_end_matches("```")
        .trim();
    if let Ok(val) = serde_json::from_str::<Value>(cleaned) {
        if val.get("kind").is_some() {
            return normalize_turn_json(val);
        }
    }
    // Locate first balanced JSON object containing `"kind"`
    let start = cleaned.find('{')?;
    let end = cleaned.rfind('}')?;
    if end > start {
        let slice = &cleaned[start..=end];
        if let Ok(val) = serde_json::from_str::<Value>(slice) {
            if val.get("kind").is_some() {
                return normalize_turn_json(val);
            }
        }
    }
    None
}

fn build_gemini_turn_args() -> [&'static str; 7] {
    [
        "--skip-trust",
        "-m",
        "gemini-2.5-flash",
        "-p",
        "",
        "--output-format",
        "json",
    ]
}

fn auth(state: GeminiOAuthState, action: &str) -> Checked<GeminiOAuthConnection> {
    let pending = conn("pending", "Finish signing in with Google in your browser.");
    if let Some(job) = state.current() {
        if matches!(job.kind, Kind::Login) {
            if action == "cancel" {
                job.stop();
                return Ok(conn("signedOut", "Google sign-in cancelled."));
            }
            if matches!(action, "login" | "status") {
                return Ok(pending);
            }
        }
    }
    let exe = discover_gemini().ok_or(UNAVAILABLE)?;
    match action {
        "status" | "cancel" => {}
        "login" => {
            let lease = state.reserve(Kind::Login)?;
            state.failed_login.store(false, Ordering::Release);
            let marker = xray_disconnected_marker_path();
            set_xray_disconnected_at(marker.as_deref(), false);
            let exe_bg = exe.clone();
            tauri::async_runtime::spawn_blocking(move || {
                let signed_in = if has_valid_oauth_creds() {
                    true
                } else {
                    let mut cmd = gemini_command(&exe_bg);
                    cmd.args(["--skip-trust", "-p", "Reply OK", "--output-format", "json"]);
                    let _ = lease.job.run(cmd, None, Duration::from_secs(300));
                    has_valid_oauth_creds()
                };
                let failed = !signed_in && !lease.job.stopped.load(Ordering::Acquire);
                lease.state.failed_login.store(failed, Ordering::Release);
                drop(lease);
            });
            return Ok(pending);
        }
        "logout" => {
            let _lease = state.reserve(Kind::Logout)?;
            state.failed_login.store(false, Ordering::Release);
            // Never delete the user's global ~/.gemini/oauth_creds.json (which belongs to standalone Gemini CLI).
            // Record an X-Ray-local disconnect marker instead.
            let marker = xray_disconnected_marker_path();
            set_xray_disconnected_at(marker.as_deref(), true);
            return Ok(conn(
                "signedOut",
                "Disconnected Gemini (Google account) in X-Ray. Your standalone Gemini CLI sign-in was left intact.",
            ));
        }
        _ => return Err(INVALID),
    }

    let marker = xray_disconnected_marker_path();
    if !is_xray_disconnected_at(marker.as_deref()) && has_valid_oauth_creds() {
        Ok(conn(
            "connected",
            "Gemini is signed in with your Google account (no API key).",
        ))
    } else {
        if state.failed_login.swap(false, Ordering::AcqRel) {
            return Err(FAILED);
        }
        Ok(conn("signedOut", SIGN_IN))
    }
}

#[tauri::command]
pub async fn xray_gemini_oauth_connection(
    state: State<'_, GeminiOAuthState>,
    action: String,
) -> Result<GeminiOAuthConnection, String> {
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
pub fn xray_gemini_oauth_cancel(state: State<'_, GeminiOAuthState>, request_id: String) {
    if let Some(job) = state.current() {
        if matches!(&job.kind, Kind::Turn(id) if id == &request_id) {
            job.stop();
        }
    }
}

#[tauri::command]
pub async fn xray_gemini_oauth_turn(
    state: State<'_, GeminiOAuthState>,
    turn: GeminiOAuthTurn,
) -> Result<GeminiOAuthReply, String> {
    if let Err(reason) = validate_turn_payload(&turn) {
        return Err(reason.into());
    }
    let state = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let exe = discover_gemini().ok_or(UNAVAILABLE)?;
        let lease = state.reserve(Kind::Turn(turn.request_id.clone()))?;
        let marker = xray_disconnected_marker_path();
        if is_xray_disconnected_at(marker.as_deref()) || !has_valid_oauth_creds() {
            return Err(SIGN_IN);
        }
        let strict_prompt = format!(
            "{}\n\nIMPORTANT: Return ONLY a raw JSON object matching {{\"kind\":\"answer\"|\"tool\",\"text\":string,\"tool\":string,\"arguments\":string}} with no markdown fences or prose outside the JSON.",
            turn.prompt
        );
        let mut cmd = gemini_command(&exe);
        cmd.args(build_gemini_turn_args());
        let (ok, stdout) = lease.job.run(
            cmd,
            Some(strict_prompt.as_bytes()),
            Duration::from_millis(turn.timeout_ms),
        )?;
        if !ok || stdout.trim().is_empty() {
            return Err(FAILED);
        }
        let text = extract_json_payload(&stdout).ok_or(FAILED)?;
        let json_slice = stdout
            .trim()
            .find('{')
            .map(|i| &stdout.trim()[i..])
            .unwrap_or(stdout.trim());
        let envelope: Option<Value> = serde_json::from_str(json_slice).ok();
        let stats = envelope
            .as_ref()
            .and_then(|v| v.get("stats"))
            .and_then(|s| s.get("models"));
        let input_tokens = stats.and_then(|m| {
            m.as_object().and_then(|o| {
                o.values()
                    .next()
                    .and_then(|v| v.get("tokens"))
                    .and_then(|t| t.get("prompt"))
                    .and_then(Value::as_u64)
            })
        });
        let output_tokens = stats.and_then(|m| {
            m.as_object().and_then(|o| {
                o.values()
                    .next()
                    .and_then(|v| v.get("tokens"))
                    .and_then(|t| t.get("candidates"))
                    .and_then(Value::as_u64)
            })
        });
        Ok(GeminiOAuthReply {
            text,
            input_tokens,
            output_tokens,
            sources: Vec::new(),
        })
    })
    .await
    .map_err(|_| FAILED.to_string())?
    .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn turn_args_skip_trust_and_use_fast_model() {
        let args = build_gemini_turn_args();
        assert!(args.contains(&"--skip-trust"));
        assert!(args.contains(&"--output-format"));
        assert!(args.contains(&"json"));
        assert!(args.contains(&"-m"));
    }

    #[test]
    fn extract_json_normalizes_tool_arguments_and_preamble() {
        let raw = "Notice line\n{\"response\":\"```json\\n{\\\"kind\\\":\\\"tool\\\",\\\"text\\\":\\\"Checking\\\",\\\"tool\\\":\\\"read_project_context\\\",\\\"arguments\\\":\\\"\\\"}\\n```\"}";
        let out = extract_json_payload(raw).expect("should extract normalized JSON");
        let parsed: Value = serde_json::from_str(&out).unwrap();
        assert_eq!(parsed["kind"], "tool");
        assert_eq!(parsed["text"], "");
        assert_eq!(parsed["tool"], "read_project_context");
        assert_eq!(parsed["arguments"], "{}");
    }
}
