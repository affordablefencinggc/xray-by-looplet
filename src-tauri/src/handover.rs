//! Saves quote handover files into a folder the user picked (for example a Dropbox, OneDrive or
//! Google Drive folder, which then syncs them). Only plain file names with handover extensions are
//! accepted, existing files are never overwritten and the total size is bounded.
use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde::Deserialize;
use std::io::Write;
use std::path::{Path, PathBuf};

const MAX_TOTAL_BYTES: usize = 25 * 1024 * 1024;
const MAX_FILES: usize = 8;

#[derive(Deserialize)]
pub struct HandoverFileInput {
    name: String,
    #[serde(rename = "base64")]
    data: String,
}

fn valid_name(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    !name.is_empty()
        && name.len() <= 120
        && !name.starts_with('.')
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || "._-".contains(c))
        && [".pdf", ".csv", ".json", ".zip"]
            .iter()
            .any(|ext| lower.ends_with(ext))
}

/// Writes every file or none: names and sizes are validated and existing names are refused before any write.
pub fn save_handover(dir: &Path, files: &[HandoverFileInput]) -> Result<Vec<PathBuf>, String> {
    if !dir.is_absolute() || !dir.is_dir() {
        return Err("Choose an existing folder for the handover files.".into());
    }
    if files.is_empty() || files.len() > MAX_FILES {
        return Err("Nothing to save.".into());
    }
    let mut decoded = Vec::new();
    let mut total = 0;
    for file in files {
        if !valid_name(&file.name) {
            return Err(format!("Refused unsafe file name: {}", file.name));
        }
        let bytes = STANDARD
            .decode(&file.data)
            .map_err(|_| "Handover file data is invalid.")?;
        total += bytes.len();
        if total > MAX_TOTAL_BYTES {
            return Err("Handover files exceed 25 MB.".into());
        }
        let target = dir.join(&file.name);
        if target.exists() {
            return Err(format!("{} already exists in that folder. Change the quote reference or choose another folder; nothing was saved.", file.name));
        }
        decoded.push((target, bytes));
    }
    let mut written = Vec::new();
    for (target, bytes) in decoded {
        let result = std::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&target)
            .and_then(|mut f| {
                f.write_all(&bytes)?;
                f.sync_all()
            });
        if let Err(error) = result {
            for path in &written {
                let _ = std::fs::remove_file(path);
            }
            return Err(format!(
                "Could not save {}: {}. Nothing was kept.",
                target
                    .file_name()
                    .and_then(|n| n.to_str())
                    .unwrap_or("file"),
                error.kind()
            ));
        }
        written.push(target);
    }
    Ok(written)
}

#[tauri::command]
pub fn xray_save_handover(
    dir: String,
    files: Vec<HandoverFileInput>,
) -> Result<Vec<String>, String> {
    save_handover(Path::new(&dir), &files)
        .map(|paths| paths.into_iter().map(|p| p.display().to_string()).collect())
}

/// Opens a prepared email draft: a `mailto:` link in the default mail app, or Gmail's compose page in
/// the default browser. Nothing else can be launched: the prefixes are fixed, the length bounded and
/// control characters, quotes and spaces refused.
pub fn valid_mail_link(url: &str) -> bool {
    (url.starts_with("mailto:") || url.starts_with("https://mail.google.com/mail/?view=cm&fs=1&"))
        && url.len() <= 8000
        && !url
            .chars()
            .any(|c| c.is_control() || c == '"' || c.is_whitespace())
}

#[tauri::command]
pub fn xray_open_mail_draft(url: String) -> Result<(), String> {
    if !valid_mail_link(&url) {
        return Err("Only a prepared email draft link can be opened.".into());
    }
    open_with_default_handler(&url).then_some(()).ok_or_else(|| "Your mail app could not be opened. Check that a default email app is set in Windows, or copy the quote details instead.".into())
}

/// Validates a Looplet CRM or Looplet Video Studio launch URL (production HTTPS hosts or local
/// loopback dev servers). Rejects arbitrary domains, control chars, quotes, and spaces.
pub fn valid_looplet_url(url: &str) -> bool {
    if url.len() > 8000
        || url
            .chars()
            .any(|c| c.is_control() || c == '"' || c.is_whitespace())
    {
        return false;
    }
    if url == "https://app.looplet.com.au"
        || url.starts_with("https://app.looplet.com.au/")
        || url.starts_with("https://app.looplet.com.au?")
        || url == "https://looplet.com.au"
        || url.starts_with("https://looplet.com.au/")
        || url == "https://xray.looplet.com.au"
        || url.starts_with("https://xray.looplet.com.au/")
    {
        return true;
    }
    for prefix in ["http://localhost:", "http://127.0.0.1:"] {
        if let Some(rest) = url.strip_prefix(prefix) {
            let digits = rest.bytes().take_while(|b| b.is_ascii_digit()).count();
            if digits > 0 && digits <= 5 {
                let after = &rest[digits..];
                if after.is_empty() || after.starts_with('/') || after.starts_with('?') {
                    return true;
                }
            }
        }
    }
    false
}

