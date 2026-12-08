use laravel::prelude::*;
use serde_json::json;

use crate::http::handlers::room_signals;

pub fn routes(route: &mut Router) {
    route.get("/version", async || Json(json!({ "laravel": laravel::VERSION })));

    route.get("/rooms/{room}/{kind}", room_signals::show);
    route.put("/rooms/{room}/{kind}", room_signals::store);

    route.fallback(async || laravel::abort(404));
}
