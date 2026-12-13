//! Native ChatGPT transport. Codex owns browser sign-in and its credentials.
//! The renderer supplies data only. X-Ray validates and runs declared tools.
use base64::{engine::general_purpose::STANDARD, Engine as _};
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
const DISABLED: &[&str] = &[
    "shell_tool",
    "unified_exec",
    "apps",
    "plugins",
    "hooks",
    "browser_use",
    "computer_use",
    "multi_agent",
    "image_generation",
    "view_image",
    "skill_search",
    "shell_snapshot",
];
const MIB: usize = 1024 * 1024;
const FAILED: &str = "ChatGPT could not complete the request. Check your connection and try again.";
const CANCELLED: &str = "ChatGPT request cancelled.";
const INVALID: &str = "The ChatGPT request is invalid or too large.";
const IMAGE: &str = "An attached image could not be read. Use PNG, JPEG or WebP.";
const STORAGE: &str = "X-Ray could not prepare its private ChatGPT folder.";
const TIMEOUT: &str = "ChatGPT took too long. Try a shorter request.";
const BUSY: &str = "Finish or cancel the current ChatGPT request first.";
const SIGN_IN: &str = "Sign in to ChatGPT in X-Ray first.";
const UNAVAILABLE: &str = "X-Ray could not find the native Codex CLI on this computer.";
type Checked<T> = Result<T, &'static str>;

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Turn {
    request_id: String,
    prompt: String,
    images: Vec<Image>,
    timeout_ms: u64,
    #[serde(default)]
    web_search: bool,
}
#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Image {
    mime_type: String,
    data: String,
}

#[derive(Serialize, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Source {
    title: String,
    url: String,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Reply {
    text: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    input_tokens: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    output_tokens: Option<u64>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    sources: Vec<Source>,
}

#[derive(Serialize)]
pub struct Connection {
    state: &'static str,
    message: &'static str,
}
fn connection(state: &'static str, message: &'static str) -> Connection {
    Connection { state, message }
}

struct Cli {
    exe: PathBuf,
    home: PathBuf,
}

fn native_binary(path: &Path) -> bool {
    let mut magic = [0u8; 4];
    if !path.is_absolute()
        || !fs::symlink_metadata(path).is_ok_and(|m| m.file_type().is_file())
        || fs::File::open(path)
            .and_then(|mut file| file.read_exact(&mut magic))
            .is_err()
    {
        return false;
    }
    if cfg!(windows) {
        magic.starts_with(b"MZ")
    } else if cfg!(target_os = "macos") {
        matches!(
            u32::from_be_bytes(magic),
            0xcffaedfe | 0xfeedfacf | 0xcafebabe | 0xcafebabf
        )
    } else {
        &magic == b"\x7fELF"
    }
}

// Only native executables from installation directories. Never search the
// working directory, invoke a shell wrapper, or run a renderer-supplied path.
fn discover(home: &Path) -> Option<PathBuf> {
    let (platform, target, exe) = match env::consts::OS {
        "windows" => ("win32", "pc-windows-msvc", "codex.exe"),
        "macos" => ("darwin", "apple-darwin", "codex"),
        "linux" => ("linux", "unknown-linux-musl", "codex"),
        _ => return None,
    };
    let (arch, cpu) = match env::consts::ARCH {
        "aarch64" => ("arm64", "aarch64"),
        "x86_64" => ("x64", "x86_64"),
        _ => return None,
    };
    let mut paths = Vec::new();
    let roots = if cfg!(windows) {
        env::var_os("APPDATA")
            .map(|p| PathBuf::from(p).join("npm/node_modules"))
            .into_iter()
            .collect::<Vec<_>>()
    } else {
        [
            PathBuf::from("/usr/local"),
            PathBuf::from("/opt/homebrew"),
            PathBuf::from("/usr"),
            home.join(".npm-global"),
            home.join(".local"),
        ]
        .into_iter()
        .map(|p| p.join("lib/node_modules"))
        .collect()
    };
    for root in roots {
        for prefix in [root.join("@openai/codex/node_modules"), root] {
            for dir in ["bin", "codex"] {
                paths.push(prefix.join(format!(
                    "@openai/codex-{platform}-{arch}/vendor/{cpu}-{target}/{dir}/{exe}"
                )));
            }
        }
    }
    if cfg!(windows) {
        for key in ["ProgramFiles", "LOCALAPPDATA"] {
            if let Some(dir) = env::var_os(key) {
                let root = PathBuf::from(dir);
                paths.push(root.join("OpenAI/Codex/bin/codex.exe"));
                paths.push(root.join("Programs/Codex/bin/codex.exe"));
            }
        }
    } else {
        for root in ["/opt/homebrew", "/usr/local", "/usr"] {
            paths.push(Path::new(root).join("bin/codex"));
        }
    }
    paths.push(home.join(".local/bin").join(exe));
    paths.push(home.join(".cargo/bin").join(exe));
    paths.into_iter().find(|path| native_binary(path))
}

