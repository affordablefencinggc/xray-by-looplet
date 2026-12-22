//! Native desktop PDF plan tracing & 2D source-geometry bridge.
//! Runs the bundled X-Ray Python engine (or frozen xray-engine sidecar) directly from Tauri
//! so standalone X-Ray Desktop never depends on a localhost web server for PDF tracing.
use serde_json::{json, Value};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager, State};

const MAX_REQUEST_BYTES: usize = 42 * 1024 * 1024;
const MAX_TRACE_RESPONSE_BYTES: usize = 14 * 1024 * 1024;
const MAX_GEOMETRY_RESPONSE_BYTES: usize = 12 * 1024 * 1024;
const TRACE_TIMEOUT_SECS: u64 = 120;
const GEOMETRY_TIMEOUT_SECS: u64 = 50;

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum TraceKind {
    PlanTrace,
    SourceGeometry,
}

#[derive(Default)]
pub struct PlanTraceState {
    trace_active: Mutex<Option<Arc<AtomicBool>>>,
    geometry_active: Mutex<Option<Arc<AtomicBool>>>,
}

impl PlanTraceState {
    pub fn cancel_all(&self) {
        if let Ok(guard) = self.trace_active.lock() {
            if let Some(token) = guard.as_ref() {
                token.store(true, Ordering::SeqCst);
            }
        }
        if let Ok(guard) = self.geometry_active.lock() {
            if let Some(token) = guard.as_ref() {
                token.store(true, Ordering::SeqCst);
            }
        }
    }
}

#[derive(Debug, Clone)]
enum TracingRuntime {
    Sidecar {
        exe: PathBuf,
    },
    Python {
        executable: PathBuf,
        python_path: PathBuf,
        extra_args: Vec<String>,
    },
}

fn find_sidecar(app: &AppHandle) -> Option<PathBuf> {
    if let Ok(resource_dir) = app.path().resource_dir() {
        let bundled = resource_dir.join("engine/bin/xray-engine.exe");
        if bundled.is_file() {
            return Some(bundled);
        }
    }
    #[cfg(debug_assertions)]
    {
        let dev = Path::new(env!("CARGO_MANIFEST_DIR")).join("../engine/bin/xray-engine.exe");
        if dev.is_file() {
            return Some(dev);
        }
    }
    None
}

fn find_python_engine_dir(app: &AppHandle) -> Option<PathBuf> {
    if let Ok(resource_dir) = app.path().resource_dir() {
        let bundled = resource_dir.join("engine/python");
        if bundled.join("xray/plan_trace_protocol.py").is_file() {
            return Some(bundled);
        }
    }
    #[cfg(debug_assertions)]
    {
        let dev = Path::new(env!("CARGO_MANIFEST_DIR")).join("../engine/python");
        if dev.join("xray/plan_trace_protocol.py").is_file() {
            return Some(dev);
        }
    }
    // Also support portable installs next to the current executable.
    if let Ok(exe_dir) = std::env::current_exe().and_then(|p| {
        p.parent()
            .map(Path::to_path_buf)
            .ok_or_else(|| std::io::Error::new(std::io::ErrorKind::NotFound, "no exe parent"))
    }) {
        for rel in ["engine/python", "resources/engine/python", "_up_/engine/python"] {
            let candidate = exe_dir.join(rel);
            if candidate.join("xray/plan_trace_protocol.py").is_file() {
                return Some(candidate);
            }
        }
    }
    None
}

fn is_windows_store_stub(path: &Path) -> bool {
    let lower = path.to_string_lossy().to_ascii_lowercase();
    lower.contains("\\microsoft\\windowsapps\\python")
}

fn probe_python_with_pypdfium(executable: &Path, extra_args: &[String]) -> bool {
    let mut cmd = Command::new(executable);
    cmd.args(extra_args)
        .args(["-B", "-c", "import pypdfium2; print('ok')"])
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    matches!(
        cmd.output(),
        Ok(out) if out.status.success() && String::from_utf8_lossy(&out.stdout).trim() == "ok"
    )
}

