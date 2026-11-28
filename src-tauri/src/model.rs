use serde::{Deserialize, Serialize};
use std::time::{SystemTime, UNIX_EPOCH};

pub const SCHEMA_VERSION: u32 = 1;
pub const DEFAULT_EXPIRY_HOURS: u32 = 24;
pub const MIN_EXPIRY_HOURS: u32 = 1;
pub const MAX_EXPIRY_HOURS: u32 = 168;
pub const MAX_MAIN_GOALS: usize = 50;
pub const MAX_SECONDARY_GOALS: usize = 50;
pub const MAX_COURSE_LEN: usize = 40;
pub const MAX_RANGE_LEN: usize = 80;
pub const MAX_PRESETS: usize = 30;
pub const MAX_FONT_FAMILY_LEN: usize = 120;

pub const DEFAULT_BACKGROUND: &str = "#0B1220";
pub const DEFAULT_TEXT_COLOR: &str = "#F2F5F9";

const DEFAULT_COURSES: [&str; 9] = [
    "语文", "数学", "英语", "物理", "化学", "生物", "政治", "历史", "地理",
];

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum LaunchMode {
    Settings,
    Reading,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ThemeMode {
    Dark,
    Light,
    System,
}

impl Default for ThemeMode {
    fn default() -> Self {
        Self::Dark
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct RangeGoal {
    pub range_a: String,
    pub range_b: String,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MainTask {
    pub course: String,
    pub goals: Vec<RangeGoal>,
}

impl Default for MainTask {
    fn default() -> Self {
        Self {
            course: String::new(),
            goals: Vec::new(),
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SecondaryGoal {
    pub course: String,
    pub range_a: String,
    pub range_b: String,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TaskData {
    pub main: MainTask,
    pub secondary: Vec<SecondaryGoal>,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Presets {
    pub courses: Vec<String>,
    #[serde(rename = "rangeA")]
    pub range_a: Vec<String>,
    #[serde(rename = "rangeB")]
    pub range_b: Vec<String>,
}

impl Default for Presets {
    fn default() -> Self {
        Self {
            courses: DEFAULT_COURSES.iter().map(|s| (*s).to_string()).collect(),
            range_a: Vec::new(),
            range_b: Vec::new(),
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum ReadingFont {
    Default,
    System {
        family: String,
    },
    File {
        family: String,
        path: String,
        #[serde(rename = "fileName")]
        file_name: String,
    },
}

impl Default for ReadingFont {
    fn default() -> Self {
        Self::Default
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DisplaySettings {
    pub background: String,
    pub text_color: String,
    pub font: ReadingFont,
}

impl Default for DisplaySettings {
    fn default() -> Self {
        Self {
            background: DEFAULT_BACKGROUND.to_string(),
            text_color: DEFAULT_TEXT_COLOR.to_string(),
            font: ReadingFont::Default,
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub struct TaskConfig {
    pub schema_version: u32,
    pub task: Option<TaskData>,
    pub saved_at: Option<i64>,
    pub expiry_hours: u32,
    pub presets: Presets,
    pub display: DisplaySettings,
    pub theme_mode: ThemeMode,
}

impl Default for TaskConfig {
    fn default() -> Self {
        Self {
            schema_version: SCHEMA_VERSION,
            task: None,
            saved_at: None,
            expiry_hours: DEFAULT_EXPIRY_HOURS,
            presets: Presets::default(),
            display: DisplaySettings::default(),
            theme_mode: ThemeMode::Dark,
        }
    }
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Bootstrap {
    pub mode: LaunchMode,
    pub config: TaskConfig,
    pub expired: bool,
    pub expired_at: Option<i64>,
    pub load_error: Option<String>,
    pub config_path: String,
    pub now_ms: i64,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct SaveResponse {
    pub config: TaskConfig,
    pub saved_at: Option<i64>,
    pub expires_at: Option<i64>,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct FontImport {
    pub path: String,
    pub family: String,
    pub file_name: String,
}

pub fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis().min(i64::MAX as u128) as i64)
        .unwrap_or(0)
}

pub fn normalize_hex(value: &str) -> Option<String> {
    let trimmed = value.trim();
    let hex = trimmed.strip_prefix('#')?;
    match hex.len() {
        3 if hex.chars().all(|c| c.is_ascii_hexdigit()) => {
            let mut expanded = String::with_capacity(7);
            expanded.push('#');
            for ch in hex.chars() {
                expanded.push(ch);
                expanded.push(ch);
            }
            Some(expanded.to_ascii_lowercase())
        }
        6 if hex.chars().all(|c| c.is_ascii_hexdigit()) => {
            Some(format!("#{}", hex.to_ascii_lowercase()))
        }
        _ => None,
    }
}

fn clean(value: &str) -> String {
    value.trim().to_string()
}

fn has_control(value: &str) -> bool {
    value.chars().any(char::is_control)
}

fn push_unique(list: &mut Vec<String>, value: &str) {
    let value = clean(value);
    if value.is_empty() || list.len() >= MAX_PRESETS {
        return;
    }
    if !list.iter().any(|existing| existing == &value) {
        list.push(value);
    }
}

fn sanitize_list(input: &[String]) -> Vec<String> {
    let mut output = Vec::new();
    for value in input {
        push_unique(&mut output, value);
        if output.len() >= MAX_PRESETS {
            break;
        }
    }
    output
}

pub fn sanitize_presets(presets: &Presets) -> Presets {
    Presets {
        courses: sanitize_list(&presets.courses),
        range_a: sanitize_list(&presets.range_a),
        range_b: sanitize_list(&presets.range_b),
    }
}

fn merge_used_values(presets: &mut Presets, task: &TaskData) {
    push_unique(&mut presets.courses, &task.main.course);
    for goal in &task.main.goals {
        push_unique(&mut presets.range_a, &goal.range_a);
        push_unique(&mut presets.range_b, &goal.range_b);
    }
    for goal in &task.secondary {
        push_unique(&mut presets.courses, &goal.course);
        push_unique(&mut presets.range_a, &goal.range_a);
        push_unique(&mut presets.range_b, &goal.range_b);
    }
}

fn validate_length(value: &str, max: usize, field: &str) -> Result<(), String> {
    if value.chars().count() > max {
        return Err(format!("{field}不能超过 {max} 个字符。"));
    }
    Ok(())
}

fn normalize_font(font: &ReadingFont) -> Result<ReadingFont, String> {
    match font {
        ReadingFont::Default => Ok(ReadingFont::Default),
        ReadingFont::System { family } => {
            let family = clean(family);
            if family.is_empty() {
                return Err("请填写系统字体名称。".to_string());
            }
            if has_control(&family) {
                return Err("字体名称包含无效字符。".to_string());
            }
            validate_length(&family, MAX_FONT_FAMILY_LEN, "字体名称")?;
            Ok(ReadingFont::System { family })
        }
        ReadingFont::File {
            family,
            path,
            file_name,
        } => {
            let family = clean(family);
            let path = clean(path);
            let file_name = clean(file_name);
            if family.is_empty() || path.is_empty() {
                return Err("字体文件信息不完整，请重新选择字体文件。".to_string());
            }
            if has_control(&family) || has_control(&path) || has_control(&file_name) {
                return Err("字体文件信息包含无效字符。".to_string());
            }
            validate_length(&family, MAX_FONT_FAMILY_LEN, "字体名称")?;
            validate_length(&file_name, 255, "字体文件名")?;
            Ok(ReadingFont::File {
                family,
                path,
                file_name,
            })
        }
    }
}

impl TaskConfig {
    /// Strict normalisation used before writing a user-initiated save.
    pub fn normalize_for_save(&self) -> Result<Self, String> {
        if !(MIN_EXPIRY_HOURS..=MAX_EXPIRY_HOURS).contains(&self.expiry_hours) {
            return Err(format!(
                "过期时长必须在 {MIN_EXPIRY_HOURS}–{MAX_EXPIRY_HOURS} 小时之间。"
            ));
        }

        let background = normalize_hex(&self.display.background)
            .ok_or_else(|| "阅读背景色必须是 #RRGGBB 格式。".to_string())?;
        let text_color = normalize_hex(&self.display.text_color)
            .ok_or_else(|| "阅读文字色必须是 #RRGGBB 格式。".to_string())?;
        let font = normalize_font(&self.display.font)?;

        let mut normalized = Self {
            schema_version: SCHEMA_VERSION,
            task: None,
            saved_at: None,
            expiry_hours: self.expiry_hours,
            presets: sanitize_presets(&self.presets),
            display: DisplaySettings {
                background,
                text_color,
                font,
            },
            theme_mode: self.theme_mode,
        };

        let Some(task) = self.task.as_ref() else {
            return Ok(normalized);
        };

        let course = clean(&task.main.course);
        let goals: Vec<RangeGoal> = task
            .main
            .goals
            .iter()
            .map(|goal| RangeGoal {
                range_a: clean(&goal.range_a),
                range_b: clean(&goal.range_b),
            })
            .filter(|goal| !goal.range_a.is_empty() || !goal.range_b.is_empty())
            .collect();

        if course.is_empty() && goals.is_empty() {
            let secondary_has_content = task.secondary.iter().any(|goal| {
                !clean(&goal.course).is_empty()
                    || !clean(&goal.range_a).is_empty()
                    || !clean(&goal.range_b).is_empty()
            });
            if secondary_has_content {
                return Err("请先填写主任务，再设置次要任务。".to_string());
            }
            return Ok(normalized);
        }
        if course.is_empty() {
            return Err("请填写主任务科目。".to_string());
        }
        if goals.is_empty() {
            return Err("请至少填写一条主任务背诵范围。".to_string());
        }
        if goals.len() > MAX_MAIN_GOALS {
            return Err(format!("主任务最多 {MAX_MAIN_GOALS} 条。"));
        }
        validate_length(&course, MAX_COURSE_LEN, "主任务科目")?;
        for (index, goal) in goals.iter().enumerate() {
            if goal.range_a.is_empty() || goal.range_b.is_empty() {
                return Err(format!("主任务第 {} 条的范围 A/B 不能为空。", index + 1));
            }
            validate_length(&goal.range_a, MAX_RANGE_LEN, "范围 A")?;
            validate_length(&goal.range_b, MAX_RANGE_LEN, "范围 B")?;
        }

        let secondary: Vec<SecondaryGoal> = task
            .secondary
            .iter()
            .map(|goal| SecondaryGoal {
                course: clean(&goal.course),
                range_a: clean(&goal.range_a),
                range_b: clean(&goal.range_b),
            })
            .filter(|goal| {
                !goal.course.is_empty() || !goal.range_a.is_empty() || !goal.range_b.is_empty()
            })
            .collect();
        if secondary.len() > MAX_SECONDARY_GOALS {
            return Err(format!("次要任务最多 {MAX_SECONDARY_GOALS} 条。"));
        }
        for (index, goal) in secondary.iter().enumerate() {
            if goal.course.is_empty() || goal.range_a.is_empty() || goal.range_b.is_empty() {
                return Err(format!("次要任务第 {} 条的科目/范围不能为空。", index + 1));
            }
            validate_length(&goal.course, MAX_COURSE_LEN, "次要任务科目")?;
            validate_length(&goal.range_a, MAX_RANGE_LEN, "次要任务范围 A")?;
            validate_length(&goal.range_b, MAX_RANGE_LEN, "次要任务范围 B")?;
        }

        let task = TaskData {
            main: MainTask { course, goals },
            secondary,
        };
        merge_used_values(&mut normalized.presets, &task);
        normalized.task = Some(task);
        Ok(normalized)
    }

    /// Lenient normalisation used while loading an existing file. It never
    /// rejects the whole file: invalid pieces are dropped and reported.
    pub fn sanitize_loaded(self) -> (Self, Vec<String>) {
        let mut warnings = Vec::new();
        let mut config = self;
        config.schema_version = SCHEMA_VERSION;
        if !(MIN_EXPIRY_HOURS..=MAX_EXPIRY_HOURS).contains(&config.expiry_hours) {
            warnings.push(format!(
                "过期时长无效，已重置为 {DEFAULT_EXPIRY_HOURS} 小时。"
            ));
            config.expiry_hours = DEFAULT_EXPIRY_HOURS;
        }

        config.display.background =
            normalize_hex(&config.display.background).unwrap_or_else(|| {
                warnings.push("阅读背景色无效，已重置为默认值。".to_string());
                DEFAULT_BACKGROUND.to_string()
            });
        config.display.text_color =
            normalize_hex(&config.display.text_color).unwrap_or_else(|| {
                warnings.push("阅读文字色无效，已重置为默认值。".to_string());
                DEFAULT_TEXT_COLOR.to_string()
            });
        config.display.font = normalize_font(&config.display.font).unwrap_or_else(|error| {
            warnings.push(error);
            ReadingFont::Default
        });
        config.presets = sanitize_presets(&config.presets);

        if let Some(task) = config.task.take() {
            let course = clean(&task.main.course);
            let goals: Vec<RangeGoal> = task
                .main
                .goals
                .into_iter()
                .map(|goal| RangeGoal {
                    range_a: clean(&goal.range_a),
                    range_b: clean(&goal.range_b),
                })
                .filter(|goal| !goal.range_a.is_empty() && !goal.range_b.is_empty())
                .take(MAX_MAIN_GOALS)
                .collect();
            if course.is_empty() || goals.is_empty() {
                warnings.push("主任务内容不完整，已清空任务。".to_string());
                config.saved_at = None;
            } else {
                let secondary: Vec<SecondaryGoal> = task
                    .secondary
                    .into_iter()
                    .map(|goal| SecondaryGoal {
                        course: clean(&goal.course),
                        range_a: clean(&goal.range_a),
                        range_b: clean(&goal.range_b),
                    })
                    .filter(|goal| {
                        !goal.course.is_empty()
                            && !goal.range_a.is_empty()
                            && !goal.range_b.is_empty()
                    })
                    .take(MAX_SECONDARY_GOALS)
                    .collect();
                let task = TaskData {
                    main: MainTask { course, goals },
                    secondary,
                };
                merge_used_values(&mut config.presets, &task);
                config.task = Some(task);
                if config.saved_at.unwrap_or(0) <= 0 {
                    config.saved_at = Some(now_ms());
                }
            }
        } else {
            config.saved_at = None;
        }

        (config, warnings)
    }
}

pub fn expires_at(saved_at: Option<i64>, expiry_hours: u32) -> Option<i64> {
    saved_at.map(|saved| saved.saturating_add((i64::from(expiry_hours)).saturating_mul(3_600_000)))
}

pub fn is_expired(saved_at: Option<i64>, expiry_hours: u32, now: i64) -> bool {
    expires_at(saved_at, expiry_hours).is_some_and(|expiry| now >= expiry)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hex_normalisation_accepts_short_and_long_forms() {
        assert_eq!(normalize_hex("#abc").as_deref(), Some("#aabbcc"));
        assert_eq!(normalize_hex(" #AABBCC ").as_deref(), Some("#aabbcc"));
        assert_eq!(normalize_hex("#abcd"), None);
        assert_eq!(normalize_hex("aabbcc"), None);
    }

    #[test]
    fn expiry_boundaries_are_inclusive_at_the_deadline() {
        let now = 1_000_000_000;
        let saved = now - 24 * 3_600_000;
        assert!(is_expired(Some(saved), 24, now));
        assert!(!is_expired(Some(saved + 1), 24, now));
        assert!(!is_expired(None, 24, now));
    }

    #[test]
    fn save_merges_used_values_into_presets() {
        let mut config = TaskConfig::default();
        config.task = Some(TaskData {
            main: MainTask {
                course: "语文".into(),
                goals: vec![RangeGoal {
                    range_a: "第一课至".into(),
                    range_b: "第五课".into(),
                }],
            },
            secondary: vec![SecondaryGoal {
                course: "英语".into(),
                range_a: "Unit 1".into(),
                range_b: "Unit 3".into(),
            }],
        });
        let normalized = config.normalize_for_save().expect("valid task");
        assert!(normalized.presets.courses.contains(&"语文".to_string()));
        assert!(normalized.presets.courses.contains(&"英语".to_string()));
        assert!(normalized.presets.range_a.contains(&"第一课至".to_string()));
        assert!(normalized.presets.range_b.contains(&"Unit 3".to_string()));
    }

    #[test]
    fn empty_task_is_allowed_but_partial_task_is_not() {
        let empty = TaskConfig::default();
        let normalized = empty.normalize_for_save().expect("display-only save");
        assert!(normalized.task.is_none());

        let mut partial = TaskConfig::default();
        partial.task = Some(TaskData {
            main: MainTask {
                course: String::new(),
                goals: vec![RangeGoal {
                    range_a: "第一课".into(),
                    range_b: String::new(),
                }],
            },
            secondary: Vec::new(),
        });
        assert!(partial.normalize_for_save().is_err());
    }
}
