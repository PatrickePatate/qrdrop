use std::net::UdpSocket;

use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::config::services::Turn;

pub async fn create() -> Page {
    inertia::render("Send", props! { iceServers => ice_servers(), lanIp => lan_ip() })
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

// Connecting a UDP socket sends nothing; it only asks the OS which interface routes outward...
fn lan_ip() -> Option<String> {
    let socket = UdpSocket::bind("0.0.0.0:0").ok()?;
    socket.connect("8.8.8.8:80").ok()?;

    Some(socket.local_addr().ok()?.ip().to_string())
}