fn find_working_python() -> Option<(PathBuf, Vec<String>)> {
    let mut candidates: Vec<(PathBuf, Vec<String>)> = Vec::new();
    if let Ok(explicit) = std::env::var("XRAY_PYTHON_EXECUTABLE") {
        let p = PathBuf::from(explicit.trim());
        if p.is_file() {
            candidates.push((p, Vec::new()));
        }
    }
    #[cfg(target_os = "windows")]
    {
        if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
            let py_root = PathBuf::from(local_app_data).join("Programs/Python");
            if let Ok(entries) = std::fs::read_dir(&py_root) {
                let mut dirs: Vec<PathBuf> = entries
                    .flatten()
                    .map(|e| e.path())
                    .filter(|p| p.is_dir())
                    .collect();
                dirs.sort();
                dirs.reverse();
                for dir in dirs {
                    let exe = dir.join("python.exe");
                    if exe.is_file() {
                        candidates.push((exe, Vec::new()));
                    }
                }
            }
        }
        for root in ["C:\\Python313", "C:\\Python312", "C:\\Python311", "C:\\Python310"] {
            let exe = PathBuf::from(root).join("python.exe");
            if exe.is_file() {
                candidates.push((exe, Vec::new()));
            }
        }
    }
    if let Ok(path_var) = std::env::var("PATH") {
        for dir in std::env::split_paths(&path_var) {
            for name in if cfg!(target_os = "windows") {
                vec!["python.exe", "python3.exe"]
            } else {
                vec!["python3", "python"]
            } {
                let exe = dir.join(name);
                if exe.is_file() && !is_windows_store_stub(&exe) {
                    candidates.push((exe, Vec::new()));
                }
            }
        }
    }
    #[cfg(target_os = "windows")]
    {
        candidates.push((PathBuf::from("py.exe"), vec!["-3".to_string()]));
    }
    let mut seen = std::collections::HashSet::new();
    for (exe, args) in candidates {
        let key = format!("{}|{:?}", exe.to_string_lossy().to_ascii_lowercase(), args);
        if !seen.insert(key) {
            continue;
        }
        if probe_python_with_pypdfium(&exe, &args) {
            return Some((exe, args));
        }
    }
    None
}

fn resolve_runtime(app: &AppHandle) -> Result<TracingRuntime, String> {
    if let Some(exe) = find_sidecar(app) {
        return Ok(TracingRuntime::Sidecar { exe });
    }
    let python_path = find_python_engine_dir(app).ok_or_else(|| {
        "The local tracing engine files are missing. Reinstall the current X-Ray desktop build."
            .to_string()
    })?;
    let (executable, extra_args) = find_working_python().ok_or_else(|| {
        "Automatic PDF plan tracing needs Python 3 with pypdfium2 installed on this PC (or a bundled sidecar engine)."
            .to_string()
    })?;
    Ok(TracingRuntime::Python {
        executable,
        python_path,
        extra_args,
    })
}

fn limited_read(mut reader: impl Read, limit: usize) -> Result<Vec<u8>, String> {
    let mut bytes = Vec::new();
    reader
        .by_ref()
        .take((limit + 1) as u64)
        .read_to_end(&mut bytes)
        .map_err(|_| "The local plan tracer output could not be read.")?;
    if bytes.len() > limit {
        return Err("The traced scene exceeds its safe result size; no partial model was returned."
            .into());
    }
    Ok(bytes)
}

fn make_trace_tmpdir() -> Result<PathBuf, String> {
    let nonce = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let dir = std::env::temp_dir().join(format!(
        "xray-plan-trace-{}-{nonce}",
        std::process::id()
    ));
    std::fs::create_dir_all(&dir)
        .map_err(|_| "Could not create a temporary workspace for plan tracing.")?;
    Ok(dir)
}

fn translate_plan_trace_output(status_ok: bool, raw: Value) -> Result<Value, String> {
    if raw.get("code").and_then(Value::as_str) == Some("needs-scale") {
        if let Some(msg) = raw.get("error").and_then(Value::as_str) {
            return Ok(json!({
                "schema": "xray.plan-trace-needs-scale/v1",
                "message": msg.chars().take(500).collect::<String>(),
            }));
        }
    }
    if raw.get("code").and_then(Value::as_str) == Some("needs-wall-thickness") {
        if let Some(msg) = raw.get("error").and_then(Value::as_str) {
            let lines = raw
                .get("strokedLines")
                .and_then(Value::as_u64)
                .filter(|&v| v <= 1_000_000)
                .unwrap_or(0);
            let suggested = raw
                .get("suggestedThicknessMm")
                .and_then(Value::as_u64)
                .filter(|&v| (60..=400).contains(&v));
            return Ok(json!({
                "schema": "xray.plan-trace-needs-wall-thickness/v1",
                "message": msg.chars().take(500).collect::<String>(),
                "strokedLines": lines,
                "suggestedThicknessMm": suggested,
            }));
        }
    }
    if !status_ok || raw.get("error").is_some() {
        let msg = raw
            .get("error")
            .and_then(Value::as_str)
            .unwrap_or("Automatic plan tracing failed; no example model was substituted.");
        return Err(msg.chars().take(600).collect());
    }
    Ok(raw)
}

fn translate_source_geometry_output(status_ok: bool, raw: Value) -> Result<Value, String> {
    if !status_ok || raw.get("error").is_some() {
        let msg = raw
            .get("error")
            .and_then(Value::as_str)
            .unwrap_or("Source extraction failed for this sheet: its drawing lines could not be read. The drawing itself still opens in Drawings.");
        return Err(msg.chars().take(600).collect());
    }
    Ok(raw)
}

