use laravel::prelude::*;
use serde::{Deserialize, Serialize};

#[derive(Serialize)]
pub struct AuthUserDto {
    pub id: String,
    pub name: String,
    pub email: String,
}

#[derive(Serialize)]
pub struct AuthResponse {
    pub token: String,
    pub user: AuthUserDto,
}

#[laravel::input]
pub struct RegisterInput {
    #[validate(required, max_length(120))]
    pub name: String,
    #[validate(required, email, max_length(180))]
    pub email: String,
    #[validate(required, min_length(6))]
    pub password: String,
}

#[laravel::input]
pub struct LoginInput {
    #[validate(required, email)]
    pub email: String,
    #[validate(required)]
    pub password: String,
}

pub async fn register(request: Request) -> laravel::Result<Json<AuthResponse>> {
    let input = request.parse::<RegisterInput>()?;
    let id = format!("usr-{}", input.email.len());
    Ok(Json(AuthResponse {
        token: format!("layam-tok-{}", input.email),
        user: AuthUserDto {
            id,
            name: input.name,
            email: input.email,
        },
    }))
}

pub async fn login(request: Request) -> laravel::Result<Json<AuthResponse>> {
    let input = request.parse::<LoginInput>()?;
    let display = input.email.split('@').next().unwrap_or("Listener").to_string();
    Ok(Json(AuthResponse {
        token: format!("layam-tok-{}", input.email),
        user: AuthUserDto {
            id: format!("usr-{}", input.email.len()),
            name: display,
            email: input.email,
        },
    }))
}

pub async fn me(_request: Request) -> laravel::Result<Json<serde_json::Value>> {
    Ok(Json(serde_json::json!({
        "authenticated": true,
        "service": "layam-laravel-rust"
    })))
}
