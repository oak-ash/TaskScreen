use tauri::App;
use tauri_plugin_cli::CliExt;

use crate::model::LaunchMode;

/// Reads the CLI definition from `tauri.conf.json`. Unknown arguments must never
/// prevent the setup window from opening, so parse failures fall back to
/// settings mode.
pub fn launch_mode(app: &App) -> LaunchMode {
    match app.cli().matches() {
        Ok(matches) => {
            let reading = matches
                .args
                .get("reading")
                .map(|argument| {
                    argument.value.as_bool().unwrap_or(false) || argument.occurrences > 0
                })
                .unwrap_or(false);
            if reading {
                LaunchMode::Reading
            } else {
                LaunchMode::Settings
            }
        }
        Err(error) => {
            eprintln!("[TaskScreen] CLI parse error, falling back to settings: {error}");
            LaunchMode::Settings
        }
    }
}
