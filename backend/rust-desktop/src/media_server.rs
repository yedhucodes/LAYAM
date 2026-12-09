use crate::youtube::yt_dlp_async_command;
use serde_json::json;
use std::collections::HashSet;
use std::path::PathBuf;
use std::process::Stdio;
use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncSeekExt, AsyncWriteExt, BufReader};
use tokio::net::{TcpListener, TcpStream};

fn cache_dir() -> PathBuf {
    let base = std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(std::env::temp_dir);
    let dir = base.join("layam-media-cache");
    let _ = std::fs::create_dir_all(&dir);
    dir
}

static IN_FLIGHT_CACHE: std::sync::OnceLock<std::sync::Mutex<HashSet<String>>> =
    std::sync::OnceLock::new();

fn in_flight_set() -> &'static std::sync::Mutex<HashSet<String>> {
    IN_FLIGHT_CACHE.get_or_init(|| std::sync::Mutex::new(HashSet::new()))
}

fn find_cached_audio(safe_id: &str) -> Option<PathBuf> {
    let dir = cache_dir();
    let entries = std::fs::read_dir(dir).ok()?;
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if name.starts_with(&format!("{safe_id}."))
            && !name.ends_with(".part")
            && !name.contains("_vid_")
        {
            let p = entry.path();
            if p.metadata().map(|m| m.len() > 0).unwrap_or(false) {
                return Some(p);
            }
        }
    }
    None
}

fn mime_from_ext(p: &PathBuf) -> &'static str {
    match p.extension().and_then(|e| e.to_str()).unwrap_or("") {
        "webm" => "audio/webm",
        "opus" | "ogg" => "audio/ogg",
        "mp3" => "audio/mpeg",
        "mp4" => "video/mp4",
        _ => "audio/mp4",
    }
}

fn parse_query(raw: &str) -> std::collections::HashMap<String, String> {
    let mut map = std::collections::HashMap::new();
    for pair in raw.split('&') {
        if let Some((k, v)) = pair.split_once('=') {
            let dk = url_decode(k);
            let dv = url_decode(v);
            map.insert(dk, dv);
        }
    }
    map
}

