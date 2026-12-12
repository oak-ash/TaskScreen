use tauri::{AppHandle, LogicalSize, Manager, WebviewWindow};

use crate::model::LaunchMode;

const SETTINGS_WIDTH: f64 = 1500.0;
const SETTINGS_HEIGHT: f64 = 950.0;
// These are logical pixels. Keep the minimum well below a 1920x1080 screen at
// 250% scaling (768x432 logical), otherwise the window cannot fit on screen.
const SETTINGS_MIN_WIDTH: f64 = 480.0;
const SETTINGS_MIN_HEIGHT: f64 = 360.0;

fn main_window(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window("main")
}

/// Returns the current monitor work area in logical pixels. The work area
/// excludes the Windows taskbar, so fitting to it avoids covering the taskbar.
fn monitor_work_area(window: &WebviewWindow) -> Option<LogicalSize<f64>> {
    let monitor = window
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten())?;
    let scale = monitor.scale_factor();
    if !scale.is_finite() || scale <= 0.0 {
        return None;
    }
    let area = monitor.work_area();
    Some(LogicalSize::new(
        f64::from(area.size.width) / scale,
        f64::from(area.size.height) / scale,
    ))
}

/// Fits the settings window to the monitor while preserving the preferred size
/// when there is enough room. The margins leave space for the title bar and the
/// Windows taskbar, which are not part of `Monitor::size()`.
fn settings_sizes(available: Option<LogicalSize<f64>>) -> (LogicalSize<f64>, LogicalSize<f64>) {
    let mut width = SETTINGS_WIDTH;
    let mut height = SETTINGS_HEIGHT;
    if let Some(available) = available {
        // The work area already excludes the taskbar. Reserve a small
        // logical-pixel margin for the title bar and frame.
        let width_limit = (available.width - 32.0).max(320.0);
        let height_limit = (available.height - 56.0).max(200.0);
        width = width.min(width_limit);
        height = height.min(height_limit);
    }
    let min_width = SETTINGS_MIN_WIDTH.min(width);
    let min_height = SETTINGS_MIN_HEIGHT.min(height);
    (
        LogicalSize::new(width, height),
        LogicalSize::new(min_width, min_height),
    )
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

    let (size, min_size) = settings_sizes(monitor_work_area(window));
    // Lower the configured minimum to the fitted size before applying it, so
    // the window manager cannot clamp the window back beyond the screen edges.
    window
        .set_min_size(Some(min_size))
        .map_err(|error| format!("min-size: {error}"))?;
    window
        .set_size(size)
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

#[cfg(test)]
mod tests {
    use super::*;

    fn close(a: f64, b: f64) -> bool {
        (a - b).abs() < 0.01
    }

    #[test]
    fn settings_keep_preferred_size_on_a_large_monitor() {
        let (size, min) = settings_sizes(Some(LogicalSize::new(1920.0, 1080.0)));
        assert!(close(size.width, 1500.0));
        assert!(close(size.height, 950.0));
        assert!(close(min.width, 480.0));
        assert!(close(min.height, 360.0));
    }

    #[test]
    fn settings_fit_a_1080p_screen_at_250_percent_scaling() {
        // 1920x1080 at 250% is 768x432 logical; a 40px taskbar leaves 392px.
        let (size, min) = settings_sizes(Some(LogicalSize::new(768.0, 392.0)));
        assert!(size.width <= 768.0);
        assert!(size.height <= 392.0);
        assert!(min.width <= size.width);
        assert!(min.height <= size.height);
        assert!(close(size.width, 736.0));
        assert!(close(size.height, 336.0));
    }

    #[test]
    fn settings_fit_a_1366x768_screen_at_250_percent_scaling() {
        let available = LogicalSize::new(546.4, 291.2);
        let (size, min) = settings_sizes(Some(available));
        assert!(size.width <= available.width);
        assert!(size.height <= available.height - 56.0 + 0.01);
        assert!(min.width <= size.width);
        assert!(min.height <= size.height);
    }

    #[test]
    fn settings_minimum_never_exceeds_a_small_monitor() {
        let available = LogicalSize::new(500.0, 300.0);
        let (size, min) = settings_sizes(Some(available));
        assert!(size.width <= available.width - 32.0 + 0.01);
        assert!(size.height <= available.height - 56.0 + 0.01);
        assert!(min.width <= size.width);
        assert!(min.height <= size.height);
    }

    #[test]
    fn settings_fall_back_to_preferred_size_without_a_monitor() {
        let (size, min) = settings_sizes(None);
        assert!(close(size.width, 1500.0));
        assert!(close(size.height, 950.0));
        assert!(close(min.width, 480.0));
        assert!(close(min.height, 360.0));
    }
}
