use lofty::{
    file::{AudioFile, TaggedFileExt},
    probe::Probe,
    tag::Accessor,
};
use serde::Serialize;
use walkdir::WalkDir;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScannedQuality {
    pub codec: String,
    pub bit_depth: Option<u8>,
    pub sample_rate_hz: u32,
    pub bitrate_kbps: Option<u32>,
    pub lossless: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScannedTrack {
    pub id: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub duration_sec: u64,
    pub cover_url: String,
    pub accent_colors: [String; 3],
    pub source: String,
    pub source_uri: String,
    pub quality: ScannedQuality,
}

pub fn scan_folder(folder_path: &str) -> Vec<ScannedTrack> {
    let mut results = Vec::new();
    let allowed = [
        "flac", "wav", "m4a", "alac", "mp3", "ogg", "opus", "aiff", "mp4", "webm", "mov", "mkv",
    ];

    for entry in WalkDir::new(folder_path).into_iter().filter_map(|e| e.ok()) {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|s| s.to_lowercase())
            .unwrap_or_default();

        if !allowed.contains(&ext.as_str()) {
            continue;
        }

        if let Ok(tagged) = Probe::open(path).and_then(|p| p.read()) {
            let props = tagged.properties();
            let tag = tagged.primary_tag().or_else(|| tagged.first_tag());
            let title = tag
                .and_then(|t| t.title().map(|s| s.to_string()))
                .unwrap_or_else(|| {
                    path.file_stem()
                        .and_then(|s| s.to_str())
                        .unwrap_or("Unknown Track")
                        .to_string()
                });
            let artist = tag
                .and_then(|t| t.artist().map(|s| s.to_string()))
                .unwrap_or_else(|| "Unknown Artist".to_string());
            let album = tag
                .and_then(|t| t.album().map(|s| s.to_string()))
                .unwrap_or_else(|| "Lossless Folder".to_string());

            let lossless = matches!(ext.as_str(), "flac" | "wav" | "alac" | "aiff");

            results.push(ScannedTrack {
                id: format!("loc-{}", results.len() + 100),
                title,
                artist,
                album,
                duration_sec: props.duration().as_secs(),
                cover_url: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=600&q=80"
                    .to_string(),
                accent_colors: [
                    "#0ea5e9".to_string(),
                    "#6366f1".to_string(),
                    "#ec4899".to_string(),
                ],
                source: "local".to_string(),
                source_uri: path.to_string_lossy().to_string(),
                quality: ScannedQuality {
                    codec: ext.to_uppercase(),
                    bit_depth: props.bit_depth(),
                    sample_rate_hz: props.sample_rate().unwrap_or(44100),
                    bitrate_kbps: props.audio_bitrate(),
                    lossless,
                },
            });
        }
    }

    results
}
