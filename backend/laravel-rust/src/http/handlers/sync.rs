use laravel::prelude::*;
use serde::Serialize;

#[derive(Serialize)]
pub struct ReleaseManifest {
    pub version: &'static str,
    pub notes: &'static str,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpsertPlaylistInput {
    #[validate(required, max_length(120))]
    pub external_id: String,
    #[validate(required, max_length(180))]
    pub name: String,
    #[validate(required)]
    pub source: String,
    pub tracks_json: serde_json::Value,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpsertEqProfileInput {
    #[validate(required, max_length(80))]
    pub preset_name: String,
    pub bands_db: Vec<f32>,
    pub crossfade_sec: u8,
}

pub async fn latest_release() -> laravel::Result<Json<ReleaseManifest>> {
    Ok(Json(ReleaseManifest {
        version: "0.1.0",
        notes: "Initial GLARVA.ly Windows Lossless Liquid Glass release",
    }))
}

pub async fn get_library(_request: Request) -> laravel::Result<Json<serde_json::Value>> {
    Ok(Json(serde_json::json!({
        "playlists": [],
        "eqProfiles": []
    })))
}

pub async fn upsert_playlist(request: Request) -> laravel::Result<Json<serde_json::Value>> {
    let input = request.parse::<UpsertPlaylistInput>()?;
    Ok(Json(serde_json::json!({
        "status": "synced",
        "external_id": input.external_id,
        "name": input.name
    })))
}

pub async fn upsert_eq_profile(request: Request) -> laravel::Result<Json<serde_json::Value>> {
    let input = request.parse::<UpsertEqProfileInput>()?;
    Ok(Json(serde_json::json!({
        "status": "saved",
        "preset_name": input.preset_name
    })))
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpsertVideoProgressInput {
    #[validate(required, max_length(120))]
    pub video_id: String,
    pub resume_sec: u64,
    pub ambient_enabled: bool,
    pub ambient_intensity: f32,
}

pub async fn upsert_video_progress(request: Request) -> laravel::Result<Json<serde_json::Value>> {
    let input = request.parse::<UpsertVideoProgressInput>()?;
    Ok(Json(serde_json::json!({
        "status": "saved",
        "video_id": input.video_id,
        "resume_sec": input.resume_sec
    })))
}
