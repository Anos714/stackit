import type { ProjectOptions } from "../types/index.ts";
import type { FileMap } from "../utils/fs.ts";
import { runScript } from "./common.ts";

/*
 * Rust Axum + SQLx stack: Next.js (App Router, TypeScript) client + Axum API.
 *
 *   - Axum 0.8 + Tokio + tower-http (CORS, tracing, security headers, body limit)
 *   - SQLx 0.8 Postgres pool (rustls — no OpenSSL system deps) + SQL migration
 *   - Argon2id + JWT HS256 access/refresh with atomic conditional revocation
 *   - Graceful shutdown, structured tracing logs, unified { detail } errors
 *   - cargo test integration suite (in-memory repo), multi-stage Dockerfile
 */

const DEV_JWT_SECRET = "dev-only-change-me-replace-before-production-32b";

function crateName(projectName: string): string {
  const cleaned = projectName.toLowerCase().replace(/[^a-z0-9_]/g, "_");
  return /^[a-z]/.test(cleaned) ? cleaned : `app_${cleaned}`;
}

export const AXUM_GITIGNORE_EXTRA = `# next.js
.next/
next-env.d.ts
*.tsbuildinfo

# rust
server/target/
`;

export function axumRootPackageJson(o: ProjectOptions): string {
  const pm = o.packageManager;
  return (
    JSON.stringify(
      {
        name: o.projectName,
        version: "0.1.0",
        private: true,
        type: "module",
        scripts: {
          dev: `concurrently "cd server && cargo run" "cd client && ${runScript(pm, "dev")}"`,
          "dev:api": "cd server && cargo run",
          "dev:client": `cd client && ${runScript(pm, "dev")}`,
          "db:up": "docker compose up -d",
          "db:down": "docker compose down",
          test: "cd server && cargo test",
          lint: "cd server && cargo clippy --all-targets",
          build: `cd server && cargo build --release && cd ../client && ${runScript(pm, "build")}`,
        },
        devDependencies: { concurrently: "^9.1.2" },
      },
      null,
      2,
    ) + "\n"
  );
}

