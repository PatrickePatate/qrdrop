use laravel::http::middleware::Throttle;
use laravel::prelude::*;
use serde_json::json;

use crate::http::handlers::room_signals;

pub fn routes(route: &mut Router) {
    route.get("/version", async || Json(json!({ "laravel": laravel::VERSION })));

    route
        .get("/rooms/{room}/{kind}", room_signals::show)
        .middleware(Throttle::per_minute(150).bucket("signal-reads"));
    route
        .put("/rooms/{room}/{kind}", room_signals::store)
        .middleware(Throttle::per_minute(20).bucket("signal-writes"));

    route.fallback(async || laravel::abort(404));
}