fn private_dir(path: &Path, existing: bool) -> Checked<()> {
    #[cfg(unix)]
    let result = {
        use std::os::unix::fs::DirBuilderExt;
        fs::DirBuilder::new().mode(0o700).create(path)
    };
    #[cfg(not(unix))]
    let result = fs::create_dir(path);
    match result {
        Ok(()) => Ok(()),
        Err(e)
            if existing
                && e.kind() == std::io::ErrorKind::AlreadyExists
                && fs::symlink_metadata(path).is_ok_and(|m| m.file_type().is_dir()) =>
        {
            Ok(())
        }
        _ => Err(STORAGE),
    }
}

impl Cli {
    fn open() -> Checked<Self> {
        let root = env::home_dir().filter(|p| p.is_absolute()).ok_or(STORAGE)?;
        let exe = discover(&root).ok_or(UNAVAILABLE)?;
        let app = root.join(".xray-by-looplet");
        let home = app.join("chatgpt");
        private_dir(&app, true)?;
        private_dir(&home, true)?;
        Ok(Self { exe, home })
    }

    fn command(&self, files: &TurnFiles) -> Checked<Command> {
        let mut cmd = Command::new(&self.exe);
        // No inherited provider keys, service URLs or personal CODEX_HOME.
        cmd.env_clear();
        for key in [
            "USER",
            "HOME",
            "USERPROFILE",
            "APPDATA",
            "LOCALAPPDATA",
            "PROGRAMDATA",
            "SYSTEMROOT",
            "WINDIR",
            "PROGRAMFILES",
            "TEMP",
            "TMP",
            "TMPDIR",
            "LANG",
            "DISPLAY",
            "WAYLAND_DISPLAY",
            "XDG_RUNTIME_DIR",
            "DBUS_SESSION_BUS_ADDRESS",
        ] {
            if let Some(value) = env::var_os(key) {
                cmd.env(key, value);
            }
        }
        #[cfg(windows)]
        cmd.env(
            "PATH",
            PathBuf::from(env::var_os("SYSTEMROOT").unwrap_or_else(|| r"C:\Windows".into()))
                .join("System32"),
        );
        #[cfg(not(windows))]
        cmd.env("PATH", "/usr/bin:/bin:/usr/sbin:/sbin");
        cmd.env("CODEX_HOME", &self.home).current_dir(&files.dir);
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x08000000);
        }
        // Only the isolated session persists. Login diagnostics can contain
        // OAuth details and must leave with this invocation's private files.
        let log_dir = serde_json::to_string(&files.dir).map_err(|_| STORAGE)?;
        cmd.args([
            "-c",
            "cli_auth_credentials_store=\"file\"",
            "-c",
            "history.persistence=\"none\"",
            "-c",
        ])
        .arg(format!("log_dir={log_dir}"));
        Ok(cmd)
    }

    fn status(&self, job: &Job, files: &TurnFiles) -> Checked<bool> {
        let mut cmd = self.command(files)?;
        cmd.args(["login", "status"]);
        let (ok, out, err) = job.run(cmd, None, Duration::from_secs(8))?;
        let message = format!("{out}\n{err}").to_ascii_lowercase();
        signed_in(ok, &message)
    }
}

fn signed_in(ok: bool, message: &str) -> Checked<bool> {
    if [
        "not logged in",
        "signed out",
        "api key",
        "api_key",
        "api-key",
        "apikey",
    ]
    .iter()
    .any(|&s| message.contains(s))
    {
        return Ok(false);
    }
    if ok
        && message.lines().any(|line| {
            matches!(
                line.trim().trim_end_matches('.'),
                "logged in using chatgpt" | "logged in with chatgpt"
            )
        })
    {
        Ok(true)
    } else {
        Err(FAILED)
    }
}

