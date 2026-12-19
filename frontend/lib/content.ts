import { SPONSOR_PAYMENT_HREF, SPONSOR_PRICE } from "./sponsors";

export type StackCategory = "js-ts" | "systems" | "python" | "enterprise" | "mobile";

export interface Stack {
  id: string;
  label: string;
  category: StackCategory;
  folder: string;
  devCmd: string;
  preview: string;
  tagline: string;
  backend: string;
  database: string;
  runtime: string;
  command: string;
  files: { path: string; note: string }[];
  highlight: string[];
}

export const STACK_CATEGORIES: { id: "all" | StackCategory; label: string }[] = [
  { id: "all", label: "All" },
  { id: "js-ts", label: "JS / TS" },
  { id: "systems", label: "Go / Rust" },
  { id: "python", label: "Python" },
  { id: "enterprise", label: "Enterprise" },
  { id: "mobile", label: "Mobile" },
];

export const STACKS: Stack[] = [
  {
    id: "mern",
    label: "MERN",
    category: "js-ts",
    folder: "my-app",
    devCmd: "bun run dev",
    preview: "→ frontend :5173 · api :5000 · health /api/health",
    tagline: "MongoDB + Express + React — the classic, minus the boilerplate pain.",
    backend: "Express + Mongoose",
    database: "MongoDB",
    runtime: "Bun / Node",
    command: "bunx create-stackit-app@latest create my-app --stack mern --language typescript --runtime bun --pm bun -y",
    files: [
      { path: "client/src/App.tsx", note: "demo page wired to the API" },
      { path: "server/src/app.ts", note: "app factory + middleware" },
      { path: "server/src/models/user.ts", note: "mongoose schema" },
      { path: "server/src/routes/users.ts", note: "CRUD routes + zod" },
      { path: "docker-compose.yml", note: "one-command Mongo" },
    ],
    highlight: ["most popular", "TS-first"],
  },
  {
    id: "pern",
    label: "PERN",
    category: "js-ts",
    folder: "shop-api",
    devCmd: "pnpm run dev",
    preview: "→ frontend :5173 · api :5000 · health /api/health",
    tagline: "PostgreSQL + Express + React — relational data done right.",
    backend: "Express + pg",
    database: "PostgreSQL",
    runtime: "Bun / Node",
    command: "bunx create-stackit-app@latest create shop-api --stack pern --language typescript --runtime node --pm pnpm -y",
    files: [
      { path: "client/src/App.tsx", note: "demo page wired to the API" },
      { path: "server/src/app.ts", note: "app factory + middleware" },
      { path: "server/src/config/db.ts", note: "pg pool + health check" },
      { path: "server/src/models/user.ts", note: "SQL DDL in code" },
      { path: "docker-compose.yml", note: "one-command Postgres" },
    ],
    highlight: ["SQL", "production-ready"],
  },
  {
    id: "hono-pg",
    label: "Hono + PG",
    category: "js-ts",
    folder: "edge-api",
    devCmd: "bun run dev",
    preview: "→ frontend :5173 · api :5000 · health /api/health",
    tagline: "Edge-ready Hono API + Postgres — tiny, fast, modern.",
    backend: "Hono + zod-validator",
    database: "PostgreSQL",
    runtime: "Bun-native / Node",
    command: "bunx create-stackit-app@latest create edge-api --stack hono-pg --language typescript --runtime bun --pm bun -y",
    files: [
      { path: "client/src/App.tsx", note: "demo page wired to the API" },
      { path: "server/src/app.ts", note: "hono app + cors + logger" },
      { path: "server/src/index.ts", note: "Bun.serve / node-server" },
      { path: "server/src/routes/users.ts", note: "typed validators" },
      { path: "docker-compose.yml", note: "one-command Postgres" },
    ],
    highlight: ["edge-ready", "fastest cold start"],
  },
  {
    id: "elysia-drizzle",
    label: "Elysia + Drizzle",
    category: "js-ts",
    folder: "elysia-app",
    devCmd: "bun run dev",
    preview: "→ frontend :3000 · api :5000 · swagger /swagger",
    tagline: "Bun-native Elysia + Drizzle ORM with Argon2id auth, rate limits and Swagger UI.",
    backend: "Elysia + Drizzle ORM",
    database: "PostgreSQL",
    runtime: "Bun 1.2+",
    command: "bunx create-stackit-app@latest create elysia-app --stack elysia-drizzle -y",
    files: [
      { path: "server/src/app.ts", note: "CORS, headers, Swagger UI" },
      { path: "server/src/core/security.ts", note: "Bun.password Argon2id + JWT" },
      { path: "server/src/db/schema.ts", note: "Drizzle schema + migration" },
      { path: "server/tests/app.test.ts", note: "bun test e2e on SQLite" },
      { path: "client/app/page.tsx", note: "working sign-in UI" },
    ],
    highlight: ["real auth", "Bun-native", "OpenAPI"],
  },
  {
    id: "nestjs",
    label: "NestJS + Next.js",
    category: "js-ts",
    folder: "nest-api",
    devCmd: "npm run dev",
    preview: "→ frontend :3000 · api :5000 · health /api/health",
    tagline: "Typed Node API with real auth — Nest modules, TypeORM, JWT rotation, done.",
    backend: "NestJS + TypeORM",
    database: "PostgreSQL",
    runtime: "Node 20+",
    command: "bunx create-stackit-app@latest create nest-api --stack nestjs -y",
    files: [
      { path: "server/src/auth/auth.service.ts", note: "argon2 + JWT rotation" },
      { path: "server/src/auth/jwt-auth.guard.ts", note: "guard-backed /me" },
      { path: "server/src/users/user.entity.ts", note: "TypeORM entity" },
      { path: "server/test/app.e2e-spec.ts", note: "Jest e2e on SQLite" },
      { path: "client/app/page.tsx", note: "working sign-in UI" },
    ],
    highlight: ["real auth", "Nest DI"],
  },
  {
    id: "go-fiber",
    label: "Go + Fiber",
    category: "systems",
    folder: "go-api",
    devCmd: "make dev",
    preview: "→ frontend :5173 · api :5000 · health /api/health",
    tagline: "Go Fiber API + React — raw speed with a Postgres upgrade path.",
    backend: "Fiber + pgx (optional)",
    database: "Postgres-ready",
    runtime: "Go 1.24+",
    command: "bunx create-stackit-app@latest create go-api --stack go-fiber -y",
    files: [
      { path: "client/src/App.tsx", note: "demo page wired to the API" },
      { path: "server/cmd/api/main.go", note: "entrypoint" },
      { path: "server/internal/handlers/", note: "health + users" },
      { path: "server/internal/db/db.go", note: "optional pgx pool" },
      { path: "Makefile", note: "tidy / dev / build" },
    ],
    highlight: ["blazing fast", "single binary"],
  },
  {
    id: "go-chi-sqlc",
    label: "Go chi + sqlc",
    category: "systems",
    folder: "chi-api",
    devCmd: "npm run dev",
    preview: "→ frontend :3000 · api :5000 · health /api/health",
    tagline: "Idiomatic net/http Go with chi, sqlc, goose migrations, slog and real auth.",
    backend: "chi + pgx + sqlc",
    database: "PostgreSQL",
    runtime: "Go 1.24+",
    command: "bunx create-stackit-app@latest create chi-api --stack go-chi-sqlc -y",
    files: [
      { path: "server/internal/server/server.go", note: "routes, headers, rate limit" },
      { path: "server/internal/security/security.go", note: "Argon2id + HS256 JWT" },
      { path: "server/internal/db/sqlc/", note: "pre-generated sqlc queries" },
      { path: "server/migrations/00001_initial.sql", note: "goose migration" },
      { path: "client/app/page.tsx", note: "working sign-in UI" },
    ],
    highlight: ["real auth", "idiomatic Go", "sqlc"],
  },
  {
    id: "axum-sqlx",
    label: "Rust Axum + SQLx",
    category: "systems",
    folder: "axum-api",
    devCmd: "npm run dev",
    preview: "→ frontend :3000 · api :5000 · health /api/health",
    tagline: "Memory-safe Rust Axum API with SQLx, Argon2, JWT rotation and tracing.",
    backend: "Axum 0.8 + SQLx",
    database: "PostgreSQL",
    runtime: "Rust 1.80+",
    command: "bunx create-stackit-app@latest create axum-api --stack axum-sqlx -y",
    files: [
      { path: "server/src/routes.rs", note: "CORS, tracing, security headers" },
      { path: "server/src/security.rs", note: "Argon2 + JWT HS256" },
      { path: "server/src/repository.rs", note: "SQLx + atomic revocation" },
      { path: "server/tests/api.rs", note: "cargo test integration suite" },
      { path: "client/app/page.tsx", note: "working sign-in UI" },
    ],
    highlight: ["real auth", "Rust", "zero warnings"],
  },
  {
    id: "fastapi",
    label: "FastAPI + Next.js",
    category: "python",
    folder: "my-api",
    devCmd: "npm run dev",
    preview: "→ frontend :3000 · api :5000 · docs /docs",
    tagline: "Typed Python API with real auth — sign up, sign in, protected routes, done.",
    backend: "FastAPI + SQLAlchemy 2",
    database: "PostgreSQL",
    runtime: "Python 3.11+",
    command: "bunx create-stackit-app@latest create my-api --stack fastapi -y",
    files: [
      { path: "server/app/api/routes/auth.py", note: "signup · login · refresh · me" },
      { path: "server/app/services/auth.py", note: "argon2 + JWT rotation" },
      { path: "server/alembic/versions/", note: "initial migration" },
      { path: "server/tests/test_auth.py", note: "auth flow on SQLite" },
      { path: "client/app/page.tsx", note: "working sign-in UI" },
    ],
    highlight: ["real auth", "typed end to end"],
  },
  {
    id: "spring-boot",
    label: "Spring Boot 3",
    category: "enterprise",
    folder: "spring-api",
    devCmd: "npm run dev",
    preview: "→ frontend :3000 · api :5000 · swagger /swagger-ui.html",
    tagline: "Java 21 + Spring Boot 3.4 with Spring Security, Flyway, RBAC and Swagger UI.",
    backend: "Spring Boot 3 + JPA",
    database: "PostgreSQL",
    runtime: "Java 21+",
    command: "bunx create-stackit-app@latest create spring-api --stack spring-boot -y",
    files: [
      { path: "server/src/main/java/.../SecurityConfig.java", note: "stateless JWT filter chain" },
      { path: "server/src/main/java/.../UsersController.java", note: "RBAC ADMIN route example" },
      { path: "server/src/main/resources/db/migration/", note: "Flyway V1 migration" },
      { path: "server/src/test/java/.../AuthFlowTest.java", note: "MockMvc test on H2" },
      { path: "client/app/page.tsx", note: "working sign-in UI" },
    ],
    highlight: ["real auth", "RBAC", "Flyway"],
  },
  {
    id: "laravel",
    label: "Laravel 12 API",
    category: "enterprise",
    folder: "laravel-api",
    devCmd: "npm run dev",
    preview: "→ frontend :3000 · api :5000 · mailpit :8025",
    tagline: "Laravel 12 API with JWT rotation, Form Requests, API Resources and Mailpit.",
    backend: "Laravel 12 + Eloquent",
    database: "PostgreSQL",
    runtime: "PHP 8.3+",
    command: "bunx create-stackit-app@latest create laravel-api --stack laravel -y",
    files: [
      { path: "server/app/Http/Controllers/AuthController.php", note: "atomic JWT rotation" },
      { path: "server/app/Http/Requests/", note: "Form Request validation" },
      { path: "server/app/Http/Resources/UserResource.php", note: "typed API resource" },
      { path: "docker-compose.yml", note: "Postgres + Mailpit" },
      { path: "client/app/page.tsx", note: "working sign-in UI" },
    ],
    highlight: ["real auth", "Mailpit", "PHP 8.3"],
  },
  {
    id: "dotnet-nextjs",
    label: "ASP.NET Core 9",
    category: "enterprise",
    folder: "dotnet-api",
    devCmd: "npm run dev",
    preview: "→ frontend :3000 · api :5000 · docs /scalar/v1",
    tagline: ".NET 9 Minimal APIs with EF Core, Scalar OpenAPI UI, JWT rotation and xUnit.",
    backend: ".NET 9 + EF Core",
    database: "PostgreSQL",
    runtime: ".NET 9 SDK",
    command: "bunx create-stackit-app@latest create dotnet-api --stack dotnet-nextjs -y",
    files: [
      { path: "server/Api/Program.cs", note: "Minimal APIs + ExecuteUpdateAsync" },
      { path: "server/Api/Data/AppDbContext.cs", note: "EF Core schema + cascade" },
      { path: "server/Api/Security/JwtService.cs", note: "HS256 JWT service" },
      { path: "server/Api.Tests/AuthFlowTests.cs", note: "xUnit WebApplicationFactory" },
      { path: "client/app/page.tsx", note: "working sign-in UI" },
    ],
    highlight: ["real auth", "Scalar UI", "xUnit"],
  },
  {
    id: "rails-nextjs",
    label: "Rails 8 API",
    category: "enterprise",
    folder: "rails-api",
    devCmd: "npm run dev",
    preview: "→ frontend :3000 · api :5000 · health /api/health",
    tagline: "Ruby on Rails 8 API with Solid Queue (no Redis!), JWT rotation and RSpec.",
    backend: "Rails 8 + ActiveRecord",
    database: "PostgreSQL",
    runtime: "Ruby 3.3+",
    command: "bunx create-stackit-app@latest create rails-api --stack rails-nextjs -y",
    files: [
      { path: "server/app/controllers/api/auth_controller.rb", note: "bcrypt + atomic JWT" },
      { path: "server/app/jobs/welcome_email_job.rb", note: "Solid Queue background job" },
      { path: "server/db/migrate/", note: "ActiveRecord migration" },
      { path: "server/spec/requests/auth_spec.rb", note: "RSpec request specs" },
      { path: "client/app/page.tsx", note: "working sign-in UI" },
    ],
    highlight: ["real auth", "Solid Queue", "RSpec"],
  },
  {
    id: "expo-api",
    label: "Expo + Hono API",
    category: "mobile",
    folder: "mobile-app",
    devCmd: "bun run dev",
    preview: "→ expo metro bundler · api :5000 (LAN ready)",
    tagline: "React Native (Expo) mobile app with SecureStore auth + Hono/Drizzle API.",
    backend: "Hono + Drizzle ORM",
    database: "PostgreSQL",
    runtime: "Bun + Node",
    command: "bunx create-stackit-app@latest create mobile-app --stack expo-api -y",
    files: [
      { path: "mobile/App.tsx", note: "sign in / sign up / profile" },
      { path: "mobile/src/lib/api.ts", note: "expo-secure-store + refresh" },
      { path: "server/src/app.ts", note: "Hono API + JWT rotation" },
      { path: "server/src/db/schema.ts", note: "Drizzle schema + migration" },
      { path: "server/tests/app.test.ts", note: "bun test e2e on SQLite" },
    ],
    highlight: ["mobile", "SecureStore", "real auth"],
  },
];

