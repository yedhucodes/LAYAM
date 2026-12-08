use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
pub struct SyncedPlaylist {
    pub external_id: String,
    pub name: String,
    pub source: String,
    pub tracks_json: serde_json::Value,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct EqProfile {
    pub preset_name: String,
    pub bands_db: Vec<f32>,
    pub crossfade_sec: u8,
}
