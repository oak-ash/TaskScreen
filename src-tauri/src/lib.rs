mod cli;
mod color;
mod commands;
mod fonts;
mod model;
mod storage;
mod window;

use std::sync::Mutex;

use tauri::Manager;

use model::{LaunchMode, TaskConfig};

pub struct AppState {
    pub mode: Mutex<LaunchMode>,
    pub config: Mutex<TaskConfig>,
    pub expired: bool,
    pub expired_at: Option<i64>,
    pub load_error: Option<String>,
    pub config_path: String,
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_window_integration::init())
        .setup(|app| {
            // The CLI plugin stores its state during plugin setup, so it must be
            // registered before `app.cli()` is read. If its config is broken we
            // still open the settings window instead of leaving an invisible app.
            let cli_ready = match app.handle().plugin(tauri_plugin_cli::init()) {
                Ok(()) => true,
                Err(error) => {
                    eprintln!("[TaskScreen] CLI plugin init failed: {error}");
                    false
                }
            };

            let handle = app.handle().clone();
            let mode = if cli_ready {
                cli::launch_mode(app)
            } else {
                LaunchMode::Settings
            };
            let (config, expired, expired_at, load_error) = storage::load(&handle);
            let config_path = storage::config_path(&handle)
                .map(|path| path.display().to_string())
                .unwrap_or_default();

            app.manage(AppState {
                mode: Mutex::new(mode),
                config: Mutex::new(config),
                expired,
                expired_at,
                load_error,
                config_path,
            });

            window::apply_mode(&handle, mode);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_bootstrap,
            commands::save_config,
            commands::clear_task,
            commands::get_m3_palette,
            commands::import_font,
            commands::load_font_bytes,
            commands::switch_to_settings,
            commands::quit_app,
        ])
        .run(tauri::generate_context!())
        .expect("error while running TaskScreen");
}
