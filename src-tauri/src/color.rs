use aphrody_m3_tokens::dynamic::seed_to_palette;
use aphrody_m3_tokens::scheme::{DynamicScheme, Role, Variant};
use serde::Serialize;
use std::collections::{BTreeMap, HashMap};

use crate::model::normalize_hex;

/// Seed used when Windows does not expose an accent colour, or when the value
/// cannot be parsed. A calm slate blue keeps the classroom UI quiet.
const FALLBACK_SEED: u32 = 0xFF4A_6FA5;

/// WCAG AA for normal text.
const MIN_TEXT_CONTRAST: f64 = 4.5;

#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum PaletteSource {
    System,
    Fallback,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ContrastAdjustment {
    pub mode: String,
    pub pair: String,
    pub before: f64,
    pub after: f64,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ContrastReport {
    pub checked: usize,
    pub passed: usize,
    pub adjustments: Vec<ContrastAdjustment>,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct M3Palette {
    pub seed: String,
    pub source: PaletteSource,
    pub reason: Option<String>,
    /// The 13 tones of the seed's primary palette, as required by the spec.
    pub tones: Vec<String>,
    pub tone_values: Vec<u8>,
    /// All 49 M3 semantic roles for each mode.
    pub light: BTreeMap<String, String>,
    pub dark: BTreeMap<String, String>,
    pub contrast: ContrastReport,
}

/// Text-bearing role pairs that must keep WCAG AA contrast. `outline` is a
/// non-text role and intentionally not part of this list.
const TEXT_PAIRS: &[(Role, Role)] = &[
    (Role::OnPrimary, Role::Primary),
    (Role::OnSecondary, Role::Secondary),
    (Role::OnTertiary, Role::Tertiary),
    (Role::OnError, Role::Error),
    (Role::OnPrimaryContainer, Role::PrimaryContainer),
    (Role::OnSecondaryContainer, Role::SecondaryContainer),
    (Role::OnTertiaryContainer, Role::TertiaryContainer),
    (Role::OnErrorContainer, Role::ErrorContainer),
    (Role::OnSurface, Role::Surface),
    (Role::OnSurfaceVariant, Role::SurfaceVariant),
    (Role::OnBackground, Role::Background),
    (Role::InverseOnSurface, Role::InverseSurface),
    (Role::OnSurface, Role::SurfaceContainerLowest),
    (Role::OnSurface, Role::SurfaceContainerLow),
    (Role::OnSurface, Role::SurfaceContainer),
    (Role::OnSurface, Role::SurfaceContainerHigh),
    (Role::OnSurface, Role::SurfaceContainerHighest),
    (Role::Primary, Role::Surface),
    (Role::Error, Role::Surface),
];

fn parse_rgb(value: &str) -> Option<u32> {
    let hex = normalize_hex(value)?;
    u32::from_str_radix(&hex[1..], 16).ok()
}

fn to_hex(argb: u32) -> String {
    format!("#{:06x}", argb & 0x00FF_FFFF)
}

fn srgb_channel(value: u8) -> f64 {
    let srgb = f64::from(value) / 255.0;
    if srgb <= 0.04045 {
        srgb / 12.92
    } else {
        ((srgb + 0.055) / 1.055).powf(2.4)
    }
}

fn relative_luminance(argb: u32) -> f64 {
    let r = ((argb >> 16) & 0xFF) as u8;
    let g = ((argb >> 8) & 0xFF) as u8;
    let b = (argb & 0xFF) as u8;
    0.2126 * srgb_channel(r) + 0.7152 * srgb_channel(g) + 0.0722 * srgb_channel(b)
}

fn contrast_ratio(foreground: u32, background: u32) -> f64 {
    let fg = relative_luminance(foreground);
    let bg = relative_luminance(background);
    let (lighter, darker) = if fg >= bg { (fg, bg) } else { (bg, fg) };
    (lighter + 0.05) / (darker + 0.05)
}

fn build_scheme(
    seed: u32,
    dark: bool,
) -> (BTreeMap<String, String>, Vec<ContrastAdjustment>, usize) {
    let scheme = DynamicScheme::from_argb(seed, Variant::TonalSpot, dark, 0.0);
    let mut colours: HashMap<Role, u32> = HashMap::new();
    for role in Role::ALL {
        colours.insert(role, scheme.argb(role));
    }

    let mode = if dark { "dark" } else { "light" };
    let mut adjustments = Vec::new();
    for (foreground_role, background_role) in TEXT_PAIRS {
        let background = colours[background_role];
        let foreground = colours[foreground_role];
        let before = contrast_ratio(foreground, background);
        if before >= MIN_TEXT_CONTRAST {
            continue;
        }

        // Last-resort correction: the standard M3 schemes already satisfy AA,
        // but if a future token table regresses we pick whichever of white or
        // black has the better ratio instead of shipping unreadable text.
        let black = 0xFF00_0000;
        let white = 0xFFFF_FFFF;
        let black_ratio = contrast_ratio(black, background);
        let white_ratio = contrast_ratio(white, background);
        let (replacement, after) = if white_ratio >= black_ratio {
            (white, white_ratio)
        } else {
            (black, black_ratio)
        };
        colours.insert(*foreground_role, replacement);
        adjustments.push(ContrastAdjustment {
            mode: mode.to_string(),
            pair: format!("{}/{}", foreground_role.name(), background_role.name()),
            before,
            after,
        });
    }

    let mut resolved = BTreeMap::new();
    for role in Role::ALL {
        resolved.insert(role.name().to_string(), to_hex(colours[&role]));
    }

    // `on-surface` is paired with several surface tiers. Count a mode as passed
    // only if every pair reaches AA after the correction pass.
    let failed = TEXT_PAIRS
        .iter()
        .filter(|(foreground, background)| {
            contrast_ratio(colours[foreground], colours[background]) < MIN_TEXT_CONTRAST
        })
        .count();
    (resolved, adjustments, failed)
}

/// Builds the light and dark maps from a Windows accent colour. This function
/// is intentionally infallible: a missing or malformed accent always falls back
/// to `FALLBACK_SEED`.
pub fn palette_from_accent(accent: Option<&str>) -> M3Palette {
    let parsed = accent.and_then(parse_rgb);
    let (seed, source, reason) = match parsed {
        Some(rgb) => (0xFF00_0000 | rgb, PaletteSource::System, None::<String>),
        None => {
            let reason = match accent {
                Some(value) if !value.trim().is_empty() => {
                    Some(format!("系统强调色无法解析（{value}），已使用默认种子色。"))
                }
                _ => Some("系统未提供强调色，已使用默认种子色。".to_string()),
            };
            (FALLBACK_SEED, PaletteSource::Fallback, reason)
        }
    };

    let palette = seed_to_palette(seed);
    let tones: Vec<String> = palette.iter().map(|argb| to_hex(argb.0)).collect();
    let tone_values = aphrody_m3_tokens::dynamic::TONE_VALUES.to_vec();

    let (light, mut adjustments, light_failed) = build_scheme(seed, false);
    let (dark, dark_adjustments, dark_failed) = build_scheme(seed, true);
    adjustments.extend(dark_adjustments);

    let checked = TEXT_PAIRS.len() * 2;
    let passed = checked.saturating_sub(light_failed + dark_failed);

    M3Palette {
        seed: to_hex(seed),
        source,
        reason,
        tones,
        tone_values,
        light,
        dark,
        contrast: ContrastReport {
            checked,
            passed,
            adjustments,
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn black_and_white_have_maximum_contrast() {
        let ratio = contrast_ratio(0xFF00_0000, 0xFFFF_FFFF);
        assert!((ratio - 21.0).abs() < 0.01);
    }

    #[test]
    fn fallback_palette_has_thirteen_tones_and_all_roles() {
        let palette = palette_from_accent(None);
        assert_eq!(palette.tones.len(), 13);
        assert_eq!(palette.tone_values.len(), 13);
        assert_eq!(palette.light.len(), 49);
        assert_eq!(palette.dark.len(), 49);
        assert_eq!(palette.source, PaletteSource::Fallback);
        assert_eq!(palette.contrast.passed, palette.contrast.checked);
    }

    #[test]
    fn accent_is_parsed_and_schemes_keep_contrast() {
        let palette = palette_from_accent(Some("#3E6837"));
        assert_eq!(palette.source, PaletteSource::System);
        assert_eq!(palette.contrast.passed, palette.contrast.checked);
        assert!(palette.light.contains_key("on-primary"));
        assert!(palette.dark.contains_key("surface-container-high"));
    }

    #[test]
    fn malformed_accent_falls_back_without_panicking() {
        let palette = palette_from_accent(Some("not-a-colour"));
        assert_eq!(palette.source, PaletteSource::Fallback);
        assert!(palette.reason.is_some());
    }
}