export function axumFiles(o: ProjectOptions): FileMap {
  const crate = crateName(o.projectName);
  return {
    "server/Cargo.toml": `[package]
name = "${crate}"
version = "0.1.0"
edition = "2021"

[dependencies]
argon2 = "0.5"
async-trait = "0.1"
axum = "0.8"
chrono = { version = "0.4", features = ["serde"] }
dotenvy = "0.15"
jsonwebtoken = "9"
rand_core = { version = "0.6", features = ["getrandom"] }
serde = { version = "1", features = ["derive"] }
serde_json = "1"
sqlx = { version = "0.8", default-features = false, features = ["runtime-tokio", "postgres", "tls-rustls-ring-webpki", "chrono", "uuid", "macros"] }
tokio = { version = "1", features = ["rt-multi-thread", "macros", "signal"] }
tower-http = { version = "0.6", features = ["cors", "trace", "set-header", "limit"] }
tracing = "0.1"
tracing-subscriber = { version = "0.3", features = ["env-filter"] }
uuid = { version = "1", features = ["v4", "serde"] }

[dev-dependencies]
http-body-util = "0.1"
tower = { version = "0.5", features = ["util"] }
`,
    "server/migrations/0001_initial.sql": `CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(36) PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  full_name VARCHAR(80) NOT NULL,
  hashed_password VARCHAR(255) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  jti VARCHAR(64) NOT NULL UNIQUE,
  revoked BOOLEAN NOT NULL DEFAULT false,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_refresh_tokens_user_id ON refresh_tokens (user_id);
`,
    "server/src/config.rs": `use std::env;

pub const DEV_JWT_SECRET: &str = "${DEV_JWT_SECRET}";

#[derive(Clone, Debug)]
pub struct Config {
    pub environment: String,
    pub port: u16,
    pub client_url: String,
    pub database_url: String,
    pub auto_create_tables: bool,
    pub jwt_secret: String,
    pub access_token_minutes: i64,
    pub refresh_token_days: i64,
}

impl Config {
    pub fn from_env() -> Result<Self, String> {
        let _ = dotenvy::dotenv();

        let environment = env::var("ENVIRONMENT").unwrap_or_else(|_| "development".into());
        let port = env::var("PORT")
            .ok()
            .and_then(|v| v.parse::<u16>().ok())
            .unwrap_or(5000);
        let client_url = env::var("CLIENT_URL").unwrap_or_else(|_| "http://localhost:3000".into());
        let database_url = env::var("DATABASE_URL")
            .unwrap_or_else(|_| "postgres://postgres:postgres@localhost:5432/stackit".into());
        let auto_create_tables = env::var("AUTO_CREATE_TABLES")
            .map(|v| v.eq_ignore_ascii_case("true"))
            .unwrap_or(true);
        let jwt_secret = env::var("JWT_SECRET").unwrap_or_else(|_| DEV_JWT_SECRET.into());
        let access_token_minutes = env::var("ACCESS_TOKEN_EXPIRE_MINUTES")
            .ok()
            .and_then(|v| v.parse::<i64>().ok())
            .filter(|&v| v > 0)
            .unwrap_or(15);
        let refresh_token_days = env::var("REFRESH_TOKEN_EXPIRE_DAYS")
            .ok()
            .and_then(|v| v.parse::<i64>().ok())
            .filter(|&v| v > 0)
            .unwrap_or(7);

        let is_dev = matches!(
            environment.to_ascii_lowercase().as_str(),
            "development" | "dev" | "test" | "local"
        );
        if !is_dev {
            if jwt_secret == DEV_JWT_SECRET || jwt_secret.len() < 32 {
                return Err("Set a strong JWT_SECRET (>= 32 chars) outside development".into());
            }
            if auto_create_tables {
                return Err("Set AUTO_CREATE_TABLES=false outside development and run migrations".into());
            }
        }

        Ok(Self {
            environment,
            port,
            client_url,
            database_url,
            auto_create_tables,
            jwt_secret,
            access_token_minutes,
            refresh_token_days,
        })
    }
}
`,
    "server/src/error.rs": `use axum::{
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde_json::json;

#[derive(Debug)]
pub struct AppError {
    pub status: StatusCode,
    pub detail: String,
}

impl AppError {
    pub fn new(status: StatusCode, detail: impl Into<String>) -> Self {
        Self {
            status,
            detail: detail.into(),
        }
    }

    pub fn bad_request(detail: impl Into<String>) -> Self {
        Self::new(StatusCode::BAD_REQUEST, detail)
    }

    pub fn unauthorized(detail: impl Into<String>) -> Self {
        Self::new(StatusCode::UNAUTHORIZED, detail)
    }

    pub fn forbidden(detail: impl Into<String>) -> Self {
        Self::new(StatusCode::FORBIDDEN, detail)
    }

    pub fn conflict(detail: impl Into<String>) -> Self {
        Self::new(StatusCode::CONFLICT, detail)
    }

    pub fn internal(detail: impl Into<String>) -> Self {
        Self::new(StatusCode::INTERNAL_SERVER_ERROR, detail)
    }
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        (self.status, Json(json!({ "detail": self.detail }))).into_response()
    }
}
`,
    "server/src/security.rs": `use argon2::{
    password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use chrono::{Duration, Utc};
use jsonwebtoken::{decode, encode, Algorithm, DecodingKey, EncodingKey, Header, Validation};
use rand_core::OsRng;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum TokenType {
    Access,
    Refresh,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Claims {
    pub sub: String,
    #[serde(rename = "type")]
    pub token_type: TokenType,
    pub jti: String,
    pub iat: i64,
    pub exp: i64,
}

pub fn hash_password(password: &str) -> Result<String, String> {
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| e.to_string())
}

pub fn verify_password(password: &str, encoded: &str) -> bool {
    let Ok(parsed) = PasswordHash::new(encoded) else {
        return false;
    };
    Argon2::default()
        .verify_password(password.as_bytes(), &parsed)
        .is_ok()
}

pub fn sign_token(
    secret: &str,
    sub: &str,
    token_type: TokenType,
    ttl: Duration,
) -> Result<(String, String), String> {
    let jti = Uuid::new_v4().to_string();
    let now = Utc::now();
    let claims = Claims {
        sub: sub.to_string(),
        token_type,
        jti: jti.clone(),
        iat: now.timestamp(),
        exp: (now + ttl).timestamp(),
    };
    let token = encode(
        &Header::new(Algorithm::HS256),
        &claims,
        &EncodingKey::from_secret(secret.as_bytes()),
    )
    .map_err(|e| e.to_string())?;
    Ok((token, jti))
}

pub fn verify_token(secret: &str, token: &str, expected: TokenType) -> Result<Claims, String> {
    let mut validation = Validation::new(Algorithm::HS256);
    validation.validate_exp = true;
    let data = decode::<Claims>(
        token,
        &DecodingKey::from_secret(secret.as_bytes()),
        &validation,
    )
    .map_err(|_| "Invalid or expired token".to_string())?;
    if data.claims.token_type != expected {
        return Err("Unexpected token type".into());
    }
    Ok(data.claims)
}
`,
    "server/src/repository.rs": `use async_trait::async_trait;
use chrono::{DateTime, Utc};
use serde::Serialize;
use sqlx::{FromRow, PgPool};
use uuid::Uuid;

#[derive(Debug, Clone, FromRow)]
pub struct User {
    pub id: String,
    pub email: String,
    pub full_name: String,
    pub hashed_password: String,
    pub is_active: bool,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize)]
pub struct UserResponse {
    pub id: String,
    pub email: String,
    pub full_name: String,
    pub is_active: bool,
    pub created_at: DateTime<Utc>,
}

impl From<User> for UserResponse {
    fn from(u: User) -> Self {
        Self {
            id: u.id,
            email: u.email,
            full_name: u.full_name,
            is_active: u.is_active,
            created_at: u.created_at,
        }
    }
}

#[derive(Debug, Clone, FromRow)]
pub struct RefreshToken {
    pub id: String,
    pub user_id: String,
    pub jti: String,
    pub revoked: bool,
    pub expires_at: DateTime<Utc>,
}

#[derive(Debug)]
pub enum RepoError {
    NotFound,
    Duplicate,
    Internal(String),
}

#[async_trait]
pub trait AuthRepository: Send + Sync {
    async fn ping(&self) -> Result<(), RepoError>;
    async fn find_user_by_email(&self, email: &str) -> Result<Option<User>, RepoError>;
    async fn find_user_by_id(&self, id: &str) -> Result<Option<User>, RepoError>;
    async fn list_users(&self) -> Result<Vec<User>, RepoError>;
    async fn create_user(
        &self,
        email: &str,
        full_name: &str,
        hashed_password: &str,
    ) -> Result<User, RepoError>;
    async fn create_refresh_token(
        &self,
        user_id: &str,
        jti: &str,
        expires_at: DateTime<Utc>,
    ) -> Result<(), RepoError>;
    async fn find_refresh_token(&self, jti: &str) -> Result<Option<RefreshToken>, RepoError>;
    async fn revoke_refresh_token_if_active(&self, jti: &str) -> Result<bool, RepoError>;
}

#[derive(Clone)]
pub struct PostgresRepo {
    pool: PgPool,
}

impl PostgresRepo {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    pub async fn ensure_tables(&self) -> Result<(), sqlx::Error> {
        sqlx::query(
            r#"CREATE TABLE IF NOT EXISTS users (
                id VARCHAR(36) PRIMARY KEY,
                email VARCHAR(255) NOT NULL UNIQUE,
                full_name VARCHAR(80) NOT NULL,
                hashed_password VARCHAR(255) NOT NULL,
                is_active BOOLEAN NOT NULL DEFAULT true,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )"#,
        )
        .execute(&self.pool)
        .await?;
        sqlx::query(
            r#"CREATE TABLE IF NOT EXISTS refresh_tokens (
                id VARCHAR(36) PRIMARY KEY,
                user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                jti VARCHAR(64) NOT NULL UNIQUE,
                revoked BOOLEAN NOT NULL DEFAULT false,
                expires_at TIMESTAMPTZ NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )"#,
        )
        .execute(&self.pool)
        .await?;
        sqlx::query(
            "CREATE INDEX IF NOT EXISTS ix_refresh_tokens_user_id ON refresh_tokens (user_id)",
        )
        .execute(&self.pool)
        .await?;
        Ok(())
    }
}

fn map_pg_err(err: sqlx::Error) -> RepoError {
    if let sqlx::Error::Database(ref db_err) = err {
        if db_err.code().as_deref() == Some("23505") {
            return RepoError::Duplicate;
        }
    }
    RepoError::Internal(err.to_string())
}

#[async_trait]
impl AuthRepository for PostgresRepo {
    async fn ping(&self) -> Result<(), RepoError> {
        sqlx::query("SELECT 1")
            .execute(&self.pool)
            .await
            .map(|_| ())
            .map_err(map_pg_err)
    }

    async fn find_user_by_email(&self, email: &str) -> Result<Option<User>, RepoError> {
        sqlx::query_as::<_, User>(
            "SELECT id, email, full_name, hashed_password, is_active, created_at FROM users WHERE email = $1",
        )
        .bind(email)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_pg_err)
    }

    async fn find_user_by_id(&self, id: &str) -> Result<Option<User>, RepoError> {
        sqlx::query_as::<_, User>(
            "SELECT id, email, full_name, hashed_password, is_active, created_at FROM users WHERE id = $1",
        )
        .bind(id)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_pg_err)
    }

    async fn list_users(&self) -> Result<Vec<User>, RepoError> {
        sqlx::query_as::<_, User>(
            "SELECT id, email, full_name, hashed_password, is_active, created_at FROM users ORDER BY created_at DESC",
        )
        .fetch_all(&self.pool)
        .await
        .map_err(map_pg_err)
    }

    async fn create_user(
        &self,
        email: &str,
        full_name: &str,
        hashed_password: &str,
    ) -> Result<User, RepoError> {
        let id = Uuid::new_v4().to_string();
        sqlx::query_as::<_, User>(
            "INSERT INTO users (id, email, full_name, hashed_password, is_active) VALUES ($1, $2, $3, $4, true) RETURNING id, email, full_name, hashed_password, is_active, created_at",
        )
        .bind(id)
        .bind(email)
        .bind(full_name)
        .bind(hashed_password)
        .fetch_one(&self.pool)
        .await
        .map_err(map_pg_err)
    }

    async fn create_refresh_token(
        &self,
        user_id: &str,
        jti: &str,
        expires_at: DateTime<Utc>,
    ) -> Result<(), RepoError> {
        sqlx::query(
            "INSERT INTO refresh_tokens (id, user_id, jti, revoked, expires_at) VALUES ($1, $2, $3, false, $4)",
        )
        .bind(Uuid::new_v4().to_string())
        .bind(user_id)
        .bind(jti)
        .bind(expires_at)
        .execute(&self.pool)
        .await
        .map(|_| ())
        .map_err(map_pg_err)
    }

    async fn find_refresh_token(&self, jti: &str) -> Result<Option<RefreshToken>, RepoError> {
        sqlx::query_as::<_, RefreshToken>(
            "SELECT id, user_id, jti, revoked, expires_at FROM refresh_tokens WHERE jti = $1",
        )
        .bind(jti)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_pg_err)
    }

    async fn revoke_refresh_token_if_active(&self, jti: &str) -> Result<bool, RepoError> {
        let res = sqlx::query(
            "UPDATE refresh_tokens SET revoked = true WHERE jti = $1 AND revoked = false",
        )
        .bind(jti)
        .execute(&self.pool)
        .await
        .map_err(map_pg_err)?;
        Ok(res.rows_affected() == 1)
    }
}
`,
    "server/src/routes.rs": `use std::{sync::Arc, time::Instant};

use axum::{
    extract::State,
    http::{header, HeaderValue, Method, StatusCode},
    routing::{get, post},
    Json, Router,
};
use chrono::{Duration, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tower_http::{
    cors::CorsLayer,
    limit::RequestBodyLimitLayer,
    set_header::SetResponseHeaderLayer,
    trace::TraceLayer,
};

use crate::{
    config::Config,
    error::AppError,
    repository::{AuthRepository, RepoError, User, UserResponse},
    security::{self, TokenType},
};

#[derive(Clone)]
pub struct AppState {
    pub config: Config,
    pub repo: Arc<dyn AuthRepository>,
    pub started_at: Instant,
    pub project_name: String,
}

#[derive(Debug, Deserialize)]
struct SignupRequest {
    email: String,
    full_name: String,
    password: String,
}

#[derive(Debug, Deserialize)]
struct LoginRequest {
    email: String,
    password: String,
}

#[derive(Debug, Deserialize)]
struct RefreshRequest {
    refresh_token: String,
}

#[derive(Debug, Serialize)]
struct TokenPair {
    access_token: String,
    refresh_token: String,
    token_type: &'static str,
    expires_in: i64,
}

pub fn build_router(state: AppState) -> Router {
    let origin = state
        .config
        .client_url
        .parse::<HeaderValue>()
        .unwrap_or_else(|_| HeaderValue::from_static("http://localhost:3000"));

    let cors = CorsLayer::new()
        .allow_origin(origin)
        .allow_credentials(true)
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::PATCH,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers([header::AUTHORIZATION, header::CONTENT_TYPE, header::ACCEPT]);

    Router::new()
        .route("/", get(root))
        .route("/api/health", get(health))
        .route("/api/health/ready", get(ready))
        .route("/api/auth/signup", post(signup))
        .route("/api/auth/login", post(login))
        .route("/api/auth/refresh", post(refresh))
        .route("/api/auth/logout", post(logout))
        .route("/api/auth/me", get(me))
        .route("/api/users", get(list_users))
        .layer(RequestBodyLimitLayer::new(1024 * 1024))
        .layer(SetResponseHeaderLayer::overriding(
            header::X_CONTENT_TYPE_OPTIONS,
            HeaderValue::from_static("nosniff"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            header::X_FRAME_OPTIONS,
            HeaderValue::from_static("DENY"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            header::REFERRER_POLICY,
            HeaderValue::from_static("strict-origin-when-cross-origin"),
        ))
        .layer(cors)
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}

async fn root(State(state): State<AppState>) -> Json<Value> {
    Json(json!({ "name": state.project_name, "health": "/api/health" }))
}

async fn health(State(state): State<AppState>) -> Json<Value> {
    Json(json!({
        "status": "ok",
        "uptime": state.started_at.elapsed().as_secs_f64(),
    }))
}

async fn ready(State(state): State<AppState>) -> Result<Json<Value>, AppError> {
    state
        .repo
        .ping()
        .await
        .map_err(|_| AppError::new(StatusCode::SERVICE_UNAVAILABLE, "database unavailable"))?;
    Ok(Json(json!({ "status": "ready", "database": "ok" })))
}

fn valid_email(email: &str) -> bool {
    let mut parts = email.split('@');
    let (Some(local), Some(domain), None) = (parts.next(), parts.next(), parts.next()) else {
        return false;
    };
    !local.is_empty() && domain.contains('.') && !domain.starts_with('.') && !domain.ends_with('.')
}

async fn authenticate_header(
    state: &AppState,
    headers: &axum::http::HeaderMap,
) -> Result<User, AppError> {
    let auth = headers
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| AppError::unauthorized("Not authenticated"))?;
    let token = auth
        .strip_prefix("Bearer ")
        .ok_or_else(|| AppError::unauthorized("Not authenticated"))?;
    let claims = security::verify_token(&state.config.jwt_secret, token, TokenType::Access)
        .map_err(AppError::unauthorized)?;
    let user = state
        .repo
        .find_user_by_id(&claims.sub)
        .await
        .map_err(|_| AppError::internal("Internal server error"))?
        .filter(|u| u.is_active)
        .ok_or_else(|| AppError::unauthorized("User not found or inactive"))?;
    Ok(user)
}

async fn issue_tokens(state: &AppState, user: &User) -> Result<TokenPair, AppError> {
    let access_ttl = Duration::minutes(state.config.access_token_minutes);
    let refresh_ttl = Duration::days(state.config.refresh_token_days);
    let (access_token, _) =
        security::sign_token(&state.config.jwt_secret, &user.id, TokenType::Access, access_ttl)
            .map_err(|_| AppError::internal("Internal server error"))?;
    let (refresh_token, jti) = security::sign_token(
        &state.config.jwt_secret,
        &user.id,
        TokenType::Refresh,
        refresh_ttl,
    )
    .map_err(|_| AppError::internal("Internal server error"))?;
    state
        .repo
        .create_refresh_token(&user.id, &jti, Utc::now() + refresh_ttl)
        .await
        .map_err(|_| AppError::internal("Internal server error"))?;
    Ok(TokenPair {
        access_token,
        refresh_token,
        token_type: "bearer",
        expires_in: state.config.access_token_minutes * 60,
    })
}

async fn signup(
    State(state): State<AppState>,
    Json(input): Json<SignupRequest>,
) -> Result<(StatusCode, Json<UserResponse>), AppError> {
    let email = input.email.trim().to_ascii_lowercase();
    let full_name = input.full_name.trim();
    if !valid_email(&email) {
        return Err(AppError::bad_request("Valid email is required"));
    }
    if full_name.is_empty() || full_name.len() > 80 {
        return Err(AppError::bad_request("Full name must be 1–80 characters"));
    }
    if input.password.len() < 8 || input.password.len() > 128 {
        return Err(AppError::bad_request("Password must be 8–128 characters"));
    }
    let hashed =
        security::hash_password(&input.password).map_err(|_| AppError::internal("Internal server error"))?;
    let user = state
        .repo
        .create_user(&email, full_name, &hashed)
        .await
        .map_err(|err| match err {
            RepoError::Duplicate => AppError::conflict("Email already registered"),
            _ => AppError::internal("Internal server error"),
        })?;
    Ok((StatusCode::CREATED, Json(user.into())))
}

async fn login(
    State(state): State<AppState>,
    Json(input): Json<LoginRequest>,
) -> Result<Json<TokenPair>, AppError> {
    let email = input.email.trim().to_ascii_lowercase();
    let user = state
        .repo
        .find_user_by_email(&email)
        .await
        .map_err(|_| AppError::internal("Internal server error"))?;
    let Some(user) = user.filter(|u| security::verify_password(&input.password, &u.hashed_password))
    else {
        return Err(AppError::unauthorized("Incorrect email or password"));
    };
    if !user.is_active {
        return Err(AppError::forbidden("Inactive user"));
    }
    Ok(Json(issue_tokens(&state, &user).await?))
}

async fn refresh(
    State(state): State<AppState>,
    Json(input): Json<RefreshRequest>,
) -> Result<Json<TokenPair>, AppError> {
    let claims =
        security::verify_token(&state.config.jwt_secret, &input.refresh_token, TokenType::Refresh)
            .map_err(AppError::unauthorized)?;
    let stored = state
        .repo
        .find_refresh_token(&claims.jti)
        .await
        .map_err(|_| AppError::internal("Internal server error"))?
        .filter(|t| !t.revoked)
        .ok_or_else(|| AppError::unauthorized("Refresh token has been revoked"))?;
    if stored.expires_at <= Utc::now() {
        return Err(AppError::unauthorized("Refresh token has expired"));
    }
    let user = state
        .repo
        .find_user_by_id(&claims.sub)
        .await
        .map_err(|_| AppError::internal("Internal server error"))?
        .filter(|u| u.is_active)
        .ok_or_else(|| AppError::unauthorized("User not found or inactive"))?;
    let revoked = state
        .repo
        .revoke_refresh_token_if_active(&claims.jti)
        .await
        .map_err(|_| AppError::internal("Internal server error"))?;
    if !revoked {
        return Err(AppError::unauthorized("Refresh token has been revoked"));
    }
    Ok(Json(issue_tokens(&state, &user).await?))
}

async fn logout(
    State(state): State<AppState>,
    Json(input): Json<RefreshRequest>,
) -> Json<Value> {
    if let Ok(claims) =
        security::verify_token(&state.config.jwt_secret, &input.refresh_token, TokenType::Refresh)
    {
        let _ = state.repo.revoke_refresh_token_if_active(&claims.jti).await;
    }
    Json(json!({ "message": "Logged out" }))
}

async fn me(
    State(state): State<AppState>,
    headers: axum::http::HeaderMap,
) -> Result<Json<UserResponse>, AppError> {
    let user = authenticate_header(&state, &headers).await?;
    Ok(Json(user.into()))
}

async fn list_users(
    State(state): State<AppState>,
    headers: axum::http::HeaderMap,
) -> Result<Json<Vec<UserResponse>>, AppError> {
    let _ = authenticate_header(&state, &headers).await?;
    let users = state
        .repo
        .list_users()
        .await
        .map_err(|_| AppError::internal("Internal server error"))?;
    Ok(Json(users.into_iter().map(Into::into).collect()))
}
`,
    "server/src/lib.rs": `pub mod config;
pub mod error;
pub mod repository;
pub mod routes;
pub mod security;
`,
    "server/src/main.rs": `use std::{net::SocketAddr, sync::Arc, time::Instant};

use sqlx::postgres::PgPoolOptions;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

use ${crate}::{
    config::Config,
    repository::PostgresRepo,
    routes::{build_router, AppState},
};

#[tokio::main]
async fn main() {
    tracing_subscriber::registry()
        .with(tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()))
        .with(tracing_subscriber::fmt::layer())
        .init();

    let cfg = Config::from_env().unwrap_or_else(|e| {
        tracing::error!("invalid configuration: {e}");
        std::process::exit(1);
    });

    let pool = PgPoolOptions::new()
        .max_connections(10)
        .connect(&cfg.database_url)
        .await
        .unwrap_or_else(|e| {
            tracing::error!("database connection failed: {e}");
            std::process::exit(1);
        });

    let repo = PostgresRepo::new(pool);
    if cfg.auto_create_tables {
        repo.ensure_tables().await.unwrap_or_else(|e| {
            tracing::error!("schema bootstrap failed: {e}");
            std::process::exit(1);
        });
    }

    let addr = SocketAddr::from(([0, 0, 0, 0], cfg.port));
    let state = AppState {
        config: cfg,
        repo: Arc::new(repo),
        started_at: Instant::now(),
        project_name: "${o.projectName}".into(),
    };

    tracing::info!("API listening on http://localhost:{}", addr.port());
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("failed to bind TCP listener");
    axum::serve(listener, build_router(state))
        .with_graceful_shutdown(shutdown_signal())
        .await
        .expect("server error");
}

async fn shutdown_signal() {
    let ctrl_c = async {
        tokio::signal::ctrl_c()
            .await
            .expect("failed to install Ctrl+C handler");
    };
    #[cfg(unix)]
    let terminate = async {
        tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
            .expect("failed to install SIGTERM handler")
            .recv()
            .await;
    };
    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }
    tracing::info!("shutting down gracefully");
}
`,
    "server/tests/api.rs": `use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
    time::Instant,
};

use async_trait::async_trait;
use axum::{
    body::Body,
    http::{header, Request, StatusCode},
};
use chrono::{DateTime, Utc};
use http_body_util::BodyExt;
use serde_json::{json, Value};
use tower::ServiceExt;
use uuid::Uuid;

use ${crate}::{
    config::Config,
    repository::{AuthRepository, RefreshToken, RepoError, User},
    routes::{build_router, AppState},
};

#[derive(Default)]
struct MemStore {
    users: HashMap<String, User>,
    emails: HashMap<String, String>,
    tokens: HashMap<String, RefreshToken>,
}

#[derive(Clone, Default)]
struct MemRepo(Arc<Mutex<MemStore>>);

#[async_trait]
impl AuthRepository for MemRepo {
    async fn ping(&self) -> Result<(), RepoError> {
        Ok(())
    }

    async fn find_user_by_email(&self, email: &str) -> Result<Option<User>, RepoError> {
        let store = self.0.lock().unwrap();
        Ok(store.emails.get(email).and_then(|id| store.users.get(id)).cloned())
    }

    async fn find_user_by_id(&self, id: &str) -> Result<Option<User>, RepoError> {
        Ok(self.0.lock().unwrap().users.get(id).cloned())
    }

    async fn list_users(&self) -> Result<Vec<User>, RepoError> {
        Ok(self.0.lock().unwrap().users.values().cloned().collect())
    }

    async fn create_user(&self, email: &str, full_name: &str, hashed: &str) -> Result<User, RepoError> {
        let mut store = self.0.lock().unwrap();
        if store.emails.contains_key(email) {
            return Err(RepoError::Duplicate);
        }
        let user = User {
            id: Uuid::new_v4().to_string(),
            email: email.into(),
            full_name: full_name.into(),
            hashed_password: hashed.into(),
            is_active: true,
            created_at: Utc::now(),
        };
        store.emails.insert(email.into(), user.id.clone());
        store.users.insert(user.id.clone(), user.clone());
        Ok(user)
    }

    async fn create_refresh_token(
        &self,
        user_id: &str,
        jti: &str,
        expires_at: DateTime<Utc>,
    ) -> Result<(), RepoError> {
        self.0.lock().unwrap().tokens.insert(
            jti.into(),
            RefreshToken {
                id: Uuid::new_v4().to_string(),
                user_id: user_id.into(),
                jti: jti.into(),
                revoked: false,
                expires_at,
            },
        );
        Ok(())
    }

    async fn find_refresh_token(&self, jti: &str) -> Result<Option<RefreshToken>, RepoError> {
        Ok(self.0.lock().unwrap().tokens.get(jti).cloned())
    }

    async fn revoke_refresh_token_if_active(&self, jti: &str) -> Result<bool, RepoError> {
        let mut store = self.0.lock().unwrap();
        if let Some(tok) = store.tokens.get_mut(jti) {
            if !tok.revoked {
                tok.revoked = true;
                return Ok(true);
            }
        }
        Ok(false)
    }
}

fn test_app() -> axum::Router {
    let config = Config {
        environment: "test".into(),
        port: 5000,
        client_url: "http://localhost:3000".into(),
        database_url: "postgres://unused".into(),
        auto_create_tables: false,
        jwt_secret: "test-secret-that-is-at-least-32-characters-long".into(),
        access_token_minutes: 15,
        refresh_token_days: 7,
    };
    build_router(AppState {
        config,
        repo: Arc::new(MemRepo::default()),
        started_at: Instant::now(),
        project_name: "test".into(),
    })
}

async fn send(app: &axum::Router, req: Request<Body>) -> (StatusCode, Value, axum::http::HeaderMap) {
    let res = app.clone().oneshot(req).await.unwrap();
    let status = res.status();
    let headers = res.headers().clone();
    let bytes = res.into_body().collect().await.unwrap().to_bytes();
    let json = serde_json::from_slice(&bytes).unwrap_or(Value::Null);
    (status, json, headers)
}

fn json_post(path: &str, body: Value) -> Request<Body> {
    Request::builder()
        .method("POST")
        .uri(path)
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(body.to_string()))
        .unwrap()
}

#[tokio::test]
async fn full_auth_and_users_flow() {
    let app = test_app();

    let (st, body, headers) = send(&app, Request::get("/api/health").body(Body::empty()).unwrap()).await;
    assert_eq!(st, StatusCode::OK);
    assert_eq!(body["status"], "ok");
    assert_eq!(headers.get("x-content-type-options").unwrap(), "nosniff");

    let (st, _, _) = send(&app, Request::get("/api/users").body(Body::empty()).unwrap()).await;
    assert_eq!(st, StatusCode::UNAUTHORIZED);

    let (st, _, _) = send(&app, json_post("/api/auth/signup", json!({ "email": "bad", "full_name": "", "password": "123" }))).await;
    assert_eq!(st, StatusCode::BAD_REQUEST);

    let signup = json!({ "email": "ada@example.com", "full_name": "Ada Lovelace", "password": "correct-horse-battery" });
    let (st, created, _) = send(&app, json_post("/api/auth/signup", signup.clone())).await;
    assert_eq!(st, StatusCode::CREATED);
    assert!(created.get("hashed_password").is_none());

    let (st, _, _) = send(&app, json_post("/api/auth/signup", signup)).await;
    assert_eq!(st, StatusCode::CONFLICT);

    let (st, _, _) = send(&app, json_post("/api/auth/login", json!({ "email": "ada@example.com", "password": "wrong" }))).await;
    assert_eq!(st, StatusCode::UNAUTHORIZED);

    let (st, tokens, _) = send(&app, json_post("/api/auth/login", json!({ "email": "ada@example.com", "password": "correct-horse-battery" }))).await;
    assert_eq!(st, StatusCode::OK);
    let access = tokens["access_token"].as_str().unwrap();
    let refresh = tokens["refresh_token"].as_str().unwrap();

    let (st, me, _) = send(
        &app,
        Request::get("/api/auth/me")
            .header(header::AUTHORIZATION, format!("Bearer {access}"))
            .body(Body::empty())
            .unwrap(),
    ).await;
    assert_eq!(st, StatusCode::OK);
    assert_eq!(me["full_name"], "Ada Lovelace");

    let (st, rotated, _) = send(&app, json_post("/api/auth/refresh", json!({ "refresh_token": refresh }))).await;
    assert_eq!(st, StatusCode::OK);
    let new_refresh = rotated["refresh_token"].as_str().unwrap();

    let (st, _, _) = send(&app, json_post("/api/auth/refresh", json!({ "refresh_token": refresh }))).await;
    assert_eq!(st, StatusCode::UNAUTHORIZED);

    let (st, _, _) = send(&app, json_post("/api/auth/logout", json!({ "refresh_token": new_refresh }))).await;
    assert_eq!(st, StatusCode::OK);

    let (st, _, _) = send(&app, json_post("/api/auth/refresh", json!({ "refresh_token": new_refresh }))).await;
    assert_eq!(st, StatusCode::UNAUTHORIZED);
}
`,
    "server/Dockerfile": `FROM rust:1.86-slim AS build
WORKDIR /app
COPY Cargo.toml Cargo.lock* ./
COPY src ./src
RUN cargo build --release

FROM debian:bookworm-slim
RUN useradd -m appuser
USER appuser
COPY --from=build /app/target/release/${crate} /usr/local/bin/api
EXPOSE 5000
CMD ["api"]
`,
    "server/.env.example": `# Copy to server/.env
ENVIRONMENT=development
PORT=5000
CLIENT_URL=http://localhost:3000
DATABASE_URL=postgres://postgres:postgres@localhost:5432/stackit
AUTO_CREATE_TABLES=true
# Generate: openssl rand -base64 48
JWT_SECRET=${DEV_JWT_SECRET}
ACCESS_TOKEN_EXPIRE_MINUTES=15
REFRESH_TOKEN_EXPIRE_DAYS=7
`,
    "docker-compose.yml": `services:
  postgres:
    image: postgres:16
    restart: unless-stopped
    ports: ["127.0.0.1:5432:5432"]
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: stackit
    volumes: ["pg-data:/var/lib/postgresql/data"]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres -d stackit"]
      interval: 5s
      timeout: 3s
      retries: 10
volumes:
  pg-data:
`,
  };
}

export function axumReadme(o: ProjectOptions): string {
  const pm = o.packageManager;
  return `# ${o.projectName}

Scaffolded with **stackit** — \`axum-sqlx\` (Rust Axum + SQLx + Postgres + Next.js App Router).

Ships real auth (Argon2id, JWT access/refresh with atomic conditional revocation),
\`tower-http\` tracing/CORS/security headers/body limits, graceful shutdown,
SQL migration, integration tests (\`cargo test\`), and a multi-stage \`Dockerfile\`.

## Quickstart

\`\`\`bash
cd ${o.projectName}
cp .env.example server/.env
docker compose up -d          # Postgres on 127.0.0.1:5432
${runScript(pm, "dev")}       # Axum :5000 + Next.js :3000
\`\`\`

- Client: http://localhost:3000
- API: http://localhost:5000/api/health
- Readiness: http://localhost:5000/api/health/ready
`;
}
