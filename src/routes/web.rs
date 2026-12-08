use laravel::http::middleware::PreventRequestForgery;
use laravel::prelude::*;

use crate::http::handlers::rooms;

pub fn routes(route: &mut Router) {
    route.get("/", rooms::create);
    route.get("/r/{room}", rooms::show);

    route
        .fallback(async || laravel::abort(404))
        .without_middleware::<PreventRequestForgery>();
}
