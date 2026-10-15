//! Spawn the X-Ray engine and return parsed takeoff JSON.
//! Same contract as `xray-by-looplet/host/xray-host.js` and the Looplet
//! Tauri sidecar snippet in `desktop/README.md`.
//!
//! Resolution order:
//!   1. `XRAY_ENGINE_PATH` (frozen PyInstaller binary)
//!   2. `engine/bin/xray-engine[.exe]` next to this crate
//!   3. `python3 -m xray run` with `PYTHONPATH=engine/python`

use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

const DEFAULT_TIMEOUT: Duration = Duration::from_secs(120);

#[derive(Debug)]
pub struct EngineError(pub String);

impl std::fmt::Display for EngineError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.0)
    }
}
impl std::error::Error for EngineError {}

pub fn engine_exe_name() -> &'static str {
    if cfg!(windows) {
        "xray-engine.exe"
    } else {
        "xray-engine"
    }
}

pub fn python_src_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../python")
}

pub fn resolve_engine_path() -> Option<PathBuf> {
    if let Ok(p) = std::env::var("XRAY_ENGINE_PATH") {
        let pb = PathBuf::from(p);
        if pb.is_file() {
            return Some(pb);
        }
    }
    let exe = engine_exe_name();
    let root = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    [root.join("../bin").join(exe), root.join("../../engine/bin").join(exe)]
        .into_iter()
        .find(|p| p.is_file())
}

pub fn engine_status() -> serde_json::Value {
    let src = python_src_dir();
    let sidecar = resolve_engine_path();
    serde_json::json!({
        "engine": "xray-by-looplet",
        "host": "tauri",
        "pythonSrc": src.display().to_string(),
        "pythonPresent": src.join("xray/__init__.py").is_file(),
        "sidecar": sidecar.as_ref().map(|p| p.display().to_string()),
        "available": sidecar.is_some() || src.join("xray/__init__.py").is_file(),
    })
}

fn scratch_dir() -> Result<PathBuf, EngineError> {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let out = std::env::temp_dir().join(format!("xray-{}-{}", std::process::id(), nanos));
    std::fs::create_dir_all(&out).map_err(|e| EngineError(e.to_string()))?;
    Ok(out)
}

fn command_for(pdf_path: &str, out: &Path, include_model: bool) -> Command {
    if let Some(bin) = resolve_engine_path() {
        let mut c = Command::new(bin);
        c.args(["run", pdf_path, "--out", &out.to_string_lossy()]);
        if include_model {
            // --view adds a PDF view of a CAD sheet; ignored for other sources.
            c.args(["--model", "--view"]);
        }
        return c;
    }
    let python = if cfg!(windows) { "python" } else { "python3" };
    let mut c = Command::new(python);
    c.args(["-m", "xray", "run", pdf_path, "--out", &out.to_string_lossy()])
        .env("PYTHONPATH", python_src_dir());
    if include_model {
        c.args(["--model", "--view"]);
    }
    c
}

fn wait_with_timeout(mut child: std::process::Child) -> Result<std::process::Output, EngineError> {
    let mut stdout_pipe = child.stdout.take();
    let mut stderr_pipe = child.stderr.take();
    let stdout_h = thread::spawn(move || {
        let mut buf = Vec::new();
        if let Some(ref mut s) = stdout_pipe {
            let _ = s.read_to_end(&mut buf);
        }
        buf
    });
    let stderr_h = thread::spawn(move || {
        let mut buf = Vec::new();
        if let Some(ref mut s) = stderr_pipe {
            let _ = s.read_to_end(&mut buf);
        }
        buf
    });
    let start = Instant::now();
    let status = loop {
        match child.try_wait() {
            Ok(Some(st)) => break st,
            Ok(None) if start.elapsed() > DEFAULT_TIMEOUT => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(EngineError("engine timed out after 120s".into()));
            }
            Ok(None) => thread::sleep(Duration::from_millis(40)),
            Err(e) => return Err(EngineError(e.to_string())),
        }
    };
    Ok(std::process::Output {
        status,
        stdout: stdout_h.join().unwrap_or_default(),
        stderr: stderr_h.join().unwrap_or_default(),
    })
}

fn run_engine(pdf_path: &str, include_model: bool) -> Result<serde_json::Value, EngineError> {
    let pdf = Path::new(pdf_path);
    if !pdf.is_file() {
        return Err(EngineError(format!("no such file: {pdf_path}")));
    }
    let out = scratch_dir()?;
    let result = (|| {
        let mut cmd = command_for(pdf_path, &out, include_model);
        cmd.stdout(Stdio::piped()).stderr(Stdio::piped());
        let child = cmd
            .spawn()
            .map_err(|e| EngineError(format!("failed to spawn engine: {e}")))?;
        let output = wait_with_timeout(child)?;
        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr);
            let stdout = String::from_utf8_lossy(&output.stdout);
            return Err(EngineError(format!(
                "engine exit {}: {stderr}{stdout}",
                output.status
            )));
        }

        let entries = std::fs::read_dir(&out)
            .map_err(|e| EngineError(e.to_string()))?
            .filter_map(|e| e.ok().map(|entry| entry.path()))
            .collect::<Vec<_>>();
        let takeoff_path = entries
            .iter()
            .find(|p| p.file_name().is_some_and(|name| name.to_string_lossy().ends_with(".xray.json")))
            .ok_or_else(|| EngineError("engine produced no takeoff JSON".into()))?;
        let raw = std::fs::read_to_string(takeoff_path)
            .map_err(|e| EngineError(e.to_string()))?;
        let takeoff: serde_json::Value = serde_json::from_str(&raw)
            .map_err(|e| EngineError(e.to_string()))?;

        if !include_model {
            return Ok(takeoff);
        }
        let model_path = entries
            .iter()
            .find(|p| p.file_name().is_some_and(|name| name.to_string_lossy().ends_with(".model.json")))
            .ok_or_else(|| EngineError("engine produced no presentation model".into()))?;
        let model_raw = std::fs::read_to_string(model_path)
            .map_err(|e| EngineError(e.to_string()))?;
        let model: serde_json::Value = serde_json::from_str(&model_raw)
            .map_err(|e| EngineError(e.to_string()))?;
        Ok(serde_json::json!({
            "schema": "xray.model-result/v1",
            "takeoff": takeoff,
            "model": model,
            "view": read_view(&entries),
        }))
    })();
    let _ = std::fs::remove_dir_all(&out);
    result
}