#[tauri::command]
pub fn xray_open_looplet_url(url: String) -> Result<(), String> {
    if !valid_looplet_url(&url) {
        return Err("Only verified Looplet CRM or local Looplet URLs can be launched.".into());
    }
    open_with_default_handler(&url)
        .then_some(())
        .ok_or_else(|| "Could not open your default web browser for Looplet.".into())
}

/// Hands the link to the registered protocol handler (the default mail app) the same way a click on
/// a mailto link in Windows does. explorer.exe is not used: it treats long links as paths.
#[cfg(target_os = "windows")]
fn open_with_default_handler(url: &str) -> bool {
    use std::ffi::c_void;
    #[link(name = "shell32")]
    extern "system" {
        fn ShellExecuteW(
            hwnd: *mut c_void,
            operation: *const u16,
            file: *const u16,
            parameters: *const u16,
            directory: *const u16,
            show: i32,
        ) -> isize;
    }
    let wide = |text: &str| {
        text.encode_utf16()
            .chain(std::iter::once(0))
            .collect::<Vec<u16>>()
    };
    let (operation, file) = (wide("open"), wide(url));
    // SAFETY: both strings are NUL-terminated UTF-16 buffers that outlive the synchronous call;
    // null window, parameters and directory are permitted. Values above 32 mean success.
    unsafe {
        ShellExecuteW(
            std::ptr::null_mut(),
            operation.as_ptr(),
            file.as_ptr(),
            std::ptr::null(),
            std::ptr::null(),
            1,
        ) > 32
    }
}

#[cfg(not(target_os = "windows"))]
fn open_with_default_handler(url: &str) -> bool {
    std::process::Command::new(if cfg!(target_os = "macos") {
        "open"
    } else {
        "xdg-open"
    })
    .arg(url)
    .spawn()
    .is_ok()
}

#[cfg(test)]
mod tests {
    use super::*;
    fn file(name: &str, text: &str) -> HandoverFileInput {
        HandoverFileInput {
            name: name.into(),
            data: STANDARD.encode(text),
        }
    }
    fn temp(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("xray-handover-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn writes_all_files_and_refuses_overwrite_without_partial_writes() {
        let dir = temp("write");
        let paths = save_handover(
            &dir,
            &[
                file("Q-1-draft-quote.pdf", "%PDF"),
                file("Q-1-draft-quote.json", "{}"),
            ],
        )
        .unwrap();
        assert_eq!(paths.len(), 2);
        assert_eq!(
            std::fs::read_to_string(dir.join("Q-1-draft-quote.json")).unwrap(),
            "{}"
        );
        let again = save_handover(
            &dir,
            &[file("Q-1-new.csv", "a"), file("Q-1-draft-quote.pdf", "x")],
        );
        assert!(again.unwrap_err().contains("already exists"));
        assert!(
            !dir.join("Q-1-new.csv").exists(),
            "no partial write when any name collides"
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn only_prepared_mail_links_can_be_opened() {
        assert!(valid_mail_link("mailto:?subject=Quote%20Q-1&body=Hi"));
        assert!(valid_mail_link(
            "https://mail.google.com/mail/?view=cm&fs=1&su=Quote%20Q-1&body=Hi"
        ));
        assert!(!valid_mail_link(
            "https://mail.google.com.evil.example/mail/?view=cm&fs=1&su=x"
        ));
        assert!(!valid_mail_link("https://example.com/?view=cm&fs=1&"));
        for url in [
            "https://example.com",
            "file:///C:/x.exe",
            "mailto:?subject=a b",
            "mailto:\"&calc",
            "mailto:?x=\u{0}",
        ] {
            assert!(!valid_mail_link(url), "{url}");
        }
        assert!(!valid_mail_link(&format!(
            "mailto:?body={}",
            "a".repeat(8000)
        )));
    }

    #[test]
    fn only_verified_looplet_urls_can_be_launched() {
        assert!(valid_looplet_url(
            "https://app.looplet.com.au/?tool=billable-hours&source=xray&batchId=xbh-1"
        ));
        assert!(valid_looplet_url(
            "https://app.looplet.com.au/video?source=xray&packId=xmp-1234"
        ));
        assert!(valid_looplet_url("http://localhost:5173/?tool=billable-hours"));
        assert!(valid_looplet_url("http://127.0.0.1:17834/video?source=xray"));
        for bad in [
            "https://app.looplet.com.au.evil.com/?tool=billable-hours",
            "https://evil.example.com/",
            "http://app.looplet.com.au/",
            "http://localhost:evil/video",
            "http://localhost:5173@evil.com/",
            "javascript:alert(1)",
            "file:///C:/Windows/win.ini",
            "https://app.looplet.com.au/?a=b c",
            "https://app.looplet.com.au/?a=\"x\"",
        ] {
            assert!(!valid_looplet_url(bad), "{bad}");
        }
    }

    #[test]
    fn refuses_unsafe_names_extensions_and_missing_folders() {
        let dir = temp("names");
        for name in [
            "../escape.pdf",
            "a/b.pdf",
            "run.exe",
            ".hidden.pdf",
            "C:evil.csv",
            "",
        ] {
            assert!(save_handover(&dir, &[file(name, "x")]).is_err(), "{name}");
        }
        assert!(save_handover(&dir.join("missing"), &[file("q.pdf", "x")]).is_err());
        assert!(save_handover(Path::new("relative"), &[file("q.pdf", "x")]).is_err());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
