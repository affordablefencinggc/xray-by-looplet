//! Native Claude transport via Anthropic's official Claude CLI OAuth browser sign-in.
//! No API keys are stored or requested by X-Ray — Claude CLI owns browser OAuth credentials.
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    env,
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
    request_id: String,
    prompt: String,
    #[serde(default)]
    images: Vec<ClaudeImage>,
    timeout_ms: u64,
    #[serde(default)]
    web_search: bool,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct ClaudeImage {
    mime_type: String,
    data: String,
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
            candidates.push(PathBuf::from(&appdata).join("npm/claude.cmd"));
            candidates.push(PathBuf::from(&appdata).join("npm/claude.exe"));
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

fn claude_command(exe: &Path) -> Command {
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
            let mut cmd = claude_command(&exe);
            cmd.args(["auth", "logout"]);
            let _ = lease.job.run(cmd, None, Duration::from_secs(12))?;
            return Ok(conn("signedOut", "Signed out of Claude in X-Ray."));
        }
        _ => return Err(INVALID),
    }

    if check_logged_in(&exe, &Job::new(Kind::Status))? {
        Ok(conn(
            "connected",
            "Claude is signed in via claude.ai (no API key).",
        ))
    } else {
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

#[tauri::command]
pub async fn xray_claude_turn(
    state: State<'_, ClaudeState>,
    turn: ClaudeTurn,
) -> Result<ClaudeReply, String> {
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
        let exe = discover_claude().ok_or(UNAVAILABLE)?;
        let lease = state.reserve(Kind::Turn(turn.request_id.clone()))?;
        if !check_logged_in(&exe, &lease.job)? {
            return Err(SIGN_IN);
        }
        let compact_schema = serde_json::from_str::<Value>(SCHEMA)
            .map_err(|_| FAILED)?
            .to_string();
        let mut cmd = claude_command(&exe);
        cmd.args([
            "-p",
            "--output-format",
            "json",
            "--json-schema",
            &compact_schema,
            "--tools",
            "",
            "--no-session-persistence",
        ]);
        let (ok, stdout) = lease.job.run(
            cmd,
            Some(turn.prompt.as_bytes()),
            Duration::from_millis(turn.timeout_ms),
        )?;
        if !ok || stdout.trim().is_empty() {
            return Err(FAILED);
        }
        let envelope: Value = serde_json::from_str(stdout.trim()).map_err(|_| FAILED)?;
        let payload = envelope
            .get("structured_output")
            .cloned()
            .or_else(|| {
                envelope
                    .get("result")
                    .and_then(Value::as_str)
                    .and_then(|s| serde_json::from_str::<Value>(s).ok())
            })
            .ok_or(FAILED)?;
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
    })
    .await
    .map_err(|_| FAILED.to_string())?
    .map_err(|e| e.to_string())
}