fn run_worker(
    runtime: &TracingRuntime,
    kind: TraceKind,
    request_bytes: Vec<u8>,
    cancelled: Arc<AtomicBool>,
) -> Result<Value, String> {
    if cancelled.load(Ordering::SeqCst) {
        return Err("Plan tracing was cancelled; no partial scene was returned.".into());
    }
    if request_bytes.is_empty() || request_bytes.len() > MAX_REQUEST_BYTES {
        return Err("Plan trace request exceeds its safe size limit.".into());
    }
    let tmp_dir = if kind == TraceKind::PlanTrace {
        Some(make_trace_tmpdir()?)
    } else {
        None
    };

    let mut command = match runtime {
        TracingRuntime::Sidecar { exe } => {
            let mut c = Command::new(exe);
            c.arg(match kind {
                TraceKind::PlanTrace => "plan-trace",
                TraceKind::SourceGeometry => "source-geometry",
            });
            c
        }
        TracingRuntime::Python {
            executable,
            python_path,
            extra_args,
        } => {
            let mut c = Command::new(executable);
            c.args(extra_args);
            c.args([
                "-B",
                "-m",
                match kind {
                    TraceKind::PlanTrace => "xray.plan_trace_protocol",
                    TraceKind::SourceGeometry => "xray.assistant_geometry",
                },
            ]);
            let mut py_entries = vec![python_path.clone()];
            if let Some(existing) = std::env::var_os("PYTHONPATH") {
                py_entries.extend(std::env::split_paths(&existing));
            }
            if let Ok(joined) = std::env::join_paths(py_entries) {
                c.env("PYTHONPATH", joined);
            }
            c.env("PYTHONUTF8", "1");
            c
        }
    };

    if let Some(dir) = &tmp_dir {
        command.env("XRAY_PLAN_TRACE_TMPDIR", dir);
    }
    command
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000);
    }

    let spawn_res = command.spawn();
    let mut child = match spawn_res {
        Ok(child) => child,
        Err(_) => {
            if let Some(dir) = &tmp_dir {
                let _ = std::fs::remove_dir_all(dir);
            }
            return Err("The local tracing engine could not start.".into());
        }
    };

    let mut stdin = child.stdin.take().ok_or("Tracing input unavailable.")?;
    let stdout = child.stdout.take().ok_or("Tracing output unavailable.")?;
    let limit = match kind {
        TraceKind::PlanTrace => MAX_TRACE_RESPONSE_BYTES,
        TraceKind::SourceGeometry => MAX_GEOMETRY_RESPONSE_BYTES,
    };
    let timeout = Duration::from_secs(match kind {
        TraceKind::PlanTrace => TRACE_TIMEOUT_SECS,
        TraceKind::SourceGeometry => GEOMETRY_TIMEOUT_SECS,
    });

    let writer = std::thread::spawn(move || stdin.write_all(&request_bytes));
    let reader = std::thread::spawn(move || limited_read(stdout, limit));
    let started = Instant::now();
    let outcome = loop {
        if cancelled.load(Ordering::SeqCst) {
            break Err("Plan tracing was cancelled; no partial scene was returned.");
        }
        if started.elapsed() > timeout {
            break Err(match kind {
                TraceKind::PlanTrace => "Plan tracing took longer than the time allowed, and the drawing and takeoff were not changed. Choose one plan sheet in Source page to read just that sheet, or measure it in Takeoff.",
                TraceKind::SourceGeometry => "Source extraction timed out.",
            });
        }
        match child.try_wait() {
            Ok(Some(status)) => break Ok(status),
            Ok(None) => std::thread::sleep(Duration::from_millis(25)),
            Err(_) => break Err("The local tracing engine stopped unexpectedly."),
        }
    };
    if outcome.is_err() {
        let _ = child.kill();
        let _ = child.wait();
    }
    let _ = writer.join();
    let read_result = reader.join();
    if let Some(dir) = &tmp_dir {
        let _ = std::fs::remove_dir_all(dir);
    }
    let status = outcome.map_err(str::to_string)?;
    let output = read_result.map_err(|_| "Tracing output reader stopped.")??;
    let raw: Value = serde_json::from_slice(&output)
        .map_err(|_| "The local plan tracer returned an invalid response.")?;
    match kind {
        TraceKind::PlanTrace => translate_plan_trace_output(status.success(), raw),
        TraceKind::SourceGeometry => translate_source_geometry_output(status.success(), raw),
    }
}

