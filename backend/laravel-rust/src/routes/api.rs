use crate::http::handlers::{auth, lyrics, sync, youtube};
use laravel::prelude::*;

pub fn api(route: &mut Router) {
    route.get("/health", async || {
        serde_json::json!({
            "status": "ok",
            "service": "layam-laravel-rust"
        })
    });

    route.post("/auth/register", auth::register);
    route.post("/auth/login", auth::login);
    route.get("/auth/me", auth::me);

    route.get("/lyrics", lyrics::show);
    route.get("/yt/resolve", youtube::resolve);
    route.get("/releases/latest", sync::latest_release);

    route.get("/sync/library", sync::get_library);
    route.put("/sync/playlists", sync::upsert_playlist);
    route.put("/sync/eq-profiles", sync::upsert_eq_profile);
    route.put("/sync/video-progress", sync::upsert_video_progress);
}