export interface Feature {
  icon: string;
  title: string;
  body: string;
}

export const FEATURES: Feature[] = [
  {
    icon: "layers",
    title: "Best-practice layouts",
    body: "Layered backends — routes, controllers, services, models, middlewares, config. No dumping everything in index.js, ever.",
  },
  {
    icon: "zap",
    title: "10 ecosystems, one CLI",
    body: "Node, Bun, Go, Python, Rust, Java, PHP, .NET, Ruby and React Native Expo — tailored scripts, tests and Dockerfiles per stack.",
  },
  {
    icon: "shield",
    title: "Real auth & hardening",
    body: "Argon2/BCrypt hashing, JWT access/refresh with atomic conditional revocation, prod secret checks, rate limits and security headers.",
  },
  {
    icon: "database",
    title: "Databases with one command",
    body: "docker-compose.yml with localhost-bound Mongo or Postgres (plus Mailpit for Laravel). Copy .env.example, compose up, done.",
  },
  {
    icon: "terminal",
    title: "Flags-first CLI",
    body: "Fully non-interactive with -y and --stack/--language/--runtime/--pm. Perfect for scripts, CI and dotfiles.",
  },
  {
    icon: "package",
    title: "Monorepo that just runs",
    body: "client/ (or mobile/) + server/ with concurrently wired dev. One command boots the full stack with /api already proxied.",
  },
];