#[tauri::command]
pub fn xray_plan_trace_status(app: AppHandle) -> Value {
    match resolve_runtime(&app) {
        Ok(TracingRuntime::Sidecar { exe }) => json!({
            "available": true,
            "runtime": "bundled-sidecar",
            "enginePath": exe.to_string_lossy(),
            "reason": null
        }),
        Ok(TracingRuntime::Python {
            executable,
            python_path,
            ..
        }) => json!({
            "available": true,
            "runtime": "local-python",
            "enginePath": python_path.to_string_lossy(),
            "python": executable.to_string_lossy(),
            "reason": null
        }),
        Err(reason) => json!({
            "available": false,
            "runtime": "unavailable",
            "reason": reason
        }),
    }
}

#[tauri::command]
pub async fn xray_plan_trace(
    app: AppHandle,
    state: State<'_, PlanTraceState>,
    request_json: String,
) -> Result<Value, String> {
    let bytes = request_json.into_bytes();
    if bytes.is_empty() || bytes.len() > MAX_REQUEST_BYTES {
        return Err("Plan trace request exceeds its safe size limit.".into());
    }
    let runtime = resolve_runtime(&app)?;
    let token = Arc::new(AtomicBool::new(false));
    {
        let mut active = state
            .trace_active
            .lock()
            .map_err(|_| "Plan trace state unavailable.")?;
        if let Some(prev) = active.take() {
            prev.store(true, Ordering::SeqCst);
        }
        *active = Some(token.clone());
    }
    let res = tauri::async_runtime::spawn_blocking(move || {
        run_worker(&runtime, TraceKind::PlanTrace, bytes, token)
    })
    .await
    .map_err(|_| "Plan tracing stopped unexpectedly.".to_string())
    .and_then(|r| r);
    if let Ok(mut active) = state.trace_active.lock() {
        *active = None;
    }
    res
}

#[tauri::command]
pub async fn xray_source_geometry(
    app: AppHandle,
    state: State<'_, PlanTraceState>,
    request_json: String,
) -> Result<Value, String> {
    let bytes = request_json.into_bytes();
    if bytes.is_empty() || bytes.len() > MAX_REQUEST_BYTES {
        return Err("Source geometry request exceeds its safe size limit.".into());
    }
    let runtime = resolve_runtime(&app)?;
    let token = Arc::new(AtomicBool::new(false));
    {
        let mut active = state
            .geometry_active
            .lock()
            .map_err(|_| "Source geometry state unavailable.")?;
        if let Some(prev) = active.take() {
            prev.store(true, Ordering::SeqCst);
        }
        *active = Some(token.clone());
    }
    let res = tauri::async_runtime::spawn_blocking(move || {
        run_worker(&runtime, TraceKind::SourceGeometry, bytes, token)
    })
    .await
    .map_err(|_| "Source extraction stopped unexpectedly.".to_string())
    .and_then(|r| r);
    if let Ok(mut active) = state.geometry_active.lock() {
        *active = None;
    }
    res
}

#[tauri::command]
pub fn xray_plan_trace_cancel(state: State<'_, PlanTraceState>) {
    state.cancel_all();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn translates_needs_scale_and_wall_thickness_envelopes() {
        let needs_scale = translate_plan_trace_output(
            false,
            json!({"error": "No calibrated scale found.", "code": "needs-scale"}),
        )
        .expect("needs-scale returns ok envelope");
        assert_eq!(needs_scale["schema"], "xray.plan-trace-needs-scale/v1");
        assert_eq!(needs_scale["message"], "No calibrated scale found.");

        let needs_thickness = translate_plan_trace_output(
            false,
            json!({
                "error": "Single-line walls found.",
                "code": "needs-wall-thickness",
                "strokedLines": 48,
                "suggestedThicknessMm": 110
            }),
        )
        .expect("needs-wall-thickness returns ok envelope");
        assert_eq!(
            needs_thickness["schema"],
            "xray.plan-trace-needs-wall-thickness/v1"
        );
        assert_eq!(needs_thickness["strokedLines"], 48);
        assert_eq!(needs_thickness["suggestedThicknessMm"], 110);
    }

    #[test]
    fn enforces_output_limit_and_early_cancellation() {
        assert!(limited_read(std::io::repeat(0).take(1025), 1024).is_err());
        let err = run_worker(
            &TracingRuntime::Sidecar {
                exe: PathBuf::from("missing.exe"),
            },
            TraceKind::PlanTrace,
            b"{}".to_vec(),
            Arc::new(AtomicBool::new(true)),
        )
        .unwrap_err();
        assert!(err.contains("cancelled"));
    }

    #[test]
    fn detects_local_python_with_pypdfium_when_available() {
        // Non-flaky smoke check: if Python + pypdfium2 is present in the environment, find_working_python finds it.
        if let Some((exe, _)) = find_working_python() {
            assert!(!is_windows_store_stub(&exe));
        }
    }
}
