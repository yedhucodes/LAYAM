use laravel::prelude::*;
use std::process::ExitCode;

mod http;
mod models;
mod routes;

fn main() -> ExitCode {
    Application::configure()
        .with_routing(|routing, _| {
            routing.api(routes::api::api);
        })
        .run()
}