export interface Faq {
  q: string;
  a: string;
  links?: { label: string; href: string }[];
}

export const FAQS: Faq[] = [
  {
    q: "How is this different from create-next-app or degit templates?",
    a: "Those give you one frontend. stackit scaffolds the whole full-stack repo — Vite + React, Next.js or Expo mobile client, a layered API backend, database wiring, Docker, auth, tests and env files — across 14 stacks and 9 languages from one CLI.",
  },
  {
    q: "Do I need every runtime installed?",
    a: "No — only the runtime for the stack you pick. The CLI checks your machine before writing files and prints an exact install hint if something is missing.",
  },
  {
    q: "Which stacks ship full authentication?",
    a: "Ten deep stacks ship real auth out of the box (FastAPI, NestJS, Elysia + Drizzle, Go chi + sqlc, Rust Axum + SQLx, Expo + Hono, Spring Boot 3, Laravel 12, ASP.NET Core 9, and Rails 8) — with password hashing, JWT access/refresh rotation, atomic revocation, and a working client UI.",
  },
  {
    q: "Does it install dependencies for me?",
    a: "Yes by default — root, client/mobile and server (or go mod tidy / uv / composer / bundle when available), plus git init. Pass --no-install / --no-git to skip either.",
  },
  {
    q: "Can I use it in scripts and CI?",
    a: "That's what -y is for. Every prompt has a flag: --stack, --language, --runtime, --pm. Invalid combos are rejected cleanly instead of generating something broken.",
  },
  {
    q: "Is stackit published to npm?",
    a: "Yes! Run bunx create-stackit-app@latest create my-app --stack mern -y (or npx). Prefer a global install? npm install -g create-stackit-app gives you the stackit command everywhere.",
  },
  {
    q: "How do I sponsor stackit?",
    a: `Sponsor slots are ${SPONSOR_PRICE} one-time on Buy Me a Coffee. What you get: your logo tile on this page plus a link to your site. Click any open slot — it opens a pre-filled email. Send your logo, name and link, pay ${SPONSOR_PRICE} on Buy Me a Coffee, then email the receipt. Your logo goes live within an hour.`,
    links: [
      { label: "Pick an open slot", href: "#sponsors" },
      { label: `Pay ${SPONSOR_PRICE} on Buy Me a Coffee`, href: SPONSOR_PAYMENT_HREF },
    ],
  },
];

