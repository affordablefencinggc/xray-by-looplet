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
    request_id: String,
    prompt: String,
    #[serde(default)]
    images: Vec<GeminiOAuthImage>,
    timeout_ms: u64,
    #[serde(default)]
    web_search: bool,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct GeminiOAuthImage {
    mime_type: String,
    data: String,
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

fn gemini_command(exe: &Path) -> Command {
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

fn extract_json_payload(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    // Try direct JSON envelope from `gemini --output-format json`
    if let Ok(val) = serde_json::from_str::<Value>(trimmed) {
        if val.get("kind").is_some() {
            return Some(val.to_string());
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
            return Some(val.to_string());
        }
    }
    // Locate first balanced JSON object containing `"kind"`
    let start = cleaned.find('{')?;
    let end = cleaned.rfind('}')?;
    if end > start {
        let slice = &cleaned[start..=end];
        if let Ok(val) = serde_json::from_str::<Value>(slice) {
            if val.get("kind").is_some() {
                return Some(val.to_string());
            }
        }
    }
    None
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
            let exe_bg = exe.clone();
            tauri::async_runtime::spawn_blocking(move || {
                let signed_in = if has_valid_oauth_creds() {
                    true
                } else {
                    let mut cmd = gemini_command(&exe_bg);
                    cmd.args(["-p", "Reply OK", "--output-format", "json"]);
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
            if let Some(path) = oauth_creds_path() {
                let _ = fs::remove_file(path);
            }
            return Ok(conn(
                "signedOut",
                "Signed out of Gemini (Google account) in X-Ray.",
            ));
        }
        _ => return Err(INVALID),
    }

    if has_valid_oauth_creds() {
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
    if turn.request_id.is_empty()
        || turn.request_id.len() > 128
        || !(10_000..=300_000).contains(&turn.timeout_ms)
        || turn.prompt.trim().is_empty()
        || turn.prompt.len() > 12 * MIB
    {
        return Err(INVALID.into());
    }
    let state = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let exe = discover_gemini().ok_or(UNAVAILABLE)?;
        let lease = state.reserve(Kind::Turn(turn.request_id.clone()))?;
        if !has_valid_oauth_creds() {
            return Err(SIGN_IN);
        }
        let strict_prompt = format!(
            "{}\n\nIMPORTANT: Return ONLY a raw JSON object matching {{\"kind\":\"answer\"|\"tool\",\"text\":string,\"tool\":string,\"arguments\":string}} with no markdown fences or prose outside the JSON.",
            turn.prompt
        );
        let mut cmd = gemini_command(&exe);
        cmd.args(["-p", "", "--output-format", "json"]);
        let (ok, stdout) = lease.job.run(
            cmd,
            Some(strict_prompt.as_bytes()),
            Duration::from_millis(turn.timeout_ms),
        )?;
        if !ok || stdout.trim().is_empty() {
            return Err(FAILED);
        }
        let text = extract_json_payload(&stdout).ok_or(FAILED)?;
        let envelope: Option<Value> = serde_json::from_str(stdout.trim()).ok();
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
