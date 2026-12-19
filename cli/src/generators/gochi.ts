import type { ProjectOptions } from "../types/index.ts";
import type { FileMap } from "../utils/fs.ts";
import { runScript } from "./common.ts";

/*
 * Go chi + sqlc stack: Next.js (App Router, TypeScript) client + idiomatic net/http Go API.
 *
 *   - stdlib net/http + chi v5 + structured log/slog JSON logging
 *   - pgx v5 + sqlc.yaml + pre-generated internal/db/sqlc package (builds without sqlc CLI)
 *   - goose-compatible SQL migration (migrations/00001_initial.sql)
 *   - Argon2id (golang.org/x/crypto/argon2) + JWT HS256 with atomic rotation & revocation
 *   - graceful shutdown, timeouts, body limit, security headers, auth rate limiter
 *   - go test ./... suite against an in-memory Repository, multi-stage Dockerfile
 */

const DEV_JWT_SECRET = "dev-only-change-me-replace-before-production-32b";

function modulePath(projectName: string): string {
  const safe = projectName.toLowerCase().replace(/[^a-z0-9-_]/g, "-");
  return `${safe}/server`;
}

export const GOCHI_GITIGNORE_EXTRA = `# next.js
.next/
next-env.d.ts
*.tsbuildinfo

# go
server/bin/
`;

export function goChiRootPackageJson(o: ProjectOptions): string {
  const pm = o.packageManager;
  return (
    JSON.stringify(
      {
        name: o.projectName,
        version: "0.1.0",
        private: true,
        type: "module",
        scripts: {
          dev: `concurrently "cd server && go run ./cmd/api" "cd client && ${runScript(pm, "dev")}"`,
          "dev:api": "cd server && go run ./cmd/api",
          "dev:client": `cd client && ${runScript(pm, "dev")}`,
          "db:up": "docker compose up -d",
          "db:down": "docker compose down",
          test: "cd server && go test -v ./...",
          lint: "cd server && go vet ./...",
          build: `cd server && go build -o bin/api ./cmd/api && cd ../client && ${runScript(pm, "build")}`,
        },
        devDependencies: { concurrently: "^9.1.2" },
      },
      null,
      2,
    ) + "\n"
  );
}

