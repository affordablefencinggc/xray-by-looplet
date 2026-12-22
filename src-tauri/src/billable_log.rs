//! Local backend persistence for X-Ray Billable Hours session logs & embedded 20-minute proof shots.
//! Writes per-project JSON ledgers under `<app_local_data_dir>/billable-logs/<safe-project-id>.json`.
use serde_json::{json, Value};
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

const MAX_ENTRY_BYTES: usize = 6 * 1024 * 1024;
const MAX_SESSIONS_PER_PROJECT: usize = 300;

fn sanitize_project_id(id: &str) -> Result<String, String> {
    let cleaned: String = id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .take(80)
        .collect();
    if cleaned.is_empty() {
        return Err("Invalid project identity for billable log.".into());
    }
    Ok(cleaned)
}

fn logs_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_local_data_dir()
        .map_err(|_| "Local app data directory unavailable.")?;
    let dir = base.join("billable-logs");
    fs::create_dir_all(&dir).map_err(|_| "Could not create billable logs folder.")?;
    Ok(dir)
}

fn append_entry_to_dir(dir: &PathBuf, entry: Value) -> Result<Value, String> {
    let project_id = entry
        .get("projectId")
        .and_then(Value::as_str)
        .ok_or("Billable log entry is missing projectId.")?;
    let safe_id = sanitize_project_id(project_id)?;
    let path = dir.join(format!("{safe_id}.json"));

    let mut entries: Vec<Value> = if path.is_file() {
        fs::read_to_string(&path)
            .ok()
            .and_then(|raw| serde_json::from_str::<Vec<Value>>(&raw).ok())
            .unwrap_or_default()
    } else {
        Vec::new()
    };

    entries.insert(0, entry);
    entries.truncate(MAX_SESSIONS_PER_PROJECT);

    let tmp_path = dir.join(format!("{safe_id}.json.tmp"));
    let serialized = serde_json::to_string_pretty(&entries)
        .map_err(|_| "Could not serialize billable log.")?;
    fs::write(&tmp_path, serialized).map_err(|_| "Could not write billable log.")?;
    fs::rename(&tmp_path, &path).map_err(|_| "Could not finalize billable log.")?;

    Ok(json!({
        "saved": true,
        "projectId": safe_id,
        "count": entries.len(),
        "path": path.to_string_lossy(),
    }))
}

#[tauri::command]
pub fn xray_billable_log_save(app: AppHandle, entry_json: String) -> Result<Value, String> {
    if entry_json.is_empty() || entry_json.len() > MAX_ENTRY_BYTES {
        return Err("Billable log entry exceeds its size limit.".into());
    }
    let entry: Value =
        serde_json::from_str(&entry_json).map_err(|_| "Invalid billable log JSON.")?;
    let dir = logs_dir(&app)?;
    append_entry_to_dir(&dir, entry)
}

#[tauri::command]
pub fn xray_billable_log_list(app: AppHandle, project_id: Option<String>) -> Result<Value, String> {
    let dir = logs_dir(&app)?;
    if let Some(pid) = project_id {
        let safe_id = sanitize_project_id(&pid)?;
        let path = dir.join(format!("{safe_id}.json"));
        let entries: Vec<Value> = if path.is_file() {
            fs::read_to_string(&path)
                .ok()
                .and_then(|raw| serde_json::from_str::<Vec<Value>>(&raw).ok())
                .unwrap_or_default()
        } else {
            Vec::new()
        };
        return Ok(json!({ "projectId": safe_id, "entries": entries }));
    }
    let mut all: Vec<Value> = Vec::new();
    if let Ok(read_dir) = fs::read_dir(&dir) {
        for item in read_dir.flatten() {
            let p = item.path();
            if p.extension().and_then(|e| e.to_str()) == Some("json") {
                if let Ok(raw) = fs::read_to_string(&p) {
                    if let Ok(mut list) = serde_json::from_str::<Vec<Value>>(&raw) {
                        all.append(&mut list);
                    }
                }
            }
        }
    }
    Ok(json!({ "entries": all }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn saves_and_separates_per_project_billable_logs() {
        let dir = std::env::temp_dir().join(format!(
            "xray-billable-test-{}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();

        let r1 = append_entry_to_dir(
            &dir,
            json!({"projectId": "job-alpha", "durationSec": 900, "mode": "manual"}),
        )
        .unwrap();
        assert_eq!(r1["count"], 1);

        let r2 = append_entry_to_dir(
            &dir,
            json!({"projectId": "job-beta", "durationSec": 1800, "mode": "autopilot"}),
        )
        .unwrap();
        assert_eq!(r2["count"], 1);
        assert!(dir.join("job-alpha.json").is_file());
        assert!(dir.join("job-beta.json").is_file());

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn rejects_unsafe_project_ids() {
        assert!(sanitize_project_id("../../../etc").is_ok()); // strips to "etc"
        assert!(sanitize_project_id("...///").is_err());
    }
}
