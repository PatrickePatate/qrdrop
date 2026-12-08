use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

pub async fn create() -> Page {
    inertia::render("Send", props! {})
}

pub async fn show(Params(room): Params<String>) -> Page {
    inertia::render("Receive", props! { room })
}
