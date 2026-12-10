use crate::library::{ScannedQuality, ScannedTrack};
use anyhow::{Context, Result};
use serde::Deserialize;
use std::process::Command;
use std::sync::OnceLock;

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

static YT_DLP_BIN_CACHE: OnceLock<String> = OnceLock::new();

pub fn resolve_yt_dlp_bin() -> &'static str {
    YT_DLP_BIN_CACHE
        .get_or_init(|| {
            std::env::current_exe()
                .ok()
                .and_then(|p| p.parent().map(|dir| dir.join("yt-dlp.exe")))
                .filter(|p| p.exists())
                .map(|p| p.to_string_lossy().into_owned())
                .unwrap_or_else(|| "yt-dlp".to_string())
        })
        .as_str()
}

fn yt_dlp_command() -> Command {
    let mut cmd = Command::new(resolve_yt_dlp_bin());
    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

pub fn yt_dlp_async_command() -> tokio::process::Command {
    let mut cmd = tokio::process::Command::new(resolve_yt_dlp_bin());
    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

#[derive(Debug, Deserialize)]
struct YtDlpEntry {
    id: String,
    title: String,
    uploader: Option<String>,
    duration: Option<f64>,
    thumbnail: Option<String>,
    url: Option<String>,
}

#[derive(Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedYtRoute {
    pub video_id: String,
    pub stream_url: String,
    pub title: String,
    pub score: i32,
}

pub fn resolve_spotify_to_yt(
    artist: &str,
    title: &str,
    duration_sec: u64,
) -> Result<ResolvedYtRoute> {
    let query = format!("ytsearch5:{} - {} official audio", artist, title);
    let output = yt_dlp_command()
        .args([
            "--dump-json",
            "--no-playlist",
            "--match-filter",
            "duration > 60 & !is_live",
            "--format",
            "bestaudio[ext=webm]/bestaudio",
            &query,
        ])
        .output()
        .context("Failed to spawn yt-dlp sidecar")?;

    if !output.status.success() {
        anyhow::bail!("yt-dlp resolve exited with non-zero status");
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut best: Option<ResolvedYtRoute> = None;
    let target_title = title.to_lowercase();

    for line in stdout.lines() {
        if let Ok(entry) = serde_json::from_str::<YtDlpEntry>(line) {
            let Some(stream_url) = entry.url else {
                continue;
            };
            let cand_dur = entry.duration.unwrap_or(0.0) as u64;
            let diff = cand_dur.abs_diff(duration_sec) as i32;
            let mut score = 100 - (diff * 3).min(60);

            let cand_lower = entry.title.to_lowercase();
            let uploader_lower = entry.uploader.unwrap_or_default().to_lowercase();
            if cand_lower.contains("official audio") || uploader_lower.ends_with("- topic") {
                score += 25;
            }
            if cand_lower.contains(&target_title) {
                score += 15;
            }
            for penalty in ["live", "cover", "remix", "slowed", "10 hour"] {
                if cand_lower.contains(penalty) && !target_title.contains(penalty) {
                    score -= 35;
                }
            }

            if best.as_ref().map(|b| score > b.score).unwrap_or(true) {
                best = Some(ResolvedYtRoute {
                    video_id: entry.id,
                    stream_url,
                    title: entry.title,
                    score,
                });
            }
        }
    }

    best.context("No matching YouTube audio stream found")
}

/// Resolves ad-free direct audio streams from YouTube using the `yt-dlp` sidecar.
pub fn search_adfree_audio(query: &str, limit: usize) -> Result<Vec<ScannedTrack>> {
    let search_expr = format!("ytsearch{}:{}", limit.clamp(1, 10), query);
    let output = yt_dlp_command()
        .args([
            "--flat-playlist",
            "--dump-json",
            "--no-playlist",
            &search_expr,
        ])
        .output()
        .context("Failed to spawn yt-dlp sidecar")?;

    if !output.status.success() {
        anyhow::bail!("yt-dlp exited with non-zero status");
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut tracks = Vec::new();

    for line in stdout.lines() {
        if let Ok(entry) = serde_json::from_str::<YtDlpEntry>(line) {
            tracks.push(ScannedTrack {
                id: format!("yt-{}", entry.id),
                title: entry.title,
                artist: entry.uploader.unwrap_or_else(|| "YouTube Music".to_string()),
                album: "YouTube Ad-Free Stream".to_string(),
                duration_sec: entry.duration.unwrap_or(0.0) as u64,
                cover_url: entry.thumbnail.unwrap_or_else(|| {
                    "https://images.unsplash.com/photo-1614850523459-c2f4c699c52e?w=600&q=80"
                        .to_string()
                }),
                accent_colors: [
                    "#06b6d4".to_string(),
                    "#3b82f6".to_string(),
                    "#8b5cf6".to_string(),
                ],
                source: "youtube".to_string(),
                source_uri: format!("yt://{}", entry.id),
                quality: ScannedQuality {
                    codec: "OPUS".to_string(),
                    bit_depth: None,
                    sample_rate_hz: 48000,
                    bitrate_kbps: Some(160),
                    lossless: false,
                },
            });
        }
    }

    Ok(tracks)
}

/// Resolves ad-free YouTube video + audio streams (up to 1080p MP4/WebM) via `yt-dlp`.
pub fn search_adfree_video(query: &str, limit: usize) -> Result<Vec<ScannedTrack>> {
    let search_expr = format!("ytsearch{}:{}", limit.clamp(1, 8), query);
    let output = yt_dlp_command()
        .args([
            "--dump-json",
            "--no-playlist",
            "--format",
            "best[height<=1080][ext=mp4]/bestvideo[height<=1080]+bestaudio/best",
            &search_expr,
        ])
        .output()
        .context("Failed to spawn yt-dlp sidecar for video")?;

    if !output.status.success() {
        anyhow::bail!("yt-dlp video search exited with non-zero status");
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut tracks = Vec::new();

    for line in stdout.lines() {
        if let Ok(entry) = serde_json::from_str::<YtDlpEntry>(line) {
            tracks.push(ScannedTrack {
                id: format!("yt-vid-{}", entry.id),
                title: entry.title,
                artist: entry.uploader.unwrap_or_else(|| "YouTube Video".to_string()),
                album: "YouTube Ad-Free Video".to_string(),
                duration_sec: entry.duration.unwrap_or(0.0) as u64,
                cover_url: entry.thumbnail.unwrap_or_else(|| {
                    "https://images.unsplash.com/photo-1534447677768-be436bb09401?w=600&q=80"
                        .to_string()
                }),
                accent_colors: [
                    "#ec4899".to_string(),
                    "#8b5cf6".to_string(),
                    "#38bdf8".to_string(),
                ],
                source: "youtube".to_string(),
                source_uri: format!("yt://{}", entry.id),
                quality: ScannedQuality {
                    codec: "H.264/OPUS".to_string(),
                    bit_depth: None,
                    sample_rate_hz: 48000,
                    bitrate_kbps: Some(2500),
                    lossless: false,
                },
            });
        }
    }

    Ok(tracks)
}
