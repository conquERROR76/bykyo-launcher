use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{self, Read};
use std::path::{Path, PathBuf};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum UpdaterError {
    #[error("I/O error: {0}")]
    Io(#[from] io::Error),
    #[error("Invalid expected SHA-256 digest: {0}")]
    InvalidDigestFormat(String),
    #[error("Integrity check failed: expected {expected}, got {actual}. Update halted.")]
    IntegrityMismatch { expected: String, actual: String },
    #[error("Missing SHA-256 digest: refusing unverified installation.")]
    MissingDigest,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WindowsDetectionRule {
    pub app_id: String,
    pub executable_names: Vec<String>,
    pub registry_display_names: Vec<String>,
    pub install_folder_names: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct InstalledAppRecord {
    pub app_id: String,
    pub platform: String,
    pub installed_version: Option<String>,
    pub executable_path: Option<String>,
    pub install_source: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ManagedInstallManifest {
    pub apps: HashMap<String, InstalledAppRecord>,
}

/// Computes lowercase hex SHA-256 for any file on disk using streaming reads.
pub fn compute_file_sha256(path: &Path) -> Result<String, UpdaterError> {
    let mut file = File::open(path)?;
    let mut hasher = Sha256::new();
    let mut buffer = [0u8; 64 * 1024];

    loop {
        let bytes_read = file.read(&mut buffer)?;
        if bytes_read == 0 {
            break;
        }
        hasher.update(&buffer[..bytes_read]);
    }

    Ok(hex::encode(hasher.finalize()))
}

/// Verifies a file against an expected 64-character lowercase SHA-256 hex digest.
pub fn verify_file_sha256(path: &Path, expected_sha256: &str) -> Result<String, UpdaterError> {
    let normalized = expected_sha256.trim().to_ascii_lowercase();
    if normalized.len() != 64 || !normalized.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err(UpdaterError::InvalidDigestFormat(expected_sha256.to_string()));
    }

    let actual = compute_file_sha256(path)?;
    if actual != normalized {
        return Err(UpdaterError::IntegrityMismatch {
            expected: normalized,
            actual,
        });
    }

    Ok(actual)
}

/// Applies a staged download to `target_path` ONLY if SHA-256 verification succeeds.
/// If verification fails (corrupted or tampered package), the staged file is removed
/// immediately and `target_path` is left completely untouched.
pub fn apply_verified_package(
    staged_path: &Path,
    expected_sha256: Option<&str>,
    target_path: &Path,
) -> Result<String, UpdaterError> {
    let expected = match expected_sha256 {
        Some(v) if !v.trim().is_empty() => v,
        _ => {
            let _ = fs::remove_file(staged_path);
            return Err(UpdaterError::MissingDigest);
        }
    };

    let verified_hash = match verify_file_sha256(staged_path, expected) {
        Ok(hash) => hash,
        Err(err) => {
            // Remove corrupted staged artifact immediately so it cannot be executed.
            let _ = fs::remove_file(staged_path);
            return Err(err);
        }
    };

    if let Some(parent) = target_path.parent() {
        fs::create_dir_all(parent)?;
    }

    // Move or copy+remove across volumes safely.
    if fs::rename(staged_path, target_path).is_err() {
        fs::copy(staged_path, target_path)?;
        let _ = fs::remove_file(staged_path);
    }

    Ok(verified_hash)
}

/// Loads managed installations from `installed.json` if present.
pub fn load_managed_manifest(manifest_path: &Path) -> ManagedInstallManifest {
    let Ok(raw) = fs::read_to_string(manifest_path) else {
        return ManagedInstallManifest::default();
    };
    serde_json::from_str(&raw).unwrap_or_default()
}

/// Saves managed installations to `installed.json`.
pub fn save_managed_manifest(
    manifest_path: &Path,
    manifest: &ManagedInstallManifest,
) -> Result<(), UpdaterError> {
    if let Some(parent) = manifest_path.parent() {
        fs::create_dir_all(parent)?;
    }
    let json = serde_json::to_string_pretty(manifest).map_err(io::Error::other)?;
    fs::write(manifest_path, json)?;
    Ok(())
}

/// Detects installed Windows apps using:
/// 1. `bykyo. launcher` managed manifest (verified executable still exists)
/// 2. Windows Uninstall registry keys (when compiled on Windows and `scan_registry` is true)
/// 3. Known filesystem search roots (managed apps dir, LocalAppData, ProgramFiles, etc.)
pub fn detect_installed_windows_apps(
    rules: &[WindowsDetectionRule],
    manifest_path: Option<&Path>,
    search_roots: &[PathBuf],
    scan_registry: bool,
) -> Vec<InstalledAppRecord> {
    let mut found: HashMap<String, InstalledAppRecord> = HashMap::new();

    // 1. Managed manifest
    if let Some(path) = manifest_path {
        let manifest = load_managed_manifest(path);
        for (app_id, record) in manifest.apps {
            let exists = record
                .executable_path
                .as_deref()
                .map(|p| Path::new(p).is_file())
                .unwrap_or(false);
            if exists {
                found.insert(app_id, record);
            }
        }
    }

    // 2. Windows Registry Uninstall keys
    #[cfg(windows)]
    if scan_registry {
        for rec in scan_windows_uninstall_registry(rules) {
            found.entry(rec.app_id.clone()).or_insert(rec);
        }
    }
    #[cfg(not(windows))]
    let _ = scan_registry;

    // 3. Filesystem search roots
    for rule in rules {
        if found.contains_key(&rule.app_id) {
            continue;
        }
        if let Some(record) = scan_roots_for_rule(rule, search_roots) {
            found.insert(rule.app_id.clone(), record);
        }
    }

    let mut list: Vec<InstalledAppRecord> = found.into_values().collect();
    list.sort_by(|a, b| a.app_id.cmp(&b.app_id));
    list
}

fn scan_roots_for_rule(
    rule: &WindowsDetectionRule,
    search_roots: &[PathBuf],
) -> Option<InstalledAppRecord> {
    for root in search_roots {
        if !root.is_dir() {
            continue;
        }

        // Direct executable in root
        for exe in &rule.executable_names {
            let candidate = root.join(exe);
            if candidate.is_file() {
                return Some(InstalledAppRecord {
                    app_id: rule.app_id.clone(),
                    platform: "windows".to_string(),
                    installed_version: extract_version_from_filename(exe),
                    executable_path: Some(candidate.to_string_lossy().to_string()),
                    install_source: "filesystem".to_string(),
                });
            }
        }

        // Folder inside root
        for folder in &rule.install_folder_names {
            let dir = root.join(folder);
            if !dir.is_dir() {
                continue;
            }
            for exe in &rule.executable_names {
                let candidate = dir.join(exe);
                if candidate.is_file() {
                    return Some(InstalledAppRecord {
                        app_id: rule.app_id.clone(),
                        platform: "windows".to_string(),
                        installed_version: read_sibling_version(&dir)
                            .or_else(|| extract_version_from_filename(exe)),
                        executable_path: Some(candidate.to_string_lossy().to_string()),
                        install_source: "filesystem".to_string(),
                    });
                }
            }
        }
    }

    None
}

fn read_sibling_version(dir: &Path) -> Option<String> {
    let version_file = dir.join("VERSION");
    if let Ok(content) = fs::read_to_string(version_file) {
        let trimmed = content.trim();
        if !trimmed.is_empty() {
            return Some(trimmed.to_string());
        }
    }
    None
}

fn extract_version_from_filename(filename: &str) -> Option<String> {
    let lower = filename.to_ascii_lowercase();
    for token in lower.split(|c: char| !c.is_ascii_alphanumeric() && c != '.') {
        let candidate = token.strip_prefix('v').unwrap_or(token);
        if candidate.chars().next().map(|c| c.is_ascii_digit()).unwrap_or(false)
            && candidate.chars().all(|c| c.is_ascii_digit() || c == '.')
            && !candidate.ends_with('.')
        {
            return Some(candidate.to_string());
        }
    }
    None
}

#[cfg(windows)]
fn scan_windows_uninstall_registry(rules: &[WindowsDetectionRule]) -> Vec<InstalledAppRecord> {
    use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};
    use winreg::RegKey;

    let mut results = Vec::new();
    let hives = [
        (RegKey::predef(HKEY_CURRENT_USER), "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall"),
        (RegKey::predef(HKEY_LOCAL_MACHINE), "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall"),
        (RegKey::predef(HKEY_LOCAL_MACHINE), "Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall"),
    ];

    for (hive, subkey_path) in hives {
        let Ok(uninstall_key) = hive.open_subkey(subkey_path) else {
            continue;
        };

        for subkey_name in uninstall_key.enum_keys().flatten() {
            let Ok(app_key) = uninstall_key.open_subkey(&subkey_name) else {
                continue;
            };
            let display_name: String = match app_key.get_value("DisplayName") {
                Ok(v) => v,
                Err(_) => continue,
            };
            let display_lower = display_name.to_ascii_lowercase();

            for rule in rules {
                let matched = rule
                    .registry_display_names
                    .iter()
                    .any(|n| display_lower.contains(&n.to_ascii_lowercase()));

                if !matched {
                    continue;
                }

                let display_version: Option<String> = app_key.get_value("DisplayVersion").ok();
                let install_location: Option<String> = app_key.get_value("InstallLocation").ok();
                let display_icon: Option<String> = app_key.get_value("DisplayIcon").ok();

                let executable_path = install_location
                    .as_deref()
                    .and_then(|loc| {
                        let base = Path::new(loc);
                        rule.executable_names
                            .iter()
                            .map(|exe| base.join(exe))
                            .find(|p| p.is_file())
                            .map(|p| p.to_string_lossy().to_string())
                    })
                    .or_else(|| {
                        display_icon.and_then(|icon| {
                            let cleaned = icon.split(',').next()?.trim().trim_matches('"');
                            if Path::new(cleaned).is_file() {
                                Some(cleaned.to_string())
                            } else {
                                None
                            }
                        })
                    });

                results.push(InstalledAppRecord {
                    app_id: rule.app_id.clone(),
                    platform: "windows".to_string(),
                    installed_version: display_version,
                    executable_path,
                    install_source: "registry".to_string(),
                });
            }
        }
    }

    results
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn valid_package_passes_sha256_and_installs() {
        let dir = tempdir().unwrap();
        let staged = dir.path().join("staged_app.exe");
        let target = dir.path().join("installed").join("SiteDock.exe");

        let payload = b"bykyo-launcher-verified-binary-payload-v0.2.0";
        fs::write(&staged, payload).unwrap();
        let expected_hash = compute_file_sha256(&staged).unwrap();

        let result = apply_verified_package(&staged, Some(&expected_hash), &target);
        assert!(result.is_ok());
        assert_eq!(result.unwrap(), expected_hash);
        assert!(target.is_file());
        assert_eq!(fs::read(&target).unwrap(), payload);
        assert!(!staged.exists());
    }

    #[test]
    fn corrupted_package_halts_update_and_preserves_existing_installation() {
        let dir = tempdir().unwrap();
        let staged = dir.path().join("corrupted_update.exe");
        let target = dir.path().join("installed").join("SiteDock.exe");

        // Existing healthy installation
        fs::create_dir_all(target.parent().unwrap()).unwrap();
        fs::write(&target, b"healthy-installed-v0.1.0").unwrap();

        // Corrupted download payload whose SHA-256 does not match expected
        fs::write(&staged, b"corrupted-or-tampered-bytes").unwrap();
        let expected_valid_hash =
            "49ef09fbedb5af376d41e2476ddeb7b94ded327cfbb2a4a3eff310fbdad62e55";

        let err = apply_verified_package(&staged, Some(expected_valid_hash), &target)
            .expect_err("corrupted package must fail integrity check");

        assert!(matches!(err, UpdaterError::IntegrityMismatch { .. }));
        // Existing installation must remain completely intact!
        assert_eq!(fs::read(&target).unwrap(), b"healthy-installed-v0.1.0");
        // Corrupted staged file must be deleted so it cannot be executed!
        assert!(!staged.exists());
    }

    #[test]
    fn missing_sha256_refuses_unverified_installation() {
        let dir = tempdir().unwrap();
        let staged = dir.path().join("unverified.exe");
        let target = dir.path().join("installed").join("app.exe");
        fs::write(&staged, b"unverified-payload").unwrap();

        let err = apply_verified_package(&staged, None, &target)
            .expect_err("missing digest must be rejected");
        assert!(matches!(err, UpdaterError::MissingDigest));
        assert!(!target.exists());
        assert!(!staged.exists());
    }

    #[test]
    fn detects_installed_windows_app_from_manifest_and_filesystem() {
        let dir = tempdir().unwrap();
        let app_dir = dir.path().join("SiteDock");
        fs::create_dir_all(&app_dir).unwrap();
        let exe_path = app_dir.join("SiteDock.exe");
        fs::write(&exe_path, b"fake-exe").unwrap();
        fs::write(app_dir.join("VERSION"), "0.1.9\n").unwrap();

        let clawd_exe = dir.path().join("Clawd_Desktop_v1_Windows.exe");
        fs::write(&clawd_exe, b"fake-clawd").unwrap();

        let rules = vec![
            WindowsDetectionRule {
                app_id: "sitedock".to_string(),
                executable_names: vec!["SiteDock.exe".to_string()],
                registry_display_names: vec!["SiteDock".to_string()],
                install_folder_names: vec!["SiteDock".to_string()],
            },
            WindowsDetectionRule {
                app_id: "clawd-desktop".to_string(),
                executable_names: vec!["Clawd_Desktop_v1_Windows.exe".to_string()],
                registry_display_names: vec!["Clawd Desktop".to_string()],
                install_folder_names: vec!["Clawd Desktop".to_string()],
            },
        ];

        let detected = detect_installed_windows_apps(
            &rules,
            None,
            &[dir.path().to_path_buf()],
            false,
        );

        assert_eq!(detected.len(), 2);
        let sitedock = detected.iter().find(|r| r.app_id == "sitedock").unwrap();
        assert_eq!(sitedock.installed_version.as_deref(), Some("0.1.9"));
        assert_eq!(
            sitedock.executable_path.as_deref(),
            Some(exe_path.to_string_lossy().as_ref())
        );

        let clawd = detected.iter().find(|r| r.app_id == "clawd-desktop").unwrap();
        assert_eq!(clawd.installed_version.as_deref(), Some("1"));
    }
}
