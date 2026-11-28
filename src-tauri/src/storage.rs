use std::fs;
use std::path::PathBuf;

use tauri::{AppHandle, Manager};

use crate::model::{TaskConfig, expires_at, is_expired, now_ms};

pub const CONFIG_FILE: &str = "taskscreen.json";
pub const FONTS_DIR: &str = "fonts";

pub fn config_path(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_config_dir()
        .map(|dir| dir.join(CONFIG_FILE))
        .map_err(|error| format!("无法定位应用配置目录：{error}"))
}

pub fn fonts_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_config_dir()
        .map(|dir| dir.join(FONTS_DIR))
        .map_err(|error| format!("无法定位应用配置目录：{error}"))
}

pub fn save(app: &AppHandle, config: &TaskConfig) -> Result<(), String> {
    let path = config_path(app)?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|error| format!("无法创建配置目录：{error}"))?;
    }
    let json =
        serde_json::to_string_pretty(config).map_err(|error| format!("无法序列化配置：{error}"))?;
    let temporary = path.with_extension("json.tmp");
    fs::write(&temporary, json).map_err(|error| format!("无法写入配置文件：{error}"))?;
    if let Err(first_error) = fs::rename(&temporary, &path) {
        // Windows normally replaces the destination atomically through
        // MoveFileEx. If an antivirus or indexer briefly holds the old file,
        // retry once after removing the destination.
        let _ = fs::remove_file(&path);
        fs::rename(&temporary, &path)
            .map_err(|second_error| format!("无法保存配置文件：{first_error} / {second_error}"))?;
    }
    Ok(())
}

/// Loads the config, normalises it leniently, and clears an expired task before
/// any mode-specific logic runs. Presets and display settings survive expiry.
pub fn load(app: &AppHandle) -> (TaskConfig, bool, Option<i64>, Option<String>) {
    let path = match config_path(app) {
        Ok(path) => path,
        Err(error) => return (TaskConfig::default(), false, None, Some(error)),
    };

    if !path.exists() {
        return (TaskConfig::default(), false, None, None);
    }

    let raw = match fs::read_to_string(&path) {
        Ok(raw) => raw,
        Err(error) => {
            return (
                TaskConfig::default(),
                false,
                None,
                Some(format!("无法读取配置文件：{error}")),
            );
        }
    };

    let parsed = match serde_json::from_str::<TaskConfig>(&raw) {
        Ok(config) => config,
        Err(error) => {
            let backup = path.with_file_name(format!("taskscreen.corrupt-{}.json", now_ms()));
            let backup_note = match fs::rename(&path, &backup) {
                Ok(()) => format!("，原文件已备份为 {}", backup.display()),
                Err(_) => "，且无法创建备份".to_string(),
            };
            return (
                TaskConfig::default(),
                false,
                None,
                Some(format!("配置文件损坏{backup_note}：{error}")),
            );
        }
    };

    let (mut config, warnings) = parsed.sanitize_loaded();
    let mut expired = false;
    let mut expired_at = None;
    if config.task.is_some() && is_expired(config.saved_at, config.expiry_hours, now_ms()) {
        expired_at = expires_at(config.saved_at, config.expiry_hours);
        config.task = None;
        config.saved_at = None;
        expired = true;
        let _ = save(app, &config);
    }

    let load_error = if warnings.is_empty() {
        None
    } else {
        Some(warnings.join(" "))
    };
    (config, expired, expired_at, load_error)
}
