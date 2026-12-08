use laravel::cache;
use laravel::prelude::*;
use laravel::validation::ValidRequest;
use serde::{Deserialize, Serialize};

use crate::support::network::reachable_lan_ip;

#[laravel::input]
#[validate(anyone)]
pub struct NewSignal {
    #[validate(required, max_length(20000))]
    pub sdp: String,
}

#[derive(Serialize, Deserialize)]
pub struct Signal {
    sdp: String,
    ip: Option<String>,
}

/// Each signal can be read once, so a room link stops working as soon as the peers pair...
pub async fn show(Params((room, kind)): Params<(String, String)>) -> laravel::Result<Json<Signal>> {
    let signal: Signal = cache::pull(&key(&room, &kind)?).await?.or_abort(404)?;

    Ok(Json(signal))
}

/// The first signal written wins, so nobody can swap a peer's offer or answer after the fact...
pub async fn store(
    Params((room, kind)): Params<(String, String)>,
    input: ValidRequest<NewSignal>,
) -> laravel::Result<Json<serde_json::Value>> {
    let (input, request) = input.into_parts();
    let signal = Signal {
        sdp: input.sdp,
        ip: reachable_lan_ip(request.ip()).map(|ip| ip.to_string()),
    };

    let is_stored = cache::add(&key(&room, &kind)?, signal, 10.minutes()).await?;
    laravel::abort_unless(is_stored, 409)?;

    Ok(Json(serde_json::json!({ "ok": true })))
}

fn key(room: &str, kind: &str) -> laravel::Result<String> {
    let is_valid_room = (16..=64).contains(&room.len()) && room.bytes().all(|b| b.is_ascii_hexdigit());

    laravel::abort_unless(is_valid_room && matches!(kind, "offer" | "answer"), 404)?;

    Ok(format!("room:{room}:{kind}"))
}