/// Largest PDF view returned inline; a bigger one is dropped, never truncated.
const MAX_VIEW_PDF_BYTES: u64 = 24 * 1024 * 1024;

/// The PDF view of a CAD sheet (`<name>.view.pdf` + `<name>.view.json`), if the
/// engine wrote one. It is optional, so any problem simply means no view.
fn read_view(entries: &[PathBuf]) -> serde_json::Value {
    let find = |suffix: &str| {
        entries.iter().find(|p| {
            p.file_name()
                .is_some_and(|name| name.to_string_lossy().ends_with(suffix))
        })
    };
    let (Some(map_path), Some(pdf_path)) = (find(".view.json"), find(".view.pdf")) else {
        return serde_json::Value::Null;
    };
    let Ok(meta) = std::fs::metadata(pdf_path) else {
        return serde_json::Value::Null;
    };
    if meta.len() == 0 || meta.len() > MAX_VIEW_PDF_BYTES {
        return serde_json::Value::Null;
    }
    let (Ok(map_raw), Ok(pdf_bytes)) = (std::fs::read_to_string(map_path), std::fs::read(pdf_path))
    else {
        return serde_json::Value::Null;
    };
    let Ok(map) = serde_json::from_str::<serde_json::Value>(&map_raw) else {
        return serde_json::Value::Null;
    };
    serde_json::json!({ "map": map, "pdf": base64_encode(&pdf_bytes) })
}

/// RFC 4648 standard base64 (padded). Local so the host needs no extra crate.
fn base64_encode(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let b = [chunk[0], *chunk.get(1).unwrap_or(&0), *chunk.get(2).unwrap_or(&0)];
        let n = (u32::from(b[0]) << 16) | (u32::from(b[1]) << 8) | u32::from(b[2]);
        out.push(TABLE[(n >> 18) as usize & 63] as char);
        out.push(TABLE[(n >> 12) as usize & 63] as char);
        out.push(if chunk.len() > 1 { TABLE[(n >> 6) as usize & 63] as char } else { '=' });
        out.push(if chunk.len() > 2 { TABLE[n as usize & 63] as char } else { '=' });
    }
    out
}

pub fn run_takeoff(pdf_path: &str) -> Result<serde_json::Value, EngineError> {
    run_engine(pdf_path, false)
}

pub fn run_model(pdf_path: &str) -> Result<serde_json::Value, EngineError> {
    run_engine(pdf_path, true)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn base64_matches_the_rfc_4648_vectors() {
        assert_eq!(base64_encode(b""), "");
        assert_eq!(base64_encode(b"f"), "Zg==");
        assert_eq!(base64_encode(b"fo"), "Zm8=");
        assert_eq!(base64_encode(b"foo"), "Zm9v");
        assert_eq!(base64_encode(b"foob"), "Zm9vYg==");
        assert_eq!(base64_encode(b"fooba"), "Zm9vYmE=");
        assert_eq!(base64_encode(b"foobar"), "Zm9vYmFy");
        assert_eq!(base64_encode(&[0xFF, 0xFE, 0xFD]), "//79");
    }

    #[test]
    fn read_view_needs_both_files_and_drops_a_bad_map() {
        let dir = std::env::temp_dir().join(format!("xray-view-test-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let map = dir.join("plan.view.json");
        let pdf = dir.join("plan.view.pdf");
        std::fs::write(&map, r#"{"schema":"xray.view-map/v1"}"#).unwrap();

        // the PDF is missing -> no view
        assert!(read_view(&[map.clone()]).is_null());

        std::fs::write(&pdf, b"%PDF-1.7").unwrap();
        let view = read_view(&[map.clone(), pdf.clone()]);
        assert_eq!(view["map"]["schema"], "xray.view-map/v1");
        assert_eq!(view["pdf"], base64_encode(b"%PDF-1.7"));

        // a map that is not JSON -> no view, never a half-built one
        std::fs::write(&map, "not json").unwrap();
        assert!(read_view(&[map, pdf]).is_null());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn python_package_is_on_disk() {
        let init = python_src_dir().join("xray/__init__.py");
        assert!(init.is_file(), "missing {}", init.display());
    }

    #[test]
    fn missing_pdf_is_an_error() {
        let err = run_takeoff("/no/such/plan.pdf").unwrap_err();
        assert!(err.0.contains("no such file"));
    }

    #[test]
    fn status_reports_python_present() {
        let s = engine_status();
        assert_eq!(s["engine"], "xray-by-looplet");
        assert_eq!(s["pythonPresent"], true);
        assert_eq!(s["available"], true);
    }

    #[test]
    fn exe_name_is_platform_correct() {
        if cfg!(windows) {
            assert_eq!(engine_exe_name(), "xray-engine.exe");
        } else {
            assert_eq!(engine_exe_name(), "xray-engine");
        }
    }
}
