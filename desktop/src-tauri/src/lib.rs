use bykyo_updater::{
    apply_verified_package, detect_installed_windows_apps, load_managed_manifest,
    save_managed_manifest, InstalledAppRecord, WindowsDetectionRule,
};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Instant;
use tauri::Emitter;
use tokio::io::AsyncWriteExt;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadProgressEvent {
    pub app_id: String,
    pub stage: String,
    pub downloaded_bytes: u64,
    pub total_bytes: i64,
    pub percent: i32,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadRequest {
    pub app_id: String,
    pub version: Option<String>,
    pub file_name: String,
    pub url: String,
    pub expected_sha256: Option<String>,
    pub save_to_desktop: Option<bool>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadOutcome {
    pub app_id: String,
    pub verified_sha256: String,
    pub installed_path: String,
}

fn launcher_data_dir() -> PathBuf {
    if let Ok(exe_path) = std::env::current_exe() {
        let is_portable_name = exe_path
            .file_name()
            .and_then(|n| n.to_str())
            .map(|n| n.to_ascii_lowercase().contains("portable"))
            .unwrap_or(false);
        if let Some(exe_dir) = exe_path.parent() {
            if is_portable_name || exe_dir.join("portable.txt").is_file() {
                return exe_dir.join("bykyo-launcher-data");
            }
        }
    }

    dirs::data_local_dir()
        .unwrap_or_else(std::env::temp_dir)
        .join("bykyo-launcher")
}

fn manifest_file_path() -> PathBuf {
    launcher_data_dir().join("installed.json")
}

fn default_windows_search_roots() -> Vec<PathBuf> {
    let mut roots = Vec::new();
    roots.push(launcher_data_dir().join("apps"));

    if let Some(desktop) = dirs::desktop_dir() {
        roots.push(desktop);
    }

    if let Some(local) = dirs::data_local_dir() {
        roots.push(local.join("Programs"));
        roots.push(local);
    }

    if let Ok(pf) = std::env::var("ProgramFiles") {
        roots.push(PathBuf::from(pf));
    }

    if let Ok(pf86) = std::env::var("ProgramFiles(x86)") {
        roots.push(PathBuf::from(pf86));
    }

    roots
}

#[tauri::command]
fn detect_installed_apps(rules: Vec<WindowsDetectionRule>) -> Vec<InstalledAppRecord> {
    let manifest_path = manifest_file_path();
    let roots = default_windows_search_roots();
    detect_installed_windows_apps(&rules, Some(&manifest_path), &roots, true)
}

#[tauri::command]
async fn download_and_verify_package(
    app: tauri::AppHandle,
    req: DownloadRequest,
) -> Result<DownloadOutcome, String> {
    if !req.url.starts_with("https://") {
        return Err("Only official HTTPS download sources are permitted.".to_string());
    }

    let safe_file_name = Path::new(&req.file_name)
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| "Invalid package file name.".to_string())?;

    let staging_dir = launcher_data_dir().join("staging");
    tokio::fs::create_dir_all(&staging_dir)
        .await
        .map_err(|e| format!("Failed to create staging directory: {e}"))?;

    let staged_path = staging_dir.join(format!("{}_{}", req.app_id, safe_file_name));

    let emit_progress = |stage: &str, downloaded: u64, total: i64| {
        let percent = if total > 0 {
            ((downloaded as f64 / total as f64) * 100.0)
                .round()
                .clamp(0.0, 100.0) as i32
        } else {
            -1
        };
        let _ = app.emit(
            "download-progress",
            DownloadProgressEvent {
                app_id: req.app_id.clone(),
                stage: stage.to_string(),
                downloaded_bytes: downloaded,
                total_bytes: total,
                percent,
            },
        );
    };

    emit_progress("downloading", 0, -1);

    let client = reqwest::Client::builder()
        .user_agent("bykyo-launcher/0.1.0")
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;

    let mut response = client
        .get(&req.url)
        .send()
        .await
        .map_err(|e| format!("Download request failed: {e}"))?;

    if !response.status().is_success() {
        return Err(format!(
            "Download server returned HTTP {}",
            response.status().as_u16()
        ));
    }

    let total_bytes = response
        .content_length()
        .map(|len| len as i64)
        .unwrap_or(-1);
    let mut downloaded_bytes: u64 = 0;
    let mut last_emit = Instant::now();
    emit_progress("downloading", 0, total_bytes);

    let mut file = tokio::fs::File::create(&staged_path)
        .await
        .map_err(|e| format!("Failed to create staged file: {e}"))?;

    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|e| format!("Failed while reading download stream: {e}"))?
    {
        file.write_all(&chunk)
            .await
            .map_err(|e| format!("Failed while writing staged file: {e}"))?;
        downloaded_bytes += chunk.len() as u64;
        if last_emit.elapsed().as_millis() >= 100
            || (total_bytes > 0 && downloaded_bytes as i64 >= total_bytes)
        {
            last_emit = Instant::now();
            emit_progress("downloading", downloaded_bytes, total_bytes);
        }
    }

    file.flush()
        .await
        .map_err(|e| format!("Failed to flush staged file: {e}"))?;
    drop(file);

    emit_progress(
        "verifying",
        downloaded_bytes,
        if total_bytes > 0 {
            total_bytes
        } else {
            downloaded_bytes as i64
        },
    );

    let target_path = if req.save_to_desktop.unwrap_or(false) {
        dirs::desktop_dir()
            .unwrap_or_else(|| launcher_data_dir().join("apps").join(&req.app_id))
            .join(safe_file_name)
    } else {
        launcher_data_dir()
            .join("apps")
            .join(&req.app_id)
            .join(safe_file_name)
    };

    let verified_sha256 = apply_verified_package(
        &staged_path,
        req.expected_sha256.as_deref(),
        &target_path,
    )
    .map_err(|e| e.to_string())?;

    let target_str = target_path.to_string_lossy().to_string();

    let manifest_path = manifest_file_path();
    let mut manifest = load_managed_manifest(&manifest_path);
    manifest.apps.insert(
        req.app_id.clone(),
        InstalledAppRecord {
            app_id: req.app_id.clone(),
            platform: "windows".to_string(),
            installed_version: req.version.clone(),
            executable_path: Some(target_str.clone()),
            install_source: "managed".to_string(),
        },
    );
    save_managed_manifest(&manifest_path, &manifest).map_err(|e| e.to_string())?;

    Ok(DownloadOutcome {
        app_id: req.app_id,
        verified_sha256,
        installed_path: target_str,
    })
}

