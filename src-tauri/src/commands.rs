use std::sync::{Mutex, MutexGuard};

use tauri::ipc::Response;
use tauri::{AppHandle, Manager, State};

use crate::fonts;
use crate::model::{
    Bootstrap, FontImport, LaunchMode, SaveResponse, TaskConfig, expires_at, now_ms,
};
use crate::storage;
use crate::{AppState, color, window};

fn lock<T>(mutex: &Mutex<T>) -> Result<MutexGuard<'_, T>, String> {
    mutex
        .lock()
        .map_err(|_| "内部状态错误，请重启应用。".to_string())
}

fn bootstrap(state: &AppState) -> Result<Bootstrap, String> {
    let mode = *lock(&state.mode)?;
    let config = lock(&state.config)?.clone();
    Ok(Bootstrap {
        mode,
        config,
        expired: state.expired,
        expired_at: state.expired_at,
        load_error: state.load_error.clone(),
        config_path: state.config_path.clone(),
        now_ms: now_ms(),
    })
}

#[tauri::command]
pub fn get_bootstrap(state: State<'_, AppState>) -> Result<Bootstrap, String> {
    bootstrap(&state)
}

#[tauri::command]
pub fn save_config(
    app: AppHandle,
    state: State<'_, AppState>,
    config: TaskConfig,
) -> Result<SaveResponse, String> {
    let mut normalized = config.normalize_for_save()?;
    fonts::validate_saved_font(&app, &normalized.display.font)?;

    if normalized.task.is_some() {
        normalized.saved_at = Some(now_ms());
    } else {
        normalized.saved_at = None;
    }

    storage::save(&app, &normalized)?;
    {
        let mut current = lock(&state.config)?;
        *current = normalized.clone();
    }

    let saved_at = normalized.saved_at;
    let expires = expires_at(saved_at, normalized.expiry_hours);
    Ok(SaveResponse {
        config: normalized,
        saved_at,
        expires_at: expires,
    })
}

#[tauri::command]
pub fn clear_task(app: AppHandle, state: State<'_, AppState>) -> Result<TaskConfig, String> {
    let mut config = lock(&state.config)?.clone();
    config.task = None;
    config.saved_at = None;
    storage::save(&app, &config)?;
    {
        let mut current = lock(&state.config)?;
        *current = config.clone();
    }
    Ok(config)
}

#[tauri::command]
pub fn get_m3_palette(accent_color: Option<String>) -> color::M3Palette {
    color::palette_from_accent(accent_color.as_deref())
}

#[tauri::command]
pub fn import_font(app: AppHandle, source_path: String) -> Result<FontImport, String> {
    fonts::import(&app, &source_path)
}

#[tauri::command]
pub fn load_font_bytes(app: AppHandle, path: String) -> Result<Response, String> {
    let bytes = fonts::read(&app, &path)?;
    Ok(Response::new(bytes))
}

#[tauri::command]
pub fn switch_to_settings(app: AppHandle, state: State<'_, AppState>) -> Result<Bootstrap, String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "找不到主窗口。".to_string())?;
    window::switch_to_settings(&window)?;
    {
        let mut mode = lock(&state.mode)?;
        *mode = LaunchMode::Settings;
    }
    bootstrap(&state)
}

#[tauri::command]
pub fn quit_app(app: AppHandle) {
    app.exit(0);
}