export function goChiFiles(o: ProjectOptions): FileMap {
  const mod = modulePath(o.projectName);
  return {
    [`server/go.mod`]: `module ${mod}

go 1.24

require (
\tgithub.com/go-chi/chi/v5 v5.2.1
\tgithub.com/go-chi/cors v1.2.1
\tgithub.com/golang-jwt/jwt/v5 v5.2.2
\tgithub.com/google/uuid v1.6.0
\tgithub.com/jackc/pgx/v5 v5.7.4
\tgithub.com/joho/godotenv v1.5.1
\tgolang.org/x/crypto v0.36.0
)
`,
    [`server/sqlc.yaml`]: `version: "2"
sql:
  - engine: "postgresql"
    queries: "internal/db/queries"
    schema: "migrations"
    gen:
      go:
        package: "sqlc"
        out: "internal/db/sqlc"
        sql_package: "pgx/v5"
        emit_json_tags: false
        emit_empty_slices: true
`,
    [`server/migrations/00001_initial.sql`]: `-- +goose Up
CREATE TABLE IF NOT EXISTS users (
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

-- +goose Down
DROP INDEX IF EXISTS ix_refresh_tokens_user_id;
DROP TABLE IF EXISTS refresh_tokens;
DROP TABLE IF EXISTS users;
`,
    [`server/internal/db/queries/auth.sql`]: `-- name: FindUserByEmail :one
SELECT id, email, full_name, hashed_password, is_active, created_at
FROM users WHERE email = $1;

-- name: FindUserByID :one
SELECT id, email, full_name, hashed_password, is_active, created_at
FROM users WHERE id = $1;

-- name: ListUsers :many
SELECT id, email, full_name, hashed_password, is_active, created_at
FROM users ORDER BY created_at DESC;

-- name: CreateUser :one
INSERT INTO users (id, email, full_name, hashed_password, is_active)
VALUES ($1, $2, $3, $4, true)
RETURNING id, email, full_name, hashed_password, is_active, created_at;

-- name: CreateRefreshToken :exec
INSERT INTO refresh_tokens (id, user_id, jti, revoked, expires_at)
VALUES ($1, $2, $3, false, $4);

-- name: FindRefreshToken :one
SELECT id, user_id, jti, revoked, expires_at, created_at
FROM refresh_tokens WHERE jti = $1;

-- name: RevokeRefreshTokenIfActive :one
UPDATE refresh_tokens SET revoked = true
WHERE jti = $1 AND revoked = false
RETURNING id;
`,
    // Pre-generated sqlc-style query layer so the scaffold compiles without the sqlc CLI.
    [`server/internal/db/sqlc/models.go`]: `// Code generated in sqlc style for internal/db/queries/auth.sql.
// Re-run \`sqlc generate\` anytime you change the SQL files.
package sqlc

import "time"

type User struct {
\tID             string
\tEmail          string
\tFullName       string
\tHashedPassword string
\tIsActive       bool
\tCreatedAt      time.Time
}

type RefreshToken struct {
\tID        string
\tUserID    string
\tJti       string
\tRevoked   bool
\tExpiresAt time.Time
\tCreatedAt time.Time
}
`,
    [`server/internal/db/sqlc/auth.sql.go`]: `package sqlc

import (
\t"context"
\t"time"

\t"github.com/jackc/pgx/v5/pgxpool"
)

type Queries struct {
\tpool *pgxpool.Pool
}

func New(pool *pgxpool.Pool) *Queries {
\treturn &Queries{pool: pool}
}

func (q *Queries) Ping(ctx context.Context) error {
\t_, err := q.pool.Exec(ctx, "SELECT 1")
\treturn err
}

func (q *Queries) FindUserByEmail(ctx context.Context, email string) (User, error) {
\tvar u User
\terr := q.pool.QueryRow(ctx,
\t\t\`SELECT id, email, full_name, hashed_password, is_active, created_at FROM users WHERE email = $1\`,
\t\temail,
\t).Scan(&u.ID, &u.Email, &u.FullName, &u.HashedPassword, &u.IsActive, &u.CreatedAt)
\treturn u, err
}

func (q *Queries) FindUserByID(ctx context.Context, id string) (User, error) {
\tvar u User
\terr := q.pool.QueryRow(ctx,
\t\t\`SELECT id, email, full_name, hashed_password, is_active, created_at FROM users WHERE id = $1\`,
\t\tid,
\t).Scan(&u.ID, &u.Email, &u.FullName, &u.HashedPassword, &u.IsActive, &u.CreatedAt)
\treturn u, err
}

func (q *Queries) ListUsers(ctx context.Context) ([]User, error) {
\trows, err := q.pool.Query(ctx,
\t\t\`SELECT id, email, full_name, hashed_password, is_active, created_at FROM users ORDER BY created_at DESC\`)
\tif err != nil {
\t\treturn nil, err
\t}
\tdefer rows.Close()
\tusers := []User{}
\tfor rows.Next() {
\t\tvar u User
\t\tif err := rows.Scan(&u.ID, &u.Email, &u.FullName, &u.HashedPassword, &u.IsActive, &u.CreatedAt); err != nil {
\t\t\treturn nil, err
\t\t}
\t\tusers = append(users, u)
\t}
\treturn users, rows.Err()
}

type CreateUserParams struct {
\tID             string
\tEmail          string
\tFullName       string
\tHashedPassword string
}

func (q *Queries) CreateUser(ctx context.Context, arg CreateUserParams) (User, error) {
\tvar u User
\terr := q.pool.QueryRow(ctx,
\t\t\`INSERT INTO users (id, email, full_name, hashed_password, is_active)
\t\t VALUES ($1, $2, $3, $4, true)
\t\t RETURNING id, email, full_name, hashed_password, is_active, created_at\`,
\t\targ.ID, arg.Email, arg.FullName, arg.HashedPassword,
\t).Scan(&u.ID, &u.Email, &u.FullName, &u.HashedPassword, &u.IsActive, &u.CreatedAt)
\treturn u, err
}

type CreateRefreshTokenParams struct {
\tID        string
\tUserID    string
\tJti       string
\tExpiresAt time.Time
}

func (q *Queries) CreateRefreshToken(ctx context.Context, arg CreateRefreshTokenParams) error {
\t_, err := q.pool.Exec(ctx,
\t\t\`INSERT INTO refresh_tokens (id, user_id, jti, revoked, expires_at) VALUES ($1, $2, $3, false, $4)\`,
\t\targ.ID, arg.UserID, arg.Jti, arg.ExpiresAt,
\t)
\treturn err
}

func (q *Queries) FindRefreshToken(ctx context.Context, jti string) (RefreshToken, error) {
\tvar t RefreshToken
\terr := q.pool.QueryRow(ctx,
\t\t\`SELECT id, user_id, jti, revoked, expires_at, created_at FROM refresh_tokens WHERE jti = $1\`,
\t\tjti,
\t).Scan(&t.ID, &t.UserID, &t.Jti, &t.Revoked, &t.ExpiresAt, &t.CreatedAt)
\treturn t, err
}

func (q *Queries) RevokeRefreshTokenIfActive(ctx context.Context, jti string) (string, error) {
\tvar id string
\terr := q.pool.QueryRow(ctx,
\t\t\`UPDATE refresh_tokens SET revoked = true WHERE jti = $1 AND revoked = false RETURNING id\`,
\t\tjti,
\t).Scan(&id)
\treturn id, err
}
`,
    [`server/internal/config/config.go`]: `package config

import (
\t"errors"
\t"os"
\t"strconv"
\t"strings"
\t"time"

\t"github.com/joho/godotenv"
)

const DevJWTSecret = "${DEV_JWT_SECRET}"

type Config struct {
\tEnvironment      string
\tPort             string
\tClientURL        string
\tDatabaseURL      string
\tAutoCreateTables bool
\tJWTSecret        string
\tAccessTTL        time.Duration
\tRefreshTTL       time.Duration
}

func getenv(key, fallback string) string {
\tif v := os.Getenv(key); v != "" {
\t\treturn v
\t}
\treturn fallback
}

func getint(key string, fallback int) int {
\tv, err := strconv.Atoi(os.Getenv(key))
\tif err != nil || v <= 0 {
\t\treturn fallback
\t}
\treturn v
}

func Load() (Config, error) {
\t_ = godotenv.Load()
\t_ = godotenv.Load("server/.env")

\tcfg := Config{
\t\tEnvironment:      getenv("ENVIRONMENT", "development"),
\t\tPort:             getenv("PORT", "5000"),
\t\tClientURL:        getenv("CLIENT_URL", "http://localhost:3000"),
\t\tDatabaseURL:      getenv("DATABASE_URL", "postgres://postgres:postgres@localhost:5432/stackit"),
\t\tAutoCreateTables: strings.ToLower(getenv("AUTO_CREATE_TABLES", "true")) == "true",
\t\tJWTSecret:        getenv("JWT_SECRET", DevJWTSecret),
\t\tAccessTTL:        time.Duration(getint("ACCESS_TOKEN_EXPIRE_MINUTES", 15)) * time.Minute,
\t\tRefreshTTL:       time.Duration(getint("REFRESH_TOKEN_EXPIRE_DAYS", 7)) * 24 * time.Hour,
\t}

\tenvLower := strings.ToLower(cfg.Environment)
\tisDev := envLower == "development" || envLower == "dev" || envLower == "test" || envLower == "local"
\tif !isDev {
\t\tif cfg.JWTSecret == DevJWTSecret || len(cfg.JWTSecret) < 32 {
\t\t\treturn Config{}, errors.New("set a strong JWT_SECRET (>= 32 chars) outside development")
\t\t}
\t\tif cfg.AutoCreateTables {
\t\t\treturn Config{}, errors.New("set AUTO_CREATE_TABLES=false outside development and run migrations")
\t\t}
\t}
\treturn cfg, nil
}
`,
    [`server/internal/security/security.go`]: `package security

import (
\t"crypto/rand"
\t"crypto/subtle"
\t"encoding/base64"
\t"errors"
\t"fmt"
\t"strings"
\t"time"

\t"github.com/golang-jwt/jwt/v5"
\t"github.com/google/uuid"
\t"golang.org/x/crypto/argon2"
)

const (
\targonTime    uint32 = 2
\targonMemory  uint32 = 19 * 1024
\targonThreads uint8  = 1
\targonKeyLen  uint32 = 32
\targonSaltLen        = 16
)

type TokenType string

const (
\tTokenAccess  TokenType = "access"
\tTokenRefresh TokenType = "refresh"
)

type Claims struct {
\tType TokenType \`json:"type"\`
\tjwt.RegisteredClaims
}

// HashPassword hashes a plaintext password with Argon2id and a random 16-byte salt.
func HashPassword(password string) (string, error) {
\tsalt := make([]byte, argonSaltLen)
\tif _, err := rand.Read(salt); err != nil {
\t\treturn "", err
\t}
\thash := argon2.IDKey([]byte(password), salt, argonTime, argonMemory, argonThreads, argonKeyLen)
\tb64Salt := base64.RawStdEncoding.EncodeToString(salt)
\tb64Hash := base64.RawStdEncoding.EncodeToString(hash)
\treturn fmt.Sprintf("$argon2id$v=%d$m=%d,t=%d,p=%d$%s$%s", argon2.Version, argonMemory, argonTime, argonThreads, b64Salt, b64Hash), nil
}

// VerifyPassword verifies a plaintext password against an Argon2id PHC string in constant time.
func VerifyPassword(password, encoded string) bool {
\tparts := strings.Split(encoded, "$")
\tif len(parts) != 6 || parts[1] != "argon2id" {
\t\treturn false
\t}
\tvar memory, iterations uint32
\tvar threads uint8
\tif _, err := fmt.Sscanf(parts[3], "m=%d,t=%d,p=%d", &memory, &iterations, &threads); err != nil {
\t\treturn false
\t}
\tsalt, err := base64.RawStdEncoding.DecodeString(parts[4])
\tif err != nil {
\t\treturn false
\t}
\texpected, err := base64.RawStdEncoding.DecodeString(parts[5])
\tif err != nil {
\t\treturn false
\t}
\tactual := argon2.IDKey([]byte(password), salt, iterations, memory, threads, uint32(len(expected)))
\treturn subtle.ConstantTimeCompare(actual, expected) == 1
}

// SignToken creates an HS256 JWT with subject, type, jti, iat, and exp.
func SignToken(secret, sub string, tokenType TokenType, ttl time.Duration) (string, string, error) {
\tjti := uuid.NewString()
\tnow := time.Now().UTC()
\tclaims := Claims{
\t\tType: tokenType,
\t\tRegisteredClaims: jwt.RegisteredClaims{
\t\t\tSubject:   sub,
\t\t\tID:        jti,
\t\t\tIssuedAt:  jwt.NewNumericDate(now),
\t\t\tExpiresAt: jwt.NewNumericDate(now.Add(ttl)),
\t\t},
\t}
\ttoken := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
\tsigned, err := token.SignedString([]byte(secret))
\treturn signed, jti, err
}

// VerifyToken validates signature, HS256 alg, expiry, and expected token type.
func VerifyToken(secret, raw string, expected TokenType) (*Claims, error) {
\tparsed, err := jwt.ParseWithClaims(raw, &Claims{}, func(t *jwt.Token) (any, error) {
\t\tif t.Method != jwt.SigningMethodHS256 {
\t\t\treturn nil, errors.New("unexpected signing method")
\t\t}
\t\treturn []byte(secret), nil
\t})
\tif err != nil || !parsed.Valid {
\t\treturn nil, errors.New("invalid or expired token")
\t}
\tclaims, ok := parsed.Claims.(*Claims)
\tif !ok || claims.Type != expected || claims.Subject == "" || claims.ID == "" {
\t\treturn nil, errors.New("invalid token claims")
\t}
\treturn claims, nil
}
`,
    [`server/internal/db/db.go`]: `package db

import (
\t"context"
\t"errors"
\t"time"

\t"${mod}/internal/db/sqlc"

\t"github.com/google/uuid"
\t"github.com/jackc/pgx/v5"
\t"github.com/jackc/pgx/v5/pgconn"
\t"github.com/jackc/pgx/v5/pgxpool"
)

var (
\tErrNotFound  = errors.New("not found")
\tErrDuplicate = errors.New("duplicate")
)

type User struct {
\tID             string
\tEmail          string
\tFullName       string
\tHashedPassword string
\tIsActive       bool
\tCreatedAt      time.Time
}

type RefreshToken struct {
\tID        string
\tUserID    string
\tJti       string
\tRevoked   bool
\tExpiresAt time.Time
}

type Repository interface {
\tPing(ctx context.Context) error
\tFindUserByEmail(ctx context.Context, email string) (User, error)
\tFindUserByID(ctx context.Context, id string) (User, error)
\tListUsers(ctx context.Context) ([]User, error)
\tCreateUser(ctx context.Context, email, fullName, hashedPassword string) (User, error)
\tCreateRefreshToken(ctx context.Context, userID, jti string, expiresAt time.Time) error
\tFindRefreshToken(ctx context.Context, jti string) (RefreshToken, error)
\tRevokeRefreshTokenIfActive(ctx context.Context, jti string) (bool, error)
}

func Connect(ctx context.Context, dsn string) (*pgxpool.Pool, error) {
\tpool, err := pgxpool.New(ctx, dsn)
\tif err != nil {
\t\treturn nil, err
\t}
\tif err := pool.Ping(ctx); err != nil {
\t\tpool.Close()
\t\treturn nil, err
\t}
\treturn pool, nil
}

func EnsureTables(ctx context.Context, pool *pgxpool.Pool) error {
\tconst ddl = \`
CREATE TABLE IF NOT EXISTS users (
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
CREATE INDEX IF NOT EXISTS ix_refresh_tokens_user_id ON refresh_tokens (user_id);\`
\t_, err := pool.Exec(ctx, ddl)
\treturn err
}

type PostgresRepo struct {
\tq *sqlc.Queries
}

func NewPostgresRepo(pool *pgxpool.Pool) *PostgresRepo {
\treturn &PostgresRepo{q: sqlc.New(pool)}
}

func mapUser(u sqlc.User) User {
\treturn User{ID: u.ID, Email: u.Email, FullName: u.FullName, HashedPassword: u.HashedPassword, IsActive: u.IsActive, CreatedAt: u.CreatedAt}
}

func (r *PostgresRepo) Ping(ctx context.Context) error { return r.q.Ping(ctx) }

func (r *PostgresRepo) FindUserByEmail(ctx context.Context, email string) (User, error) {
\tu, err := r.q.FindUserByEmail(ctx, email)
\tif errors.Is(err, pgx.ErrNoRows) {
\t\treturn User{}, ErrNotFound
\t}
\treturn mapUser(u), err
}

func (r *PostgresRepo) FindUserByID(ctx context.Context, id string) (User, error) {
\tu, err := r.q.FindUserByID(ctx, id)
\tif errors.Is(err, pgx.ErrNoRows) {
\t\treturn User{}, ErrNotFound
\t}
\treturn mapUser(u), err
}

func (r *PostgresRepo) ListUsers(ctx context.Context) ([]User, error) {
\trows, err := r.q.ListUsers(ctx)
\tif err != nil {
\t\treturn nil, err
\t}
\tout := make([]User, len(rows))
\tfor i, u := range rows {
\t\tout[i] = mapUser(u)
\t}
\treturn out, nil
}

func (r *PostgresRepo) CreateUser(ctx context.Context, email, fullName, hashedPassword string) (User, error) {
\tu, err := r.q.CreateUser(ctx, sqlc.CreateUserParams{
\t\tID: uuid.NewString(), Email: email, FullName: fullName, HashedPassword: hashedPassword,
\t})
\tif err != nil {
\t\tvar pgErr *pgconn.PgError
\t\tif errors.As(err, &pgErr) && pgErr.Code == "23505" {
\t\t\treturn User{}, ErrDuplicate
\t\t}
\t\treturn User{}, err
\t}
\treturn mapUser(u), nil
}

func (r *PostgresRepo) CreateRefreshToken(ctx context.Context, userID, jti string, expiresAt time.Time) error {
\treturn r.q.CreateRefreshToken(ctx, sqlc.CreateRefreshTokenParams{
\t\tID: uuid.NewString(), UserID: userID, Jti: jti, ExpiresAt: expiresAt,
\t})
}

func (r *PostgresRepo) FindRefreshToken(ctx context.Context, jti string) (RefreshToken, error) {
\tt, err := r.q.FindRefreshToken(ctx, jti)
\tif errors.Is(err, pgx.ErrNoRows) {
\t\treturn RefreshToken{}, ErrNotFound
\t}
\treturn RefreshToken{ID: t.ID, UserID: t.UserID, Jti: t.Jti, Revoked: t.Revoked, ExpiresAt: t.ExpiresAt}, err
}

func (r *PostgresRepo) RevokeRefreshTokenIfActive(ctx context.Context, jti string) (bool, error) {
\t_, err := r.q.RevokeRefreshTokenIfActive(ctx, jti)
\tif errors.Is(err, pgx.ErrNoRows) {
\t\treturn false, nil
\t}
\tif err != nil {
\t\treturn false, err
\t}
\treturn true, nil
}
`,
    [`server/internal/server/server.go`]: `package server

import (
\t"context"
\t"encoding/json"
\t"errors"
\t"net"
\t"net/http"
\t"net/mail"
\t"strings"
\t"sync"
\t"time"

\t"${mod}/internal/config"
\t"${mod}/internal/db"
\t"${mod}/internal/security"

\t"github.com/go-chi/chi/v5"
\t"github.com/go-chi/chi/v5/middleware"
\t"github.com/go-chi/cors"
)

type Server struct {
\tcfg       config.Config
\trepo      db.Repository
\tstartedAt time.Time
\tlimiter   *rateLimiter
}

type userResponse struct {
\tID        string \`json:"id"\`
\tEmail     string \`json:"email"\`
\tFullName  string \`json:"full_name"\`
\tIsActive  bool   \`json:"is_active"\`
\tCreatedAt string \`json:"created_at"\`
}

type tokenPair struct {
\tAccessToken  string \`json:"access_token"\`
\tRefreshToken string \`json:"refresh_token"\`
\tTokenType    string \`json:"token_type"\`
\tExpiresIn    int    \`json:"expires_in"\`
}

func presentUser(u db.User) userResponse {
\treturn userResponse{
\t\tID: u.ID, Email: u.Email, FullName: u.FullName, IsActive: u.IsActive,
\t\tCreatedAt: u.CreatedAt.UTC().Format(time.RFC3339),
\t}
}

func writeJSON(w http.ResponseWriter, status int, v any) {
\tw.Header().Set("Content-Type", "application/json")
\tw.WriteHeader(status)
\t_ = json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, status int, detail string) {
\twriteJSON(w, status, map[string]string{"detail": detail})
}

func decodeJSON(w http.ResponseWriter, r *http.Request, dst any) bool {
\tr.Body = http.MaxBytesReader(w, r.Body, 1<<20)
\tdec := json.NewDecoder(r.Body)
\tdec.DisallowUnknownFields()
\tif err := dec.Decode(dst); err != nil {
\t\twriteError(w, http.StatusBadRequest, "Invalid JSON payload")
\t\treturn false
\t}
\treturn true
}

func NewRouter(cfg config.Config, repo db.Repository) http.Handler {
\ts := &Server{
\t\tcfg:       cfg,
\t\trepo:      repo,
\t\tstartedAt: time.Now(),
\t\tlimiter:   newRateLimiter(30, time.Minute),
\t}

\tr := chi.NewRouter()
\tr.Use(middleware.RequestID)
\tr.Use(middleware.Recoverer)
\tr.Use(securityHeaders)
\tr.Use(cors.Handler(cors.Options{
\t\tAllowedOrigins:   []string{cfg.ClientURL},
\t\tAllowedMethods:   []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
\t\tAllowedHeaders:   []string{"Accept", "Authorization", "Content-Type"},
\t\tAllowCredentials: true,
\t}))

\tr.Get("/", func(w http.ResponseWriter, _ *http.Request) {
\t\twriteJSON(w, http.StatusOK, map[string]string{"name": "${o.projectName}", "health": "/api/health"})
\t})

\tr.Route("/api", func(api chi.Router) {
\t\tapi.Get("/health", s.handleHealth)
\t\tapi.Get("/health/ready", s.handleReady)

\t\tapi.Route("/auth", func(auth chi.Router) {
\t\t\tauth.With(s.rateLimitMiddleware).Post("/signup", s.handleSignup)
\t\t\tauth.With(s.rateLimitMiddleware).Post("/login", s.handleLogin)
\t\t\tauth.Post("/refresh", s.handleRefresh)
\t\t\tauth.Post("/logout", s.handleLogout)
\t\t\tauth.With(s.requireAuth).Get("/me", s.handleMe)
\t\t})

\t\tapi.With(s.requireAuth).Get("/users", s.handleListUsers)
\t})

\treturn r
}

func securityHeaders(next http.Handler) http.Handler {
\treturn http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
\t\tw.Header().Set("X-Content-Type-Options", "nosniff")
\t\tw.Header().Set("X-Frame-Options", "DENY")
\t\tw.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
\t\tnext.ServeHTTP(w, r)
\t})
}

type ctxKey string

const userCtxKey ctxKey = "auth_user"

func (s *Server) requireAuth(next http.Handler) http.Handler {
\treturn http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
\t\th := r.Header.Get("Authorization")
\t\tif !strings.HasPrefix(h, "Bearer ") {
\t\t\twriteError(w, http.StatusUnauthorized, "Not authenticated")
\t\t\treturn
\t\t}
\t\tclaims, err := security.VerifyToken(s.cfg.JWTSecret, strings.TrimPrefix(h, "Bearer "), security.TokenAccess)
\t\tif err != nil {
\t\t\twriteError(w, http.StatusUnauthorized, "Invalid or expired token")
\t\t\treturn
\t\t}
\t\tu, err := s.repo.FindUserByID(r.Context(), claims.Subject)
\t\tif err != nil || !u.IsActive {
\t\t\twriteError(w, http.StatusUnauthorized, "User not found or inactive")
\t\t\treturn
\t\t}
\t\tnext.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), userCtxKey, u)))
\t})
}

func (s *Server) handleHealth(w http.ResponseWriter, _ *http.Request) {
\twriteJSON(w, http.StatusOK, map[string]any{
\t\t"status": "ok",
\t\t"uptime": time.Since(s.startedAt).Seconds(),
\t})
}

func (s *Server) handleReady(w http.ResponseWriter, r *http.Request) {
\tif err := s.repo.Ping(r.Context()); err != nil {
\t\twriteError(w, http.StatusServiceUnavailable, "database unavailable")
\t\treturn
\t}
\twriteJSON(w, http.StatusOK, map[string]string{"status": "ready", "database": "ok"})
}

func (s *Server) handleSignup(w http.ResponseWriter, r *http.Request) {
\tvar in struct {
\t\tEmail    string \`json:"email"\`
\t\tFullName string \`json:"full_name"\`
\t\tPassword string \`json:"password"\`
\t}
\tif !decodeJSON(w, r, &in) {
\t\treturn
\t}
\tin.Email = strings.ToLower(strings.TrimSpace(in.Email))
\tin.FullName = strings.TrimSpace(in.FullName)
\tif _, err := mail.ParseAddress(in.Email); err != nil {
\t\twriteError(w, http.StatusBadRequest, "Valid email is required")
\t\treturn
\t}
\tif len(in.FullName) < 1 || len(in.FullName) > 80 {
\t\twriteError(w, http.StatusBadRequest, "Full name must be 1–80 characters")
\t\treturn
\t}
\tif len(in.Password) < 8 || len(in.Password) > 128 {
\t\twriteError(w, http.StatusBadRequest, "Password must be 8–128 characters")
\t\treturn
\t}
\thashed, err := security.HashPassword(in.Password)
\tif err != nil {
\t\twriteError(w, http.StatusInternalServerError, "Internal server error")
\t\treturn
\t}
\tu, err := s.repo.CreateUser(r.Context(), in.Email, in.FullName, hashed)
\tif errors.Is(err, db.ErrDuplicate) {
\t\twriteError(w, http.StatusConflict, "Email already registered")
\t\treturn
\t}
\tif err != nil {
\t\twriteError(w, http.StatusInternalServerError, "Internal server error")
\t\treturn
\t}
\twriteJSON(w, http.StatusCreated, presentUser(u))
}

func (s *Server) issueTokens(ctx context.Context, u db.User) (tokenPair, error) {
\taccess, _, err := security.SignToken(s.cfg.JWTSecret, u.ID, security.TokenAccess, s.cfg.AccessTTL)
\tif err != nil {
\t\treturn tokenPair{}, err
\t}
\trefresh, jti, err := security.SignToken(s.cfg.JWTSecret, u.ID, security.TokenRefresh, s.cfg.RefreshTTL)
\tif err != nil {
\t\treturn tokenPair{}, err
\t}
\tif err := s.repo.CreateRefreshToken(ctx, u.ID, jti, time.Now().UTC().Add(s.cfg.RefreshTTL)); err != nil {
\t\treturn tokenPair{}, err
\t}
\treturn tokenPair{
\t\tAccessToken: access, RefreshToken: refresh, TokenType: "bearer",
\t\tExpiresIn: int(s.cfg.AccessTTL.Seconds()),
\t}, nil
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
\tvar in struct {
\t\tEmail    string \`json:"email"\`
\t\tPassword string \`json:"password"\`
\t}
\tif !decodeJSON(w, r, &in) {
\t\treturn
\t}
\tu, err := s.repo.FindUserByEmail(r.Context(), strings.ToLower(strings.TrimSpace(in.Email)))
\tif err != nil || !security.VerifyPassword(in.Password, u.HashedPassword) {
\t\twriteError(w, http.StatusUnauthorized, "Incorrect email or password")
\t\treturn
\t}
\tif !u.IsActive {
\t\twriteError(w, http.StatusForbidden, "Inactive user")
\t\treturn
\t}
\tpair, err := s.issueTokens(r.Context(), u)
\tif err != nil {
\t\twriteError(w, http.StatusInternalServerError, "Internal server error")
\t\treturn
\t}
\twriteJSON(w, http.StatusOK, pair)
}

func (s *Server) handleRefresh(w http.ResponseWriter, r *http.Request) {
\tvar in struct {
\t\tRefreshToken string \`json:"refresh_token"\`
\t}
\tif !decodeJSON(w, r, &in) {
\t\treturn
\t}
\tclaims, err := security.VerifyToken(s.cfg.JWTSecret, in.RefreshToken, security.TokenRefresh)
\tif err != nil {
\t\twriteError(w, http.StatusUnauthorized, "Invalid or expired token")
\t\treturn
\t}
\tstored, err := s.repo.FindRefreshToken(r.Context(), claims.ID)
\tif err != nil || stored.Revoked {
\t\twriteError(w, http.StatusUnauthorized, "Refresh token has been revoked")
\t\treturn
\t}
\tif !stored.ExpiresAt.After(time.Now().UTC()) {
\t\twriteError(w, http.StatusUnauthorized, "Refresh token has expired")
\t\treturn
\t}
\tu, err := s.repo.FindUserByID(r.Context(), claims.Subject)
\tif err != nil || !u.IsActive {
\t\twriteError(w, http.StatusUnauthorized, "User not found or inactive")
\t\treturn
\t}
\trevoked, err := s.repo.RevokeRefreshTokenIfActive(r.Context(), claims.ID)
\tif err != nil || !revoked {
\t\twriteError(w, http.StatusUnauthorized, "Refresh token has been revoked")
\t\treturn
\t}
\tpair, err := s.issueTokens(r.Context(), u)
\tif err != nil {
\t\twriteError(w, http.StatusInternalServerError, "Internal server error")
\t\treturn
\t}
\twriteJSON(w, http.StatusOK, pair)
}

func (s *Server) handleLogout(w http.ResponseWriter, r *http.Request) {
\tvar in struct {
\t\tRefreshToken string \`json:"refresh_token"\`
\t}
\tif !decodeJSON(w, r, &in) {
\t\treturn
\t}
\tif claims, err := security.VerifyToken(s.cfg.JWTSecret, in.RefreshToken, security.TokenRefresh); err == nil {
\t\t_, _ = s.repo.RevokeRefreshTokenIfActive(r.Context(), claims.ID)
\t}
\twriteJSON(w, http.StatusOK, map[string]string{"message": "Logged out"})
}

func (s *Server) handleMe(w http.ResponseWriter, r *http.Request) {
\tu := r.Context().Value(userCtxKey).(db.User)
\twriteJSON(w, http.StatusOK, presentUser(u))
}

func (s *Server) handleListUsers(w http.ResponseWriter, r *http.Request) {
\tusers, err := s.repo.ListUsers(r.Context())
\tif err != nil {
\t\twriteError(w, http.StatusInternalServerError, "Internal server error")
\t\treturn
\t}
\tout := make([]userResponse, len(users))
\tfor i, u := range users {
\t\tout[i] = presentUser(u)
\t}
\twriteJSON(w, http.StatusOK, out)
}

type bucket struct {
\tcount   int
\tresetAt time.Time
}

type rateLimiter struct {
\tmu     sync.Mutex
\tmax    int
\twindow time.Duration
\titems  map[string]bucket
}

func newRateLimiter(max int, window time.Duration) *rateLimiter {
\treturn &rateLimiter{max: max, window: window, items: map[string]bucket{}}
}

func (l *rateLimiter) allow(key string) bool {
\tl.mu.Lock()
\tdefer l.mu.Unlock()
\tnow := time.Now()
\tb, ok := l.items[key]
\tif !ok || now.After(b.resetAt) {
\t\tl.items[key] = bucket{count: 1, resetAt: now.Add(l.window)}
\t\treturn true
\t}
\tif b.count >= l.max {
\t\treturn false
\t}
\tb.count++
\tl.items[key] = b
\treturn true
}

func (s *Server) rateLimitMiddleware(next http.Handler) http.Handler {
\treturn http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
\t\thost, _, err := net.SplitHostPort(r.RemoteAddr)
\t\tif err != nil {
\t\t\thost = r.RemoteAddr
\t\t}
\t\tif !s.limiter.allow(host) {
\t\t\twriteError(w, http.StatusTooManyRequests, "Too many requests — try again shortly")
\t\t\treturn
\t\t}
\t\tnext.ServeHTTP(w, r)
\t})
}
`,
    [`server/internal/server/server_test.go`]: `package server

import (
\t"bytes"
\t"context"
\t"encoding/json"
\t"net/http"
\t"net/http/httptest"
\t"sync"
\t"testing"
\t"time"

\t"${mod}/internal/config"
\t"${mod}/internal/db"

\t"github.com/google/uuid"
)

type memRepo struct {
\tmu     sync.Mutex
\tusers  map[string]db.User
\temails map[string]string
\ttokens map[string]db.RefreshToken
}

func newMemRepo() *memRepo {
\treturn &memRepo{
\t\tusers:  map[string]db.User{},
\t\temails: map[string]string{},
\t\ttokens: map[string]db.RefreshToken{},
\t}
}

func (m *memRepo) Ping(context.Context) error { return nil }

func (m *memRepo) FindUserByEmail(_ context.Context, email string) (db.User, error) {
\tm.mu.Lock()
\tdefer m.mu.Unlock()
\tid, ok := m.emails[email]
\tif !ok {
\t\treturn db.User{}, db.ErrNotFound
\t}
\treturn m.users[id], nil
}

func (m *memRepo) FindUserByID(_ context.Context, id string) (db.User, error) {
\tm.mu.Lock()
\tdefer m.mu.Unlock()
\tu, ok := m.users[id]
\tif !ok {
\t\treturn db.User{}, db.ErrNotFound
\t}
\treturn u, nil
}

func (m *memRepo) ListUsers(context.Context) ([]db.User, error) {
\tm.mu.Lock()
\tdefer m.mu.Unlock()
\tout := make([]db.User, 0, len(m.users))
\tfor _, u := range m.users {
\t\tout = append(out, u)
\t}
\treturn out, nil
}

func (m *memRepo) CreateUser(_ context.Context, email, fullName, hashed string) (db.User, error) {
\tm.mu.Lock()
\tdefer m.mu.Unlock()
\tif _, exists := m.emails[email]; exists {
\t\treturn db.User{}, db.ErrDuplicate
\t}
\tu := db.User{
\t\tID: uuid.NewString(), Email: email, FullName: fullName,
\t\tHashedPassword: hashed, IsActive: true, CreatedAt: time.Now().UTC(),
\t}
\tm.users[u.ID] = u
\tm.emails[email] = u.ID
\treturn u, nil
}

func (m *memRepo) CreateRefreshToken(_ context.Context, userID, jti string, expiresAt time.Time) error {
\tm.mu.Lock()
\tdefer m.mu.Unlock()
\tm.tokens[jti] = db.RefreshToken{ID: uuid.NewString(), UserID: userID, Jti: jti, ExpiresAt: expiresAt}
\treturn nil
}

func (m *memRepo) FindRefreshToken(_ context.Context, jti string) (db.RefreshToken, error) {
\tm.mu.Lock()
\tdefer m.mu.Unlock()
\tt, ok := m.tokens[jti]
\tif !ok {
\t\treturn db.RefreshToken{}, db.ErrNotFound
\t}
\treturn t, nil
}

func (m *memRepo) RevokeRefreshTokenIfActive(_ context.Context, jti string) (bool, error) {
\tm.mu.Lock()
\tdefer m.mu.Unlock()
\tt, ok := m.tokens[jti]
\tif !ok || t.Revoked {
\t\treturn false, nil
\t}
\tt.Revoked = true
\tm.tokens[jti] = t
\treturn true, nil
}

func testRouter() http.Handler {
\tcfg := config.Config{
\t\tEnvironment: "test",
\t\tClientURL:   "http://localhost:3000",
\t\tJWTSecret:   "test-secret-that-is-at-least-32-characters-long",
\t\tAccessTTL:   15 * time.Minute,
\t\tRefreshTTL:  7 * 24 * time.Hour,
\t}
\treturn NewRouter(cfg, newMemRepo())
}

func postJSON(h http.Handler, path string, body any) *httptest.ResponseRecorder {
\tb, _ := json.Marshal(body)
\treq := httptest.NewRequest(http.MethodPost, path, bytes.NewReader(b))
\treq.Header.Set("Content-Type", "application/json")
\treq.RemoteAddr = "127.0.0.1:1234"
\tw := httptest.NewRecorder()
\th.ServeHTTP(w, req)
\treturn w
}

func TestAuthAndUsersFlow(t *testing.T) {
\th := testRouter()

\t// Health + readiness
\tw := httptest.NewRecorder()
\th.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/health", nil))
\tif w.Code != http.StatusOK {
\t\tt.Fatalf("health = %d", w.Code)
\t}
\tif w.Header().Get("X-Content-Type-Options") != "nosniff" {
\t\tt.Fatalf("missing security header")
\t}

\t// Protected routes reject anonymous
\tw = httptest.NewRecorder()
\th.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/users", nil))
\tif w.Code != http.StatusUnauthorized {
\t\tt.Fatalf("users unauth = %d", w.Code)
\t}

\t// Validation
\tif postJSON(h, "/api/auth/signup", map[string]string{"email": "bad", "full_name": "", "password": "123"}).Code != http.StatusBadRequest {
\t\tt.Fatalf("expected 400 on invalid signup")
\t}

\tsignup := map[string]string{"email": "ada@example.com", "full_name": "Ada Lovelace", "password": "correct-horse-battery"}
\tif w = postJSON(h, "/api/auth/signup", signup); w.Code != http.StatusCreated {
\t\tt.Fatalf("signup = %d: %s", w.Code, w.Body.String())
\t}
\tif postJSON(h, "/api/auth/signup", signup).Code != http.StatusConflict {
\t\tt.Fatalf("expected 409 on duplicate email")
\t}
\tif postJSON(h, "/api/auth/login", map[string]string{"email": "ada@example.com", "password": "wrong"}).Code != http.StatusUnauthorized {
\t\tt.Fatalf("expected 401 on bad password")
\t}

\tw = postJSON(h, "/api/auth/login", map[string]string{"email": "ada@example.com", "password": "correct-horse-battery"})
\tif w.Code != http.StatusOK {
\t\tt.Fatalf("login = %d", w.Code)
\t}
\tvar pair tokenPair
\tif err := json.Unmarshal(w.Body.Bytes(), &pair); err != nil {
\t\tt.Fatal(err)
\t}

\t// /me
\treq := httptest.NewRequest(http.MethodGet, "/api/auth/me", nil)
\treq.Header.Set("Authorization", "Bearer "+pair.AccessToken)
\tw = httptest.NewRecorder()
\th.ServeHTTP(w, req)
\tif w.Code != http.StatusOK {
\t\tt.Fatalf("me = %d", w.Code)
\t}

\t// Refresh rotation + replay rejection
\tw = postJSON(h, "/api/auth/refresh", map[string]string{"refresh_token": pair.RefreshToken})
\tif w.Code != http.StatusOK {
\t\tt.Fatalf("refresh = %d", w.Code)
\t}
\tvar rotated tokenPair
\t_ = json.Unmarshal(w.Body.Bytes(), &rotated)
\tif postJSON(h, "/api/auth/refresh", map[string]string{"refresh_token": pair.RefreshToken}).Code != http.StatusUnauthorized {
\t\tt.Fatalf("replayed refresh token must fail")
\t}

\t// Logout revokes active refresh token
\tif postJSON(h, "/api/auth/logout", map[string]string{"refresh_token": rotated.RefreshToken}).Code != http.StatusOK {
\t\tt.Fatalf("logout failed")
\t}
\tif postJSON(h, "/api/auth/refresh", map[string]string{"refresh_token": rotated.RefreshToken}).Code != http.StatusUnauthorized {
\t\tt.Fatalf("logged-out refresh token must fail")
\t}
}
`,
    [`server/cmd/api/main.go`]: `package main

import (
\t"context"
\t"errors"
\t"log/slog"
\t"net/http"
\t"os"
\t"os/signal"
\t"syscall"
\t"time"

\t"${mod}/internal/config"
\t"${mod}/internal/db"
\t"${mod}/internal/server"
)

func main() {
\tlogger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
\tslog.SetDefault(logger)

\tcfg, err := config.Load()
\tif err != nil {
\t\tlogger.Error("invalid config", "err", err)
\t\tos.Exit(1)
\t}

\tctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
\tdefer stop()

\tconnCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
\tdefer cancel()
\tpool, err := db.Connect(connCtx, cfg.DatabaseURL)
\tif err != nil {
\t\tlogger.Error("database connection failed", "err", err)
\t\tos.Exit(1)
\t}
\tdefer pool.Close()

\tif cfg.AutoCreateTables {
\t\tif err := db.EnsureTables(connCtx, pool); err != nil {
\t\t\tlogger.Error("schema bootstrap failed", "err", err)
\t\t\tos.Exit(1)
\t\t}
\t}

\tsrv := &http.Server{
\t\tAddr:         ":" + cfg.Port,
\t\tHandler:      server.NewRouter(cfg, db.NewPostgresRepo(pool)),
\t\tReadTimeout:  10 * time.Second,
\t\tWriteTimeout: 10 * time.Second,
\t\tIdleTimeout:  60 * time.Second,
\t}

\tgo func() {
\t\tlogger.Info("API listening", "addr", "http://localhost:"+cfg.Port)
\t\tif err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
\t\t\tlogger.Error("server error", "err", err)
\t\t\tos.Exit(1)
\t\t}
\t}()

\t<-ctx.Done()
\tlogger.Info("shutting down")
\tshutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 10*time.Second)
\tdefer shutdownCancel()
\t_ = srv.Shutdown(shutdownCtx)
}
`,
    [`server/Dockerfile`]: `FROM golang:1.24-alpine AS build
WORKDIR /app
COPY go.mod go.sum* ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -o /api ./cmd/api

FROM alpine:3.21
RUN adduser -D appuser
USER appuser
COPY --from=build /api /api
EXPOSE 5000
CMD ["/api"]
`,
    [`server/.env.example`]: `# Copy to server/.env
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
    [`docker-compose.yml`]: `services:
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

export function goChiReadme(o: ProjectOptions): string {
  const pm = o.packageManager;
  return `# ${o.projectName}

Scaffolded with **stackit** — \`go-chi-sqlc\` (Go \`chi\` + \`pgx\` + \`sqlc\` + \`goose\` + Next.js App Router).

Idiomatic stdlib \`net/http\` API with Argon2id password hashing, JWT access/refresh rotation,
structured JSON \`log/slog\` logs, rate limiting, security headers, graceful shutdown,
pre-generated \`sqlc\` query code, \`goose\` migrations, and \`go test\` coverage.

## Quickstart

\`\`\`bash
cd ${o.projectName}
cp .env.example server/.env
docker compose up -d          # Postgres on 127.0.0.1:5432
${runScript(pm, "dev")}       # Go API :5000 + Next.js :3000
\`\`\`

- Client: http://localhost:3000
- API: http://localhost:5000/api/health
- Readiness: http://localhost:5000/api/health/ready

> Optional CLIs: install \`sqlc\` to regenerate \`server/internal/db/sqlc\` after editing
> SQL queries, and \`goose\` to apply \`server/migrations/*.sql\` in production.
`;
}
