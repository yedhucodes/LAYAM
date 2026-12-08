use laravel::prelude::*;
use serde::{Deserialize, Serialize};
use std::process::Command;

#[derive(Deserialize)]
pub struct ResolveQuery {
    pub artist: String,
    pub title: String,
    pub duration: Option<u64>,
}

#[derive(Deserialize)]
struct YtEntry {
    id: String,
    title: String,
    duration: Option<f64>,
    url: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResolveResponse {
    pub video_id: String,
    pub stream_url: String,
    pub title: String,
    pub score: i32,
}

pub async fn resolve(request: Request) -> laravel::Result<Json<ResolveResponse>> {
    let q = request.query::<ResolveQuery>()?;
    let search = format!("ytsearch3:{} - {} official audio", q.artist, q.title);

    let output = Command::new("yt-dlp")
        .args([
            "--dump-json",
            "--no-playlist",
            "--match-filter",
            "duration > 60 & !is_live",
            "--format",
            "bestaudio[ext=webm]/bestaudio",
            &search,
        ])
        .output();

    if let Ok(out) = output {
        if out.status.success() {
            let stdout = String::from_utf8_lossy(&out.stdout);
            let target_dur = q.duration.unwrap_or(180);
            let mut best: Option<ResolveResponse> = None;

            for line in stdout.lines() {
                if let Ok(entry) = serde_json::from_str::<YtEntry>(line) {
                    if let Some(stream_url) = entry.url {
                        let diff = (entry.duration.unwrap_or(0.0) as u64).abs_diff(target_dur) as i32;
                        let score = 100 - (diff * 3).min(60);
                        if best.as_ref().map(|b| score > b.score).unwrap_or(true) {
                            best = Some(ResolveResponse {
                                video_id: entry.id,
                                stream_url,
                                title: entry.title,
                                score,
                            });
                        }
                    }
                }
            }
            if let Some(found) = best {
                return Ok(Json(found));
            }
        }
    }

    Ok(Json(ResolveResponse {
        video_id: String::new(),
        stream_url: String::new(),
        title: format!("{} - {}", q.artist, q.title),
        score: 0,
    }))
}
