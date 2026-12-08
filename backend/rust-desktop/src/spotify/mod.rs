use anyhow::Result;
use reqwest::Client;
use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
pub struct SpotifyDeviceDto {
    pub id: String,
    pub name: String,
    #[serde(rename = "type")]
    pub device_type: String,
    pub is_active: bool,
    pub volume_percent: Option<u8>,
}

#[derive(Debug, Deserialize)]
struct DevicesResponse {
    devices: Vec<SpotifyDeviceDto>,
}

pub struct SpotifyService {
    http: Client,
}

impl SpotifyService {
    pub fn new() -> Self {
        Self {
            http: Client::new(),
        }
    }

    pub fn build_pkce_authorize_url(
        client_id: &str,
        redirect_uri: &str,
        code_challenge: &str,
    ) -> String {
        let scopes = [
            "user-read-private",
            "user-read-email",
            "user-library-read",
            "user-library-modify",
            "playlist-read-private",
            "playlist-modify-public",
            "playlist-modify-private",
            "user-read-playback-state",
            "user-modify-playback-state",
            "streaming",
        ]
        .join("%20");

        format!(
            "https://accounts.spotify.com/authorize?response_type=code&client_id={}&scope={}&redirect_uri={}&code_challenge_method=S256&code_challenge={}",
            client_id, scopes, redirect_uri, code_challenge
        )
    }

    pub async fn list_connect_devices(&self, access_token: &str) -> Result<Vec<SpotifyDeviceDto>> {
        let resp: DevicesResponse = self
            .http
            .get("https://api.spotify.com/v1/me/player/devices")
            .bearer_auth(access_token)
            .send()
            .await?
            .error_for_status()?
            .json()
            .await?;
        Ok(resp.devices)
    }
}
