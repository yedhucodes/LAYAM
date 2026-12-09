pub mod audio;
pub mod discord_rpc;
pub mod library;
pub mod media_server;
pub mod spotify;
pub mod youtube;

use audio::engine::AudioEngine;
use discord_rpc::{DiscordPresencePayload, DiscordRpcManager};
use library::ScannedTrack;
use std::sync::Mutex;
use tauri::{AppHandle, State};

pub struct AppState {
    pub audio: Mutex<AudioEngine>,
    pub discord_rpc: Mutex<DiscordRpcManager>,
    pub media_port: u16,
}

#[tauri::command]
fn play_track(
    app: AppHandle,
    state: State<'_, AppState>,
    source: String,
    uri: String,
    wasapi_exclusive: bool,
) -> Result<(), String> {
    if source == "local" {
        let engine = state.audio.lock().map_err(|e| e.to_string())?;
        engine
            .play_file(app, uri, wasapi_exclusive)
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn set_paused(state: State<'_, AppState>, paused: bool) -> Result<(), String> {
    let engine = state.audio.lock().map_err(|e| e.to_string())?;
    engine.set_paused(paused);
    Ok(())
}

#[tauri::command]
fn set_volume(state: State<'_, AppState>, volume: f32) -> Result<(), String> {
    let engine = state.audio.lock().map_err(|e| e.to_string())?;
    engine.set_volume(volume);
    Ok(())
}

#[tauri::command]
fn seek_track(state: State<'_, AppState>, position_sec: f64) -> Result<(), String> {
    let engine = state.audio.lock().map_err(|e| e.to_string())?;
    engine.seek_seconds(position_sec);
    Ok(())
}

#[tauri::command]
fn set_eq_bands(
    state: State<'_, AppState>,
    enabled: bool,
    gains_db: Vec<f32>,
) -> Result<(), String> {
    let mut arr = [0.0f32; 10];
    for (i, v) in gains_db.iter().take(10).enumerate() {
        arr[i] = *v;
    }
    let engine = state.audio.lock().map_err(|e| e.to_string())?;
    engine.set_eq(enabled, arr);
    Ok(())
}

#[tauri::command]
fn scan_lossless_folder(folder_path: String) -> Vec<ScannedTrack> {
    library::scan_folder(&folder_path)
}

#[tauri::command]
fn search_youtube_adfree(query: String) -> Result<Vec<ScannedTrack>, String> {
    youtube::search_adfree_audio(&query, 6).map_err(|e| e.to_string())
}

#[tauri::command]
fn search_youtube_video_adfree(query: String) -> Result<Vec<ScannedTrack>, String> {
    youtube::search_adfree_video(&query, 6).map_err(|e| e.to_string())
}

#[tauri::command]
fn resolve_spotify_to_yt(
    artist: String,
    title: String,
    duration_sec: u64,
) -> Result<youtube::ResolvedYtRoute, String> {
    youtube::resolve_spotify_to_yt(&artist, &title, duration_sec).map_err(|e| e.to_string())
}

#[tauri::command]
fn discord_rpc_update(
    state: State<'_, AppState>,
    payload: DiscordPresencePayload,
) -> Result<(), String> {
    let mut rpc = state.discord_rpc.lock().map_err(|e| e.to_string())?;
    rpc.update(payload)
}

#[tauri::command]
fn discord_rpc_clear(state: State<'_, AppState>) -> Result<(), String> {
    let mut rpc = state.discord_rpc.lock().map_err(|e| e.to_string())?;
    rpc.clear()
}

#[tauri::command]
fn get_local_stream_base(state: State<'_, AppState>) -> String {
    format!("http://127.0.0.1:{}", state.media_port)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let cache_dir = std::env::temp_dir().join("glarva-audio-cache");
    let _ = std::fs::create_dir_all(&cache_dir);
    let media_port = tauri::async_runtime::block_on(media_server::start_media_server());

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_store::Builder::new().build())
        .manage(AppState {
            audio: Mutex::new(AudioEngine::new()),
            discord_rpc: Mutex::new(DiscordRpcManager::new()),
            media_port,
        })
        .invoke_handler(tauri::generate_handler![
            play_track,
            set_paused,
            set_volume,
            seek_track,
            set_eq_bands,
            scan_lossless_folder,
            search_youtube_adfree,
            search_youtube_video_adfree,
            resolve_spotify_to_yt,
            discord_rpc_update,
            discord_rpc_clear,
            get_local_stream_base
        ])
        .build(tauri::generate_context!())
        .expect("error while building GLARVA.ly desktop")
        .run(move |_, event| {
            if let tauri::RunEvent::Exit = event {
                let _ = std::fs::remove_dir_all(&cache_dir);
            }
        });
}
