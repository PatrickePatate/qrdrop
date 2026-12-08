use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::config::services::Turn;
use crate::support::network::lan_ip;

pub async fn create() -> Page {
    let app_url = laravel::config().app.url.clone();

    inertia::render(
        "Send",
        props! { iceServers => ice_servers(), lanIp => lan_ip().map(|ip| ip.to_string()), appUrl => app_url },
    )
}

pub async fn show(Params(room): Params<String>) -> Page {
    inertia::render("Receive", props! { room, iceServers => ice_servers() })
}

fn ice_servers() -> Vec<Value> {
    let config = laravel::config();
    let turn = config.section::<Turn>();
    let mut servers = vec![json!({ "urls": "stun:stun.l.google.com:19302" })];

    if let Some(url) = &turn.url {
        servers.push(json!({ "urls": url, "username": turn.username, "credential": turn.credential }));
    }

    servers
}