enum Kind {
    Login,
    Logout,
    Status,
    Turn(String),
}
struct Job {
    kind: Kind,
    stopped: AtomicBool,
    child: Mutex<Option<Child>>,
}
impl Job {
    fn new(kind: Kind) -> Self {
        Self {
            kind,
            stopped: AtomicBool::new(false),
            child: Mutex::new(None),
        }
    }
    fn stop(&self) {
        self.stopped.store(true, Ordering::Release);
        if let Ok(mut slot) = self.child.lock() {
            if let Some(child) = slot.as_mut() {
                let _ = child.kill();
            }
        }
    }

    // Drain output concurrently with stdin. Poll outside the state lock, so
    // cancellation also works if a child stops reading a long prompt.
    fn run(
        &self,
        mut cmd: Command,
        input: Option<String>,
        timeout: Duration,
    ) -> Checked<(bool, String, String)> {
        let start = Instant::now();
        let mut slot = self.child.lock().map_err(|_| FAILED)?;
        if self.stopped.load(Ordering::Acquire) {
            return Err(CANCELLED);
        }
        let mut child = cmd
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|_| FAILED)?;
        let mut stdin = child.stdin.take().expect("piped stdin");
        let stdout = child.stdout.take().expect("piped stdout");
        let stderr = child.stderr.take().expect("piped stderr");
        *slot = Some(child);
        drop(slot);
        let writer =
            thread::spawn(move || stdin.write_all(input.as_deref().unwrap_or("").as_bytes()));
        let out = thread::spawn(move || bounded_output(stdout, 4 * MIB));
        let err = thread::spawn(move || bounded_output(stderr, 64 * 1024));
        let status = loop {
            {
                let mut slot = self.child.lock().map_err(|_| FAILED)?;
                let child = slot.as_mut().ok_or(FAILED)?;
                let result = if self.stopped.load(Ordering::Acquire) {
                    Err(CANCELLED)
                } else if start.elapsed() >= timeout {
                    Err(TIMEOUT)
                } else {
                    child.try_wait().map_err(|_| FAILED)
                };
                if !matches!(result, Ok(None)) {
                    if result.is_err() {
                        let _ = child.kill();
                        let _ = child.wait();
                    }
                    slot.take();
                    break result;
                }
            }
            thread::sleep(Duration::from_millis(30));
        };
        let sent = writer.join();
        let stdout = out.join();
        let stderr = err.join();
        // A normal signed-out status exits 1. A signal or another abnormal
        // exit is never authority to replace an existing sign-in.
        let ok = match status?.ok_or(FAILED)?.code() {
            Some(0) => true,
            Some(1) => false,
            _ => return Err(FAILED),
        };
        sent.map_err(|_| FAILED)?.map_err(|_| FAILED)?;
        Ok((
            ok,
            stdout.map_err(|_| FAILED)??,
            stderr.map_err(|_| FAILED)??,
        ))
    }
}

fn bounded_output(reader: impl Read, limit: usize) -> Checked<String> {
    let mut data = Vec::new();
    reader
        .take(limit as u64 + 1)
        .read_to_end(&mut data)
        .map_err(|_| FAILED)?;
    if data.len() > limit {
        return Err(FAILED);
    }
    String::from_utf8(data).map_err(|_| FAILED)
}

