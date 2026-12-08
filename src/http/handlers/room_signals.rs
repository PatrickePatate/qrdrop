use laravel::cache;
use laravel::prelude::*;
use serde_json::{Value, json};

#[laravel::input]
#[validate(anyone)]
pub struct Signal {
    #[validate(required, max_length(20000))]
    pub sdp: String,
}

pub async fn show(Params((room, kind)): Params<(String, String)>) -> laravel::Result<Json<Value>> {
    let sdp: String = cache::get(&key(&room, &kind)?).await?.or_abort(404)?;

    Ok(Json(json!({ "sdp": sdp })))
}

pub async fn store(
    Params((room, kind)): Params<(String, String)>,
    Valid(signal): Valid<Signal>,
) -> laravel::Result<Json<Value>> {
    cache::put(&key(&room, &kind)?, signal.sdp, 10.minutes()).await?;

    Ok(Json(json!({ "ok": true })))
}

fn key(room: &str, kind: &str) -> laravel::Result<String> {
    let is_valid_room = (8..=64).contains(&room.len())
        && room.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-');

    laravel::abort_unless(is_valid_room && matches!(kind, "offer" | "answer"), 404)?;

    Ok(format!("room:{room}:{kind}"))
}