export interface Flag {
  flag: string;
  values: string;
  def: string;
}

export const FLAGS: Flag[] = [
  { flag: "[project-name]", values: "my-app (lowercase, - _)", def: "prompt" },
  {
    flag: "--stack",
    values:
      "mern | pern | hono-pg | elysia-drizzle | nestjs | go-fiber | go-chi-sqlc | axum-sqlx | fastapi | spring-boot | laravel | dotnet-nextjs | rails-nextjs | expo-api",
    def: "prompt (mern with -y)",
  },
  {
    flag: "--language",
    values: "typescript | javascript (auto-set for Go/Python/Rust/Java/PHP/C#/Ruby stacks)",
    def: "prompt (typescript with -y)",
  },
  {
    flag: "--runtime",
    values: "node | bun (auto-set for single-runtime stacks)",
    def: "prompt (stack default with -y)",
  },
  { flag: "--pm", values: "npm | pnpm | yarn | bun", def: "bun if runtime is bun, else npm" },
  { flag: "-y, --yes", values: "skip all prompts", def: "off" },
  { flag: "--no-install", values: "skip dependency install", def: "install" },
  { flag: "--no-git", values: "skip git init", def: "init" },
];

export const SCAFFOLD_OUTPUT = `✔ Environment looks good
✔ Scaffolded 35 files → /home/you/elysia-app
✔ Done! elysia-app (elysia-drizzle, typescript, bun)

Next steps:
  $ cd elysia-app
  $ cp .env.example server/.env
  $ docker compose up -d
  $ bun run dev  # Elysia :5000 + Next.js :3000`;

export const DEMO_API = `// client/src/lib/api.ts — generated
export function getHealth(): Promise<Health> {
  return req<Health>("/api/health"); // → { status: "ok", uptime: 12 }
}`;
