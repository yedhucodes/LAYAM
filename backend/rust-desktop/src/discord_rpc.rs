use discord_rich_presence::{activity, DiscordIpc, DiscordIpcClient};
use serde::Deserialize;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscordPresencePayload {
    pub client_id: String,
    pub details: String,
    pub state: String,
    pub activity_type: String,
    pub large_image: String,
    pub large_text: String,
    pub small_image: String,
    pub small_text: String,
    pub start_ts: Option<i64>,
    pub end_ts: Option<i64>,
    pub button_label: Option<String>,
    pub button_url: Option<String>,
}

pub struct DiscordRpcManager {
    client: Option<DiscordIpcClient>,
    active_client_id: String,
}

impl DiscordRpcManager {
    pub fn new() -> Self {
        Self {
            client: None,
            active_client_id: String::new(),
        }
    }

    fn ensure_connected(&mut self, client_id: &str) -> Result<&mut DiscordIpcClient, String> {
        if self.client.is_none() || self.active_client_id != client_id {
            if let Some(mut old) = self.client.take() {
                let _ = old.close();
            }
            let mut next = DiscordIpcClient::new(client_id).map_err(|e| e.to_string())?;
            next.connect().map_err(|e| e.to_string())?;
            self.active_client_id = client_id.to_string();
            self.client = Some(next);
        }
        self.client
            .as_mut()
            .ok_or_else(|| "Discord IPC client not initialized".to_string())
    }

    pub fn update(&mut self, payload: DiscordPresencePayload) -> Result<(), String> {
        let client = self.ensure_connected(&payload.client_id)?;
        let kind = if payload.activity_type == "watching" {
            activity::ActivityType::Watching
        } else {
            activity::ActivityType::Listening
        };

        let mut act = activity::Activity::new()
            .activity_type(kind)
            .details(&payload.details)
            .state(&payload.state)
            .assets(
                activity::Assets::new()
                    .large_image(&payload.large_image)
                    .large_text(&payload.large_text)
                    .small_image(&payload.small_image)
                    .small_text(&payload.small_text),
            );

        if let (Some(start), Some(end)) = (payload.start_ts, payload.end_ts) {
            act = act.timestamps(activity::Timestamps::new().start(start).end(end));
        }

        if let (Some(lbl), Some(url)) = (payload.button_label.as_deref(), payload.button_url.as_deref()) {
            if !lbl.is_empty() && !url.is_empty() {
                act = act.buttons(vec![activity::Button::new(lbl, url)]);
            }
        }

        if let Err(err) = client.set_activity(act) {
            self.client = None;
            return Err(err.to_string());
        }
        Ok(())
    }

    pub fn clear(&mut self) -> Result<(), String> {
        if let Some(client) = self.client.as_mut() {
            client.clear_activity().map_err(|e| e.to_string())?;
        }
        Ok(())
    }
}