// A turn reserves the same slot as login/logout until the CLI has exited and
// its files are removed. Never replace a session under an active turn.
#[derive(Default, Clone)]
pub struct ChatGptState {
    slot: Arc<Mutex<Option<Arc<Job>>>>,
    failed_login: Arc<AtomicBool>,
}
struct Lease {
    state: ChatGptState,
    job: Arc<Job>,
}
impl Drop for Lease {
    fn drop(&mut self) {
        if let Ok(mut slot) = self.state.slot.lock() {
            slot.take();
        }
    }
}
impl ChatGptState {
    fn reserve(&self, kind: Kind) -> Checked<Lease> {
        let mut slot = self.slot.lock().map_err(|_| FAILED)?;
        if slot.is_some() {
            return Err(BUSY);
        }
        let job = Arc::new(Job::new(kind));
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

// Starting OAuth can revoke an existing session. Only a confirmed signed-out
// profile should open the browser, even after an explicit Sign in request.
fn sign_in_if_needed(
    status: Checked<bool>,
    login: impl FnOnce() -> Checked<bool>,
) -> Checked<bool> {
    if status? {
        Ok(true)
    } else {
        login()
    }
}

fn auth(state: ChatGptState, action: &str) -> Checked<Connection> {
    let pending = connection("pending", "Finish signing in to ChatGPT in your browser.");
    if let Some(job) = state.current() {
        if matches!(job.kind, Kind::Login) {
            if action == "cancel" {
                job.stop();
                return Ok(connection("signedOut", "ChatGPT sign-in cancelled."));
            }
            if matches!(action, "login" | "status") {
                return Ok(pending);
            }
        }
    }
    let cli = Cli::open()?;
    let files = TurnFiles::new(&env::temp_dir())?;
    match action {
        "status" | "cancel" => {}
        "login" => {
            let lease = state.reserve(Kind::Login)?;
            state.failed_login.store(false, Ordering::Release);
            // Browser authentication can take minutes. A status poll observes
            // the CLI's own session once the child exits.
            tauri::async_runtime::spawn_blocking(move || {
                let done = sign_in_if_needed(cli.status(&lease.job, &files), || {
                    let mut cmd = cli.command(&files)?;
                    cmd.arg("login");
                    Ok(lease.job.run(cmd, None, Duration::from_secs(300))?.0)
                });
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
            let mut cmd = cli.command(&files)?;
            cmd.arg("logout");
            if !lease.job.run(cmd, None, Duration::from_secs(10))?.0
                || cli.status(&lease.job, &files)?
            {
                return Err(FAILED);
            }
            return Ok(connection("signedOut", "Signed out of ChatGPT in X-Ray."));
        }
        _ => return Err(INVALID),
    }
    if cli.status(&Job::new(Kind::Status), &files)? {
        Ok(connection("connected", "Signed in to ChatGPT in X-Ray."))
    } else {
        if state.failed_login.swap(false, Ordering::AcqRel) {
            return Err(FAILED);
        }
        Ok(connection("signedOut", SIGN_IN))
    }
}

#[tauri::command]
pub async fn xray_chatgpt_connection(
    state: State<'_, ChatGptState>,
    action: String,
) -> Result<Connection, String> {
    let state = state.inner().clone();
    let result = tauri::async_runtime::spawn_blocking(move || auth(state, &action))
        .await
        .unwrap_or(Err(FAILED));
    Ok(match result {
        Ok(value) => value,
        Err(UNAVAILABLE) => connection("unavailable", UNAVAILABLE),
        Err(reason) => connection("failed", reason),
    })
}

#[tauri::command]
pub fn xray_chatgpt_cancel(state: State<'_, ChatGptState>, request_id: String) {
    if let Some(job) = state.current() {
        if matches!(&job.kind, Kind::Turn(id) if id == &request_id) {
            job.stop();
        }
    }
}

fn validate(turn: &Turn) -> Checked<()> {
    if turn.request_id.is_empty()
        || turn.request_id.len() > 128
        || !turn
            .request_id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"-_.:".contains(&b))
        || !(10_000..=300_000).contains(&turn.timeout_ms)
        || turn.prompt.len() > 14 * MIB
        || turn.prompt.trim().is_empty()
        || (turn.web_search && !turn.images.is_empty())
        || turn.images.len() > 32
        || turn.images.iter().map(|i| i.data.len()).sum::<usize>() > 12 * MIB
        || turn.images.iter().any(|i| i.mime_type.len() > 16)
        || serde_json::to_vec(turn).map_err(|_| INVALID)?.len() > 14 * MIB
    {
        return Err(INVALID);
    }
    Ok(())
}

fn image(image: &Image) -> Checked<(&'static str, Vec<u8>)> {
    let bytes = STANDARD.decode(&image.data).map_err(|_| IMAGE)?;
    let ext = match image.mime_type.as_str() {
        "image/png" if bytes.starts_with(b"\x89PNG\r\n\x1a\n") => "png",
        "image/jpeg" if bytes.starts_with(b"\xff\xd8\xff") => "jpg",
        "image/webp" if bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(&b"WEBP"[..]) => {
            "webp"
        }
        _ => return Err(IMAGE),
    };
    Ok((ext, bytes))
}

struct TurnFiles {
    dir: PathBuf,
}
impl TurnFiles {
    fn new(root: &Path) -> Checked<Self> {
        use std::time::{SystemTime, UNIX_EPOCH};
        if !root.is_absolute() {
            return Err(STORAGE);
        }
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_err(|_| STORAGE)?
            .as_nanos();
        let dir = root.join(format!("xray-chatgpt-{}-{nonce}", std::process::id()));
        private_dir(&dir, false)?;
        Ok(Self { dir })
    }
    fn write(&mut self, name: &str, bytes: &[u8]) -> Checked<PathBuf> {
        let path = self.dir.join(name);
        let mut file = fs::File::create_new(&path).map_err(|_| STORAGE)?;
        file.write_all(bytes).map_err(|_| STORAGE)?;
        Ok(path)
    }
}
impl Drop for TurnFiles {
    fn drop(&mut self) {
        // This is an exclusively created, single-level scratch directory.
        // Remove the CLI's own diagnostics as well as schema and image files.
        if let Ok(entries) = fs::read_dir(&self.dir) {
            for entry in entries.flatten() {
                let _ = fs::remove_file(entry.path());
            }
        }
        let _ = fs::remove_dir(&self.dir);
    }
}

fn exec_command(
    cli: &Cli,
    files: &mut TurnFiles,
    images: &[Image],
    web_search: bool,
) -> Checked<Command> {
    let mut cmd = cli.command(files)?;
    cmd.args([
        "exec",
        "--ignore-user-config",
        "--ignore-rules",
        "--ephemeral",
        "--skip-git-repo-check",
        "--sandbox",
        "read-only",
        "--json",
        "--color",
        "never",
        "-C",
    ])
    .arg(&files.dir);
    let web_search_cfg = if web_search {
        "web_search=\"live\""
    } else {
        "web_search=\"disabled\""
    };
    for setting in [
        "model_provider=\"openai\"",
        "forced_login_method=\"chatgpt\"",
        "model_reasoning_effort=\"low\"",
        web_search_cfg,
        "project_doc_max_bytes=0",
        "skills.include_instructions=false",
        "suppress_unstable_features_warning=true",
        "mcp_servers={}",
    ] {
        cmd.args(["-c", setting]);
    }
    for feature in DISABLED {
        cmd.arg("--disable").arg(feature);
    }
    if !images.is_empty() && files.dir.to_string_lossy().contains(',') {
        return Err(IMAGE);
    }
    for (i, attachment) in images.iter().enumerate() {
        let (ext, bytes) = image(attachment)?;
        cmd.arg("--image")
            .arg(files.write(&format!("{i}.{ext}"), &bytes)?);
    }
    cmd.arg("--output-schema")
        .arg(files.write("output.json", SCHEMA.as_bytes())?)
        .args(["--enable", "skip_host_skill_discovery", "-"]);
    Ok(cmd)
}

fn valid_http_url(url: &str) -> bool {
    let rest = if let Some(r) = url.strip_prefix("https://") {
        r
    } else if let Some(r) = url.strip_prefix("http://") {
        r
    } else {
        return false;
    };
    if url.len() > 4000 || url.bytes().any(|b| b <= b' ' || b == 0x7f) {
        return false;
    }
    let authority = rest.split(['/', '?', '#']).next().unwrap_or("");
    !authority.is_empty() && !authority.contains('@')
}

fn collect_search_sources(item: &Value, into: &mut Vec<Source>) {
    let Some(results) = item["results"].as_array() else {
        return;
    };
    for entry in results {
        if into.len() >= 50 {
            return;
        }
        let Some(url) = entry["url"].as_str() else {
            continue;
        };
        if !valid_http_url(url) || into.iter().any(|s| s.url == url) {
            continue;
        }
        let collapsed: String = entry["title"]
            .as_str()
            .unwrap_or("")
            .split_whitespace()
            .collect::<Vec<_>>()
            .join(" ");
        let title: String = if collapsed.is_empty() {
            url.split("://")
                .nth(1)
                .and_then(|r| r.split('/').next())
                .unwrap_or("Web source")
                .chars()
                .take(500)
                .collect()
        } else {
            collapsed.chars().take(500).collect()
        };
        into.push(Source {
            title,
            url: url.to_string(),
        });
    }
}

fn parse_reply(stdout: &str, allow_web_search: bool) -> Checked<Reply> {
    let mut text = None;
    let mut result = None;
    let mut sources = Vec::new();
    for line in stdout.lines().filter(|s| !s.trim().is_empty()) {
        let event: Value = serde_json::from_str(line).map_err(|_| FAILED)?;
        if result.is_some() {
            return Err(FAILED);
        }
        let item = &event["item"];
        match event["type"].as_str() {
            Some("turn.failed" | "error") => return Err(FAILED),
            Some("item.started" | "item.completed") => match item["type"].as_str() {
                Some("agent_message") if event["type"] == "item.completed" => {
                    text = item["text"].as_str().map(str::to_string);
                }
                Some("web_search") if allow_web_search => {
                    if event["type"] == "item.completed" {
                        collect_search_sources(item, &mut sources);
                    }
                }
                Some("agent_message" | "reasoning" | "todo_list") => (),
                _ => return Err(FAILED),
            },
            Some("turn.completed") => {
                let text = text.take().ok_or(FAILED)?;
                if text.len() > crate::assistant_ai::MAX_RESPONSE {
                    return Err(FAILED);
                }
                let reply: Value = serde_json::from_str(&text).map_err(|_| FAILED)?;
                if !matches!(reply["kind"].as_str(), Some("answer" | "tool"))
                    || !["text", "tool", "arguments"]
                        .iter()
                        .all(|key| reply[*key].is_string())
                    || reply.as_object().map_or(true, |fields| fields.len() != 4)
                {
                    return Err(FAILED);
                }
                let valid = |v: &Value| v.as_u64().filter(|n| *n <= 9_007_199_254_740_991);
                result = Some(Reply {
                    text,
                    input_tokens: valid(&event["usage"]["input_tokens"]),
                    output_tokens: valid(&event["usage"]["output_tokens"]),
                    sources: if allow_web_search {
                        std::mem::take(&mut sources)
                    } else {
                        Vec::new()
                    },
                });
            }
            _ => (),
        }
    }
    result.ok_or(FAILED)
}

fn execute(turn: Turn, lease: Lease) -> Checked<Reply> {
    let start = Instant::now();
    validate(&turn)?;
    let cli = Cli::open()?;
    let mut files = TurnFiles::new(&env::temp_dir())?;
    if !cli.status(&lease.job, &files)? {
        return Err(SIGN_IN);
    }
    let cmd = exec_command(&cli, &mut files, &turn.images, turn.web_search)?;
    let remaining = Duration::from_millis(turn.timeout_ms)
        .checked_sub(start.elapsed())
        .ok_or(TIMEOUT)?;
    let (ok, stdout, _) = lease.job.run(cmd, Some(turn.prompt), remaining)?;
    if !ok {
        return Err(FAILED);
    }
    parse_reply(&stdout, turn.web_search)
}

#[tauri::command]
pub async fn xray_chatgpt_turn(
    state: State<'_, ChatGptState>,
    turn: Turn,
) -> Result<Reply, String> {
    // Reserve before validating large images so an abort can find the turn.
    if turn.request_id.len() > 128 {
        return Err(INVALID.into());
    }
    let lease = state.reserve(Kind::Turn(turn.request_id.clone()))?;
    Ok(
        tauri::async_runtime::spawn_blocking(move || execute(turn, lease))
            .await
            .map_err(|_| FAILED)??,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn status_accepts_only_chatgpt_and_never_echoes_diagnostics() {
        assert_eq!(signed_in(true, "logged in using chatgpt.\r\n"), Ok(true));
        assert_eq!(signed_in(true, "logged in with chatgpt"), Ok(true));
        assert_eq!(signed_in(false, "logged in using chatgpt"), Err(FAILED));
        assert_eq!(signed_in(true, "not logged in using chatgpt"), Ok(false));
        assert_eq!(
            signed_in(true, "logged in using chatgpt\napi_key"),
            Ok(false)
        );
        assert_eq!(signed_in(true, "signed out"), Ok(false));
        assert_eq!(signed_in(false, "untrusted output"), Err(FAILED));
    }

    #[test]
    fn explicit_login_does_not_revoke_an_existing_or_unconfirmed_session() {
        let forbidden = || -> Checked<bool> { panic!("must not start a new sign-in") };
        assert_eq!(sign_in_if_needed(Ok(true), forbidden), Ok(true));
        assert_eq!(sign_in_if_needed(Err(FAILED), forbidden), Err(FAILED));
        assert_eq!(sign_in_if_needed(Err(CANCELLED), forbidden), Err(CANCELLED));
        assert_eq!(sign_in_if_needed(Ok(false), || Ok(true)), Ok(true));
        assert_eq!(sign_in_if_needed(Ok(false), || Ok(false)), Ok(false));
    }

    #[test]
    fn final_structured_message_only_and_no_cli_tools() {
        let text = r#"{"kind":"answer","text":"done","tool":"","arguments":"{}"}"#;
        let message = serde_json::json!({"type":"item.completed","item":{"type":"agent_message","text":text}});
        let done = r#"{"type":"turn.completed","usage":{"input_tokens":45,"output_tokens":19}}"#;
        let progress =
            r#"{"type":"item.completed","item":{"type":"agent_message","text":"progress"}}"#;
        let lines = format!("{progress}\n{message}\n{done}");
        let reply = parse_reply(&lines, false).unwrap();
        assert_eq!(reply.text, text);
        assert_eq!(
            (reply.input_tokens, reply.output_tokens),
            (Some(45), Some(19))
        );
        assert!(reply.sources.is_empty());
        assert!(parse_reply(&message.to_string(), false).is_err());
        assert!(parse_reply(&format!("{progress}\n{done}"), false).is_err());
        for item in [
            "command_execution",
            "file_change",
            "mcp_tool_call",
            "web_search",
        ] {
            let tool = serde_json::json!({"type":"item.started","item":{"type":item}});
            assert!(parse_reply(&format!("{tool}\n{lines}"), false).is_err());
        }
        assert!(parse_reply(&format!("{lines}\n{{\"type\":\"turn.failed\"}}"), false).is_err());
        assert!(bounded_output(&b"toolong"[..], 4).is_err());

        // Dedicated web_search turn: accepts web_search items, harvests grounded http(s) sources, still rejects shell/file/mcp tools.
        let search_start = serde_json::json!({"type":"item.started","item":{"type":"web_search","query":""}});
        let search_done = serde_json::json!({"type":"item.completed","item":{"type":"web_search","query":"NCC 2025","results":[
            {"title":"NCC Online\nOfficial","url":"https://ncc.abcb.gov.au/"},
            {"title":"Bad scheme","url":"javascript:alert(1)"},
            {"title":"Creds","url":"https://user:pass@example.com/"},
            {"title":"Duplicate","url":"https://ncc.abcb.gov.au/"}
        ]}});
        let search_reply = parse_reply(&format!("{search_start}\n{search_done}\n{lines}"), true).unwrap();
        assert_eq!(search_reply.sources, vec![Source { title: "NCC Online Official".into(), url: "https://ncc.abcb.gov.au/".into() }]);
        for forbidden in ["command_execution", "file_change", "mcp_tool_call"] {
            let tool = serde_json::json!({"type":"item.started","item":{"type":forbidden}});
            assert!(parse_reply(&format!("{tool}\n{lines}"), true).is_err());
        }
    }

    #[test]
    fn validate_turn_and_image_boundaries() {
        let mut turn = Turn {
            request_id: "request-1".into(),
            prompt: "hi".into(),
            images: vec![],
            timeout_ms: 10_000,
            web_search: false,
        };
        assert!(validate(&turn).is_ok());
        // Web search turns cannot carry attached project images.
        turn.web_search = true;
        assert!(validate(&turn).is_ok());
        turn.images = vec![Image {
            mime_type: "image/png".into(),
            data: STANDARD.encode(b"\x89PNG\r\n\x1a\n"),
        }];
        assert_eq!(validate(&turn), Err(INVALID));
        turn.web_search = false;
        turn.images.clear();
        turn.timeout_ms = 300_001;
        assert_eq!(validate(&turn), Err(INVALID));
        turn.timeout_ms = 300_000;
        let mut png = Image {
            mime_type: "image/png".into(),
            data: STANDARD.encode(b"\x89PNG\r\n\x1a\n"),
        };
        assert_eq!(image(&png).unwrap().0, "png");
        png.mime_type = "image/jpeg".into();
        assert_eq!(image(&png), Err(IMAGE));
        turn.images = (0..33)
            .map(|_| Image {
                mime_type: "image/png".into(),
                data: "".into(),
            })
            .collect();
        assert_eq!(validate(&turn), Err(INVALID));
        turn.images.truncate(1);
        turn.images[0].data = "x".repeat(12 * MIB + 1);
        assert_eq!(validate(&turn), Err(INVALID));
        turn.images.clear();
        turn.prompt = "\n".repeat(7 * MIB) + "hi";
        assert_eq!(validate(&turn), Err(INVALID));
    }

    #[test]
    fn isolated_command_has_no_user_tools_or_prompt_in_args_and_cleans_up() {
        let root = TurnFiles::new(&env::temp_dir()).unwrap();
        let cli = Cli {
            exe: env::current_exe().unwrap(),
            home: root.dir.clone(),
        };
        let mut files = TurnFiles::new(&cli.home).unwrap();
        let path = files.dir.clone();
        let png = Image {
            mime_type: "image/png".into(),
            data: STANDARD.encode(b"\x89PNG\r\n\x1a\n"),
        };
        let cmd = exec_command(&cli, &mut files, &[png], false).unwrap();
        let args: Vec<_> = cmd.get_args().map(|a| a.to_str().unwrap()).collect();
        assert!(args.contains(&"web_search=\"disabled\""));
        let mut search_files = TurnFiles::new(&cli.home).unwrap();
        let search_cmd = exec_command(&cli, &mut search_files, &[], true).unwrap();
        let search_args: Vec<_> = search_cmd.get_args().map(|a| a.to_str().unwrap()).collect();
        assert!(search_args.contains(&"web_search=\"live\""));
        assert!(search_args.contains(&"mcp_servers={}"));
        drop(search_files);
        for feature in DISABLED {
            assert!(args.windows(2).any(|pair| pair == ["--disable", *feature]));
        }
        assert!(args
            .windows(2)
            .any(|pair| pair == ["--sandbox", "read-only"]));
        assert!(args.contains(&"mcp_servers={}"));
        assert!(args.contains(&"forced_login_method=\"chatgpt\""));
        assert!(args.contains(&"cli_auth_credentials_store=\"file\""));
        assert!(args.contains(&"history.persistence=\"none\""));
        let log_dir = format!("log_dir={}", serde_json::to_string(&path).unwrap());
        assert!(args.contains(&log_dir.as_str()));
        assert_eq!(cmd.get_current_dir(), Some(path.as_path()));
        assert!(args.contains(&"--ignore-user-config"));
        assert_eq!(args.last(), Some(&"-"));
        assert_eq!(
            fs::read_to_string(path.join("output.json")).unwrap(),
            SCHEMA
        );
        assert!(path.join("0.png").is_file());
        assert!(cmd
            .get_envs()
            .any(|(k, v)| k == "CODEX_HOME" && v == Some(cli.home.as_os_str())));
        assert!(!cmd
            .get_envs()
            .any(|(k, _)| k == "OPENAI_API_KEY" || k == "CODEX_API_KEY"));
        fs::write(path.join("codex-login.log"), "synthetic diagnostic").unwrap();
        drop(files);
        assert!(!path.exists());
    }

    #[test]
    fn child_is_reaped_on_timeout_and_cannot_restart_after_cancellation() {
        // Only list the local Rust tests. Never invoke the person's CLI or account.
        let command = || {
            let mut cmd = Command::new(env::current_exe().unwrap());
            cmd.args(["--list", "chatgpt::tests"]);
            cmd
        };
        let job = Job::new(Kind::Turn("synthetic".into()));
        let (ok, out, _) = job.run(command(), None, Duration::from_secs(10)).unwrap();
        assert!(ok && out.contains("chatgpt::tests"));
        assert_eq!(job.run(command(), None, Duration::ZERO), Err(TIMEOUT));
        assert!(job.child.lock().unwrap().is_none());
        job.stop();
        assert_eq!(
            job.run(command(), None, Duration::from_secs(10)),
            Err(CANCELLED)
        );
        assert!(job.child.lock().unwrap().is_none());
    }

    #[test]
    fn login_logout_and_turn_are_exclusive_until_reaped() {
        let state = ChatGptState::default();
        let active = state.reserve(Kind::Turn("first".into())).unwrap();
        assert!(state.reserve(Kind::Login).is_err());
        assert!(state.reserve(Kind::Logout).is_err());
        state.cancel_all();
        assert!(active.job.stopped.load(Ordering::Acquire));
        assert!(state.reserve(Kind::Turn("second".into())).is_err());
        drop(active);
        let _login = state.reserve(Kind::Login).unwrap();
        assert_eq!(auth(state.clone(), "status").unwrap().state, "pending");
        assert_eq!(auth(state.clone(), "cancel").unwrap().state, "signedOut");
    }
}
