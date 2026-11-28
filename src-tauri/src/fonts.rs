use std::fs;
use std::path::{Path, PathBuf};

use tauri::AppHandle;

use crate::model::{FontImport, ReadingFont, now_ms};
use crate::storage::fonts_dir;

const MAX_FONT_BYTES: u64 = 32 * 1024 * 1024;

fn font_extension(path: &Path) -> Result<String, String> {
    let extension = path
        .extension()
        .and_then(|value| value.to_str())
        .map(|value| value.to_ascii_lowercase())
        .ok_or_else(|| "请选择 .ttf 或 .otf 字体文件。".to_string())?;
    if extension != "ttf" && extension != "otf" {
        return Err("只支持 .ttf / .otf 字体文件。".to_string());
    }
    Ok(extension)
}

fn ensure_font_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = fonts_dir(app)?;
    fs::create_dir_all(&dir).map_err(|error| format!("无法创建字体目录：{error}"))?;
    Ok(dir)
}

/// Copies a user-selected font into the app config directory so the reading
/// screen no longer depends on the original file staying where it was.
pub fn import(app: &AppHandle, source_path: &str) -> Result<FontImport, String> {
    let source = PathBuf::from(source_path.trim());
    if source_path.trim().is_empty() {
        return Err("未选择字体文件。".to_string());
    }
    let extension = font_extension(&source)?;
    let metadata =
        fs::metadata(&source).map_err(|error| format!("无法读取字体文件信息：{error}"))?;
    if !metadata.is_file() {
        return Err("选择的路径不是字体文件。".to_string());
    }
    if metadata.len() == 0 || metadata.len() > MAX_FONT_BYTES {
        return Err("字体文件为空或超过 32 MB。".to_string());
    }

    let dir = ensure_font_dir(app)?;
    let stamp = now_ms();
    let mut file_name = format!("TaskScreenFont-{stamp}.{extension}");
    let mut destination = dir.join(&file_name);
    let mut counter = 1;
    while destination.exists() {
        file_name = format!("TaskScreenFont-{stamp}-{counter}.{extension}");
        destination = dir.join(&file_name);
        counter += 1;
    }

    fs::copy(&source, &destination).map_err(|error| format!("无法复制字体文件：{error}"))?;

    let family = destination
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or("TaskScreenFont")
        .to_string();
    let original_name = source
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or("字体文件")
        .to_string();

    Ok(FontImport {
        path: destination.to_string_lossy().into_owned(),
        family,
        file_name: original_name,
    })
}

/// Reads bytes for a previously imported font. The path is constrained to the
/// app's own fonts directory so the IPC command cannot be used as a generic
/// file-read primitive.
pub fn read(app: &AppHandle, path: &str) -> Result<Vec<u8>, String> {
    if path.trim().is_empty() {
        return Err("字体文件路径为空。".to_string());
    }
    let dir =
        fs::canonicalize(fonts_dir(app)?).map_err(|error| format!("字体目录不存在：{error}"))?;
    let candidate = fs::canonicalize(path).map_err(|error| format!("字体文件不存在：{error}"))?;
    if !candidate.starts_with(&dir) {
        return Err("字体文件不在应用字体目录内。".to_string());
    }
    font_extension(&candidate)?;
    let metadata =
        fs::metadata(&candidate).map_err(|error| format!("无法读取字体文件：{error}"))?;
    if metadata.len() == 0 || metadata.len() > MAX_FONT_BYTES {
        return Err("字体文件为空或超过 32 MB。".to_string());
    }
    fs::read(&candidate).map_err(|error| format!("无法读取字体文件：{error}"))
}

pub fn validate_saved_font(app: &AppHandle, font: &ReadingFont) -> Result<(), String> {
    if let ReadingFont::File { path, .. } = font {
        read(app, path)?;
    }
    Ok(())
}
