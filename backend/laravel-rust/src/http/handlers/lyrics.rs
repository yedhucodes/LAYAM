use laravel::prelude::*;
use serde::Deserialize;

#[derive(Deserialize)]
pub struct LyricsQuery {
    pub artist: String,
    pub title: String,
}

pub async fn show(request: Request) -> laravel::Result<Json<serde_json::Value>> {
    let query = request.query::<LyricsQuery>()?;
    let client = reqwest::Client::new();

    let resp = client
        .get("https://lrclib.net/api/get")
        .query(&[("artist_name", &query.artist), ("track_name", &query.title)])
        .send()
        .await;

    let payload = match resp {
        Ok(r) if r.status().is_success() => {
            r.json::<serde_json::Value>().await.unwrap_or_default()
        }
        _ => serde_json::json!({ "syncedLyrics": null, "plainLyrics": null }),
    };

    Ok(Json(serde_json::json!({
        "artist": query.artist,
        "title": query.title,
        "syncedLyrics": payload.get("syncedLyrics").cloned().unwrap_or(serde_json::Value::Null),
        "plainLyrics": payload.get("plainLyrics").cloned().unwrap_or(serde_json::Value::Null),
    })))
}