#[tauri::command]
fn launch_installed_app(executable_path: String) -> Result<(), String> {
    let path = PathBuf::from(&executable_path);
    if !path.is_file() {
        return Err(format!("Executable not found: {executable_path}"));
    }

    #[cfg(windows)]
    {
        Command::new("cmd")
            .args(["/C", "start", "", &executable_path])
            .spawn()
            .map_err(|e| format!("Failed to launch app: {e}"))?;
        Ok(())
    }

    #[cfg(not(windows))]
    {
        Command::new(&executable_path)
            .spawn()
            .map_err(|e| format!("Failed to launch app: {e}"))?;
        Ok(())
    }
}

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    if !url.starts_with("https://") && !url.starts_with("http://") {
        return Err("Only http/https URLs can be opened.".to_string());
    }

    #[cfg(windows)]
    {
        Command::new("cmd")
            .args(["/C", "start", "", &url])
            .spawn()
            .map_err(|e| format!("Failed to open URL: {e}"))?;
        Ok(())
    }

    #[cfg(not(windows))]
    {
        let _ = url;
        Ok(())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            detect_installed_apps,
            download_and_verify_package,
            launch_installed_app,
            open_external_url
        ])
        .run(tauri::generate_context!())
        .expect("error while running bykyo Launcher");
}
