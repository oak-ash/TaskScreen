use tauri::{AppHandle, LogicalSize, Manager, WebviewWindow};

use crate::model::LaunchMode;

const SETTINGS_WIDTH: f64 = 1500.0;
const SETTINGS_HEIGHT: f64 = 950.0;

fn main_window(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window("main")
}

pub fn apply_mode(app: &AppHandle, mode: LaunchMode) {
    let Some(window) = main_window(app) else {
        eprintln!("[TaskScreen] main window not found");
        return;
    };

    let result = match mode {
        LaunchMode::Reading => configure_reading(&window),
        LaunchMode::Settings => configure_settings(&window),
    };
    if let Err(error) = result {
        eprintln!("[TaskScreen] failed to configure window: {error}");
    }

    if let Err(error) = window.show() {
        eprintln!("[TaskScreen] failed to show window: {error}");
    }
    let _ = window.set_focus();
}

fn configure_reading(window: &WebviewWindow) -> Result<(), String> {
    // On Linux, map the borderless window before requesting fullscreen. X11
    // usually accepts either order, but Wayland compositors may ignore a
    // fullscreen request made on an unmapped window.
    #[cfg(target_os = "linux")]
    {
        window
            .set_decorations(false)
            .map_err(|error| format!("decorations: {error}"))?;
        window.show().map_err(|error| format!("show: {error}"))?;
        window
            .set_fullscreen(true)
            .map_err(|error| format!("fullscreen: {error}"))?;
    }
    #[cfg(not(target_os = "linux"))]
    {
        window
            .set_fullscreen(true)
            .map_err(|error| format!("fullscreen: {error}"))?;
        window
            .set_decorations(false)
            .map_err(|error| format!("decorations: {error}"))?;
    }
    window
        .set_resizable(false)
        .map_err(|error| format!("resizable: {error}"))?;
    window
        .set_title("TaskScreen 早读")
        .map_err(|error| format!("title: {error}"))?;
    Ok(())
}

fn configure_settings(window: &WebviewWindow) -> Result<(), String> {
    window
        .set_fullscreen(false)
        .map_err(|error| format!("fullscreen: {error}"))?;
    window
        .set_decorations(true)
        .map_err(|error| format!("decorations: {error}"))?;
    window
        .set_resizable(true)
        .map_err(|error| format!("resizable: {error}"))?;
    window
        .set_size(LogicalSize::new(SETTINGS_WIDTH, SETTINGS_HEIGHT))
        .map_err(|error| format!("size: {error}"))?;
    window
        .center()
        .map_err(|error| format!("center: {error}"))?;
    window
        .set_title("TaskScreen")
        .map_err(|error| format!("title: {error}"))?;
    Ok(())
}

/// Used by the reading-mode "create task" entry point. Keeps the process and
/// the loaded config, but restores a normal settings window.
pub fn switch_to_settings(window: &WebviewWindow) -> Result<(), String> {
    configure_settings(window)?;
    window.show().map_err(|error| error.to_string())?;
    let _ = window.set_focus();
    Ok(())
}