fn url_decode(s: &str) -> String {
    let s = s.replace('+', " ");
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(hex) = std::str::from_utf8(&bytes[i + 1..i + 3]) {
                if let Ok(val) = u8::from_str_radix(hex, 16) {
                    out.push(val);
                    i += 3;
                    continue;
                }
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn sanitize_id(id: &str) -> String {
    id.chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
        .collect()
}

async fn write_json(stream: &mut TcpStream, status: &str, body: &serde_json::Value) {
    let payload = body.to_string();
    let header = format!(
        "HTTP/1.1 {status}\r\n\
         Content-Type: application/json\r\n\
         Access-Control-Allow-Origin: *\r\n\
         Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n\
         Access-Control-Allow-Headers: Content-Type, Range\r\n\
         Content-Length: {}\r\n\
         Connection: close\r\n\r\n",
        payload.len()
    );
    let _ = stream.write_all(header.as_bytes()).await;
    let _ = stream.write_all(payload.as_bytes()).await;
}

async fn serve_file_with_range(
    stream: &mut TcpStream,
    path: &PathBuf,
    content_type: &str,
    range_header: Option<&str>,
) {
    let Ok(mut file) = tokio::fs::File::open(path).await else {
        let _ = stream.write_all(b"HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n").await;
        return;
    };
    let Ok(meta) = file.metadata().await else { return };
    let total = meta.len();

    let (start, end, is_partial) = if let Some(rh) = range_header {
        if let Some(spec) = rh.strip_prefix("bytes=") {
            let parts: Vec<&str> = spec.split('-').collect();
            let s = parts.first().and_then(|v| v.parse::<u64>().ok()).unwrap_or(0);
            let e = parts
                .get(1)
                .and_then(|v| if v.is_empty() { None } else { v.parse::<u64>().ok() })
                .map(|v| v.min(total.saturating_sub(1)))
                .unwrap_or_else(|| total.saturating_sub(1));
            (s, e.max(s), true)
        } else {
            (0, total.saturating_sub(1), false)
        }
    } else {
        (0, total.saturating_sub(1), false)
    };

    let len = if total == 0 { 0 } else { end - start + 1 };
    let header = if is_partial {
        format!(
            "HTTP/1.1 206 Partial Content\r\n\
             Content-Type: {content_type}\r\n\
             Accept-Ranges: bytes\r\n\
             Access-Control-Allow-Origin: *\r\n\
             Content-Range: bytes {start}-{end}/{total}\r\n\
             Content-Length: {len}\r\n\
             Connection: close\r\n\r\n"
        )
    } else {
        format!(
            "HTTP/1.1 200 OK\r\n\
             Content-Type: {content_type}\r\n\
             Accept-Ranges: bytes\r\n\
             Access-Control-Allow-Origin: *\r\n\
             Content-Length: {len}\r\n\
             Connection: close\r\n\r\n"
        )
    };

    if stream.write_all(header.as_bytes()).await.is_err() {
        return;
    }
    if file.seek(std::io::SeekFrom::Start(start)).await.is_err() {
        return;
    }
    let mut remaining = len;
    let mut buf = vec![0u8; 64 * 1024];
    while remaining > 0 {
        let to_read = (remaining as usize).min(buf.len());
        match file.read(&mut buf[..to_read]).await {
            Ok(0) | Err(_) => break,
            Ok(n) => {
                if stream.write_all(&buf[..n]).await.is_err() {
                    break;
                }
                remaining -= n as u64;
            }
        }
    }
}

async fn yt_search_tracks(
    query: &str,
    limit: usize,
    genre_tag: Option<&str>,
    filter_song_duration: bool,
) -> Vec<serde_json::Value> {
    let expr = format!("ytsearch{}:{}", limit.clamp(1, 15), query);
    let mut cmd = yt_dlp_async_command();
    cmd.args(["--js-runtimes", "node", "--flat-playlist", "--dump-json", "--no-playlist", &expr]);
    let Ok(output) = cmd.output().await else {
        return vec![];
    };
    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut tracks = Vec::new();
    for line in stdout.lines() {
        let Ok(v) = serde_json::from_str::<serde_json::Value>(line) else {
            continue;
        };
        let Some(id) = v.get("id").and_then(|x| x.as_str()) else {
            continue;
        };
        let dur = v.get("duration").and_then(|x| x.as_f64()).unwrap_or(200.0) as u64;
        if filter_song_duration && (dur < 45 || dur > 600) {
            continue;
        }
        let title = v.get("title").and_then(|x| x.as_str()).unwrap_or("Untitled");
        let artist = v
            .get("uploader")
            .or_else(|| v.get("channel"))
            .and_then(|x| x.as_str())
            .unwrap_or("YouTube Music");
        let thumb = v
            .get("thumbnail")
            .and_then(|x| x.as_str())
            .map(|s| s.to_string())
            .unwrap_or_else(|| format!("https://i.ytimg.com/vi/{id}/hqdefault.jpg"));

        let mut obj = json!({
            "id": format!("yt-{id}"),
            "title": title,
            "artist": artist,
            "album": "YouTube Music",
            "durationSec": dur,
            "coverUrl": thumb,
            "accentColors": ["#f4f4f5", "#a1a1aa", "#52525b"],
            "source": "youtube",
            "sourceUri": format!("yt://{id}"),
            "quality": {
                "codec": "OPUS",
                "sampleRateHz": 48000,
                "bitrateKbps": 160,
                "lossless": false
            },
            "liked": false
        });
        if let Some(tag) = genre_tag {
            if !tag.is_empty() {
                obj.as_object_mut()
                    .unwrap()
                    .insert("genreTag".to_string(), json!(tag));
            }
        }
        tracks.push(obj);
    }
    tracks
}

async fn handle_connection(mut stream: TcpStream) {
    let mut reader = BufReader::new(&mut stream);
    let mut request_line = String::new();
    if reader.read_line(&mut request_line).await.unwrap_or(0) == 0 {
        return;
    }
    let parts: Vec<&str> = request_line.split_whitespace().collect();
    if parts.len() < 2 {
        return;
    }
    let method = parts[0];
    let full_path = parts[1];

    let mut range_header: Option<String> = None;
    loop {
        let mut line = String::new();
        if reader.read_line(&mut line).await.unwrap_or(0) == 0 || line == "\r\n" || line == "\n" {
            break;
        }
        if let Some((k, v)) = line.split_once(':') {
            if k.trim().eq_ignore_ascii_case("range") {
                range_header = Some(v.trim().to_string());
            }
        }
    }

    if method == "OPTIONS" {
        let _ = stream
            .write_all(
                b"HTTP/1.1 204 No Content\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type, Range\r\nConnection: close\r\n\r\n",
            )
            .await;
        return;
    }

    let (path, query_str) = full_path.split_once('?').unwrap_or((full_path, ""));
    let params = parse_query(query_str);

    match path {
        "/api/yt/home" => {
            let tracks = yt_search_tracks("Top Global Hits 2026", 12, None, true).await;
            write_json(&mut stream, "200 OK", &json!({ "tracks": tracks })).await;
        }
        "/api/yt/search" => {
            let q = params.get("q").map(|s| s.as_str()).unwrap_or("");
            if q.trim().is_empty() {
                write_json(&mut stream, "200 OK", &json!({ "tracks": [] })).await;
                return;
            }
            let tracks = yt_search_tracks(&format!("{q} song"), 10, None, false).await;
            write_json(&mut stream, "200 OK", &json!({ "tracks": tracks })).await;
        }
        "/api/yt/discover" => {
            let genres_raw = params.get("genres").cloned().unwrap_or_default();
            let mut seen = HashSet::new();
            let mut all_tracks = Vec::new();
            let seeds: Vec<(String, String)> = genres_raw
                .split(',')
                .map(|g| g.trim().to_lowercase())
                .filter(|g| !g.is_empty())
                .take(3)
                .map(|g| {
                    let q = match g.as_str() {
                        "pop" => "Top Global Pop Hits 2026",
                        "hiphop" => "Hip Hop Rap Trending Songs",
                        "malayalam" => "Malayalam Hit Songs",
                        "desi" => "Bollywood Hindi Trending Songs",
                        "lofi" => "Lofi Chill Beats Study",
                        "electronic" => "Electronic Synthwave House Music",
                        "rnb" => "R&B Soul Smooth Vibes",
                        "rock" => "Alternative Indie Rock Songs",
                        "acoustic" => "Acoustic Unplugged Indie Songs",
                        "phonk" => "Phonk Gym Workout Bass Music",
                        _ => "Top Global Hits 2026",
                    };
                    (g, q.to_string())
                })
                .collect();

            let active_seeds = if seeds.is_empty() {
                vec![("pop".to_string(), "Top Global Hits 2026".to_string())]
            } else {
                seeds
            };

            for (tag, q) in active_seeds {
                let batch = yt_search_tracks(&q, 6, Some(&tag), true).await;
                for t in batch {
                    if let Some(id) = t.get("id").and_then(|x| x.as_str()) {
                        if seen.insert(id.to_string()) {
                            all_tracks.push(t);
                        }
                    }
                }
            }
            write_json(&mut stream, "200 OK", &json!({ "tracks": all_tracks })).await;
        }
        "/api/yt/related" => {
            let title = params.get("title").cloned().unwrap_or_default();
            let artist = params.get("artist").cloned().unwrap_or_default();
            let q = format!("{artist} {title} mix").trim().to_string();
            let tracks = yt_search_tracks(&q, 10, None, true).await;
            write_json(&mut stream, "200 OK", &json!({ "tracks": tracks })).await;
        }
        "/api/yt/resolve" => {
            let artist = params.get("artist").cloned().unwrap_or_default();
            let title = params.get("title").cloned().unwrap_or_default();
            let q = format!("{title} {artist} official audio");
            let tracks = yt_search_tracks(&q, 5, None, true).await;
            if let Some(first) = tracks.first() {
                let vid = first["id"].as_str().unwrap_or("").trim_start_matches("yt-");
                write_json(
                    &mut stream,
                    "200 OK",
                    &json!({
                        "videoId": vid,
                        "streamUrl": format!("/api/yt/stream?id={vid}"),
                        "title": first["title"],
                        "score": 120
                    }),
                )
                .await;
            } else {
                write_json(&mut stream, "404 Not Found", &json!({ "error": "Not found" })).await;
            }
        }
        "/api/yt/resolve-video" => {
            let artist = params.get("artist").cloned().unwrap_or_default();
            let title = params.get("title").cloned().unwrap_or_default();
            let q = format!("{title} {artist} official video song");
            let tracks = yt_search_tracks(&q, 5, None, true).await;
            if let Some(first) = tracks.first() {
                let vid = first["id"].as_str().unwrap_or("").trim_start_matches("yt-");
                write_json(
                    &mut stream,
                    "200 OK",
                    &json!({
                        "videoId": vid,
                        "title": first["title"],
                        "durationSec": first["durationSec"],
                        "score": 120
                    }),
                )
                .await;
            } else {
                write_json(&mut stream, "404 Not Found", &json!({ "error": "No video found" })).await;
            }
        }
        "/api/yt/cache/stats" => {
            let dir = cache_dir();
            let mut count = 0usize;
            let mut bytes = 0u64;
            if let Ok(entries) = std::fs::read_dir(&dir) {
                for e in entries.flatten() {
                    if let Ok(m) = e.path().metadata() {
                        if m.is_file() && e.path().extension().and_then(|x| x.to_str()) != Some("part") {
                            count += 1;
                            bytes += m.len();
                        }
                    }
                }
            }
            write_json(&mut stream, "200 OK", &json!({ "files": count, "bytes": bytes, "path": dir })).await;
        }
        "/api/yt/stream" => {
            let raw_id = params.get("id").map(|s| s.as_str()).unwrap_or("");
            let safe_id = sanitize_id(raw_id);
            if safe_id.is_empty() {
                let _ = stream.write_all(b"HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n").await;
                return;
            }
            let quality = params.get("quality").and_then(|q| q.parse::<u32>().ok());
            let starts_at_zero = range_header
                .as_deref()
                .map(|r| r.starts_with("bytes=0-"))
                .unwrap_or(true);

            if let Some(max_h) = quality {
                let vid_path = cache_dir().join(format!("{safe_id}_vid_{max_h}.mp4"));
                let fallback_720 = cache_dir().join(format!("{safe_id}_vid_720.mp4"));
                let stream_fmt = format!(
                    "best[height<={}][ext=mp4][acodec!=none][vcodec!=none]/best[ext=mp4]/best/18",
                    max_h.min(720)
                );
                let cache_fmt = if max_h > 720 {
                    format!(
                        "bestvideo[height<={max_h}][ext=mp4]+bestaudio[ext=m4a]/bestvideo[height<={max_h}]+bestaudio/best[height<={max_h}]/18"
                    )
                } else {
                    stream_fmt.clone()
                };
                if vid_path.exists() && vid_path.metadata().map(|m| m.len() > 0).unwrap_or(false) {
                    serve_file_with_range(&mut stream, &vid_path, "video/mp4", range_header.as_deref()).await;
                    return;
                }
                if max_h > 720
                    && fallback_720.exists()
                    && fallback_720.metadata().map(|m| m.len() > 0).unwrap_or(false)
                {
                    let bg_id = safe_id.clone();
                    let bg_fmt = cache_fmt.clone();
                    let bg_path = vid_path.clone();
                    tokio::spawn(async move {
                        let _ = download_to_disk(&bg_id, &bg_fmt, &bg_path).await;
                    });
                    serve_file_with_range(&mut stream, &fallback_720, "video/mp4", range_header.as_deref()).await;
                    return;
                }
                if starts_at_zero {
                    // Kick off background cache for seeks / 1080p upgrade while streaming fMP4 immediately
                    let bg_id = safe_id.clone();
                    let bg_fmt = cache_fmt.clone();
                    let bg_path = vid_path.clone();
                    tokio::spawn(async move {
                        let _ = download_to_disk(&bg_id, &bg_fmt, &bg_path).await;
                    });
                    stream_fast_start_video(&mut stream, &safe_id, &stream_fmt).await;
                    return;
                }
                if download_to_disk(&safe_id, &cache_fmt, &vid_path).await {
                    serve_file_with_range(&mut stream, &vid_path, "video/mp4", range_header.as_deref()).await;
                    return;
                }
            } else {
                let fmt = "bestaudio[ext=webm]/bestaudio[ext=m4a]/bestaudio";
                if let Some(cached) = find_cached_audio(&safe_id) {
                    let mime = mime_from_ext(&cached);
                    serve_file_with_range(&mut stream, &cached, mime, range_header.as_deref()).await;
                    return;
                }
                if starts_at_zero {
                    let bg_id = safe_id.clone();
                    let bg_path = cache_dir().join(format!("{safe_id}.webm"));
                    tokio::spawn(async move {
                        let _ = download_to_disk(&bg_id, fmt, &bg_path).await;
                    });
                    stream_yt_dlp_stdout(&mut stream, &safe_id, fmt, "audio/webm").await;
                    return;
                }
                let audio_path = cache_dir().join(format!("{safe_id}.webm"));
                if download_to_disk(&safe_id, fmt, &audio_path).await {
                    serve_file_with_range(&mut stream, &audio_path, "audio/webm", range_header.as_deref()).await;
                    return;
                }
            }
            let _ = stream.write_all(b"HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n").await;
        }
        _ => {
            let _ = stream.write_all(b"HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n").await;
        }
    }
}

async fn download_to_disk(safe_id: &str, format: &str, out_path: &PathBuf) -> bool {
    if out_path.exists() && out_path.metadata().map(|m| m.len() > 0).unwrap_or(false) {
        return true;
    }
    let key = out_path.to_string_lossy().to_string();
    {
        let Ok(mut set) = in_flight_set().lock() else {
            return false;
        };
        if set.contains(&key) {
            return false;
        }
        set.insert(key.clone());
    }
    let part_path = out_path.with_extension("part");
    let _ = tokio::fs::remove_file(&part_path).await;

    let mut cmd = yt_dlp_async_command();
    cmd.args([
        "--js-runtimes",
        "node",
        "-N",
        "8",
        "-f",
        format,
        "--no-playlist",
        "-o",
        &part_path.to_string_lossy(),
        &format!("https://www.youtube.com/watch?v={safe_id}"),
    ])
    .stdout(Stdio::null())
    .stderr(Stdio::null());

    let res = match cmd.status().await {
        Ok(st)
            if st.success()
                && part_path.exists()
                && part_path.metadata().map(|m| m.len() > 0).unwrap_or(false) =>
        {
            if tokio::fs::rename(&part_path, out_path).await.is_ok() {
                prune_cache_if_needed().await;
                true
            } else {
                false
            }
        }
        _ => {
            let _ = tokio::fs::remove_file(&part_path).await;
            false
        }
    };
    if let Ok(mut set) = in_flight_set().lock() {
        set.remove(&key);
    }
    res
}

async fn prune_cache_if_needed() {
    let dir = cache_dir();
    let Ok(mut entries) = std::fs::read_dir(&dir) else {
        return;
    };
    let mut files: Vec<(std::time::SystemTime, u64, PathBuf)> = Vec::new();
    let mut total_bytes: u64 = 0;
    for entry in entries.by_ref().flatten() {
        let p = entry.path();
        if p.extension().and_then(|e| e.to_str()) == Some("part") {
            continue;
        }
        if let Ok(meta) = p.metadata() {
            if meta.is_file() {
                let sz = meta.len();
                let mtime = meta.modified().unwrap_or(std::time::UNIX_EPOCH);
                total_bytes += sz;
                files.push((mtime, sz, p));
            }
        }
    }
    if files.len() <= 24 && total_bytes <= 500 * 1024 * 1024 {
        return;
    }
    files.sort_by_key(|(mtime, _, _)| *mtime);
    for (_, sz, p) in files {
        if total_bytes <= 350 * 1024 * 1024 {
            break;
        }
        if tokio::fs::remove_file(&p).await.is_ok() {
            total_bytes = total_bytes.saturating_sub(sz);
        }
    }
}

async fn stream_yt_dlp_stdout(
    stream: &mut TcpStream,
    safe_id: &str,
    format: &str,
    content_type: &str,
) {
    let mut cmd = yt_dlp_async_command();
    cmd.args([
        "--js-runtimes",
        "node",
        "-f",
        format,
        "--no-playlist",
        "-o",
        "-",
        &format!("https://www.youtube.com/watch?v={safe_id}"),
    ])
    .stdout(Stdio::piped())
    .stderr(Stdio::null());

    let Ok(mut child) = cmd.spawn() else {
        let _ = stream.write_all(b"HTTP/1.1 500 Internal Server Error\r\nConnection: close\r\n\r\n").await;
        return;
    };
    let Some(mut stdout) = child.stdout.take() else {
        let _ = child.kill().await;
        return;
    };

    let header = format!(
        "HTTP/1.1 200 OK\r\n\
         Content-Type: {content_type}\r\n\
         Access-Control-Allow-Origin: *\r\n\
         Connection: close\r\n\r\n"
    );
    if stream.write_all(header.as_bytes()).await.is_err() {
        let _ = child.kill().await;
        return;
    }

    let mut buf = vec![0u8; 32 * 1024];
    loop {
        match stdout.read(&mut buf).await {
            Ok(0) | Err(_) => break,
            Ok(n) => {
                if stream.write_all(&buf[..n]).await.is_err() {
                    break;
                }
            }
        }
    }
    let _ = child.kill().await;
}

async fn stream_fast_start_video(stream: &mut TcpStream, safe_id: &str, format: &str) {
    let mut ff_cmd = tokio::process::Command::new("ffmpeg");
    #[cfg(target_os = "windows")]
    ff_cmd.creation_flags(0x0800_0000);
    ff_cmd
        .args([
            "-loglevel",
            "error",
            "-i",
            "pipe:0",
            "-c",
            "copy",
            "-f",
            "mp4",
            "-movflags",
            "frag_keyframe+empty_moov+default_base_moof",
            "pipe:1",
        ])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());

    let Ok(mut ff_child) = ff_cmd.spawn() else {
        stream_yt_dlp_stdout(stream, safe_id, format, "video/mp4").await;
        return;
    };

    let mut yt_cmd = yt_dlp_async_command();
    yt_cmd
        .args([
            "--js-runtimes",
            "node",
            "-f",
            format,
            "--no-playlist",
            "-o",
            "-",
            &format!("https://www.youtube.com/watch?v={safe_id}"),
        ])
        .stdout(Stdio::piped())
        .stderr(Stdio::null());

    let Ok(mut yt_child) = yt_cmd.spawn() else {
        let _ = ff_child.kill().await;
        let _ = stream
            .write_all(b"HTTP/1.1 500 Internal Server Error\r\nConnection: close\r\n\r\n")
            .await;
        return;
    };

    let (Some(mut yt_out), Some(mut ff_in), Some(mut ff_out)) = (
        yt_child.stdout.take(),
        ff_child.stdin.take(),
        ff_child.stdout.take(),
    ) else {
        let _ = yt_child.kill().await;
        let _ = ff_child.kill().await;
        return;
    };

    let header = "HTTP/1.1 200 OK\r\n\
         Content-Type: video/mp4\r\n\
         Access-Control-Allow-Origin: *\r\n\
         Cache-Control: no-store\r\n\
         Connection: close\r\n\r\n";
    if stream.write_all(header.as_bytes()).await.is_err() {
        let _ = yt_child.kill().await;
        let _ = ff_child.kill().await;
        return;
    }

    let pump = tokio::spawn(async move {
        let _ = tokio::io::copy(&mut yt_out, &mut ff_in).await;
    });

    let mut buf = vec![0u8; 32 * 1024];
    loop {
        match ff_out.read(&mut buf).await {
            Ok(0) | Err(_) => break,
            Ok(n) => {
                if stream.write_all(&buf[..n]).await.is_err() {
                    break;
                }
            }
        }
    }

    pump.abort();
    let _ = yt_child.kill().await;
    let _ = ff_child.kill().await;
}

pub async fn start_media_server() -> u16 {
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .expect("Failed to bind local media server");
    let port = listener.local_addr().map(|a| a.port()).unwrap_or(4383);
    tokio::spawn(async move {
        loop {
            if let Ok((stream, _)) = listener.accept().await {
                tokio::spawn(handle_connection(stream));
            }
        }
    });
    port
}
