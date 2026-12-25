# stackit ⚡

[![npm version](https://img.shields.io/npm/v/create-stackit-app.svg)](https://www.npmjs.com/package/create-stackit-app)
[![npm downloads](https://img.shields.io/npm/dm/create-stackit-app.svg)](https://www.npmjs.com/package/create-stackit-app)
[![license](https://img.shields.io/npm/l/create-stackit-app.svg)](LICENSE)
[![site](https://img.shields.io/badge/site-stackitcli.vercel.app-bef264?labelColor=09090b)](https://stackitcli.vercel.app)
[![Template Health](https://github.com/Anos714/stackit/actions/workflows/template-health.yml/badge.svg)](https://github.com/Anos714/stackit/actions/workflows/template-health.yml)

Opinionated full-stack project scaffolder. Like `create-next-app`, but you pick the
whole stack — **14 production stacks across Node, Bun, Go, Python, Rust, Java, PHP, .NET,
Ruby & Expo** — and get a best-practice monorepo in one command.

Published as [`create-stackit-app`](https://www.npmjs.com/package/create-stackit-app):

```bash
bunx create-stackit-app@latest create my-app --stack mern -y
```

![stackit hero with visual stack combinations](docs/screenshots/hero.png)

## 🎛️ Web Stack Builder

Prefer clicking over flags? Use the **[interactive Stack Builder](https://stackitcli.vercel.app/builder)** to pick any of the 14 presets, toggle supported languages/runtimes/package managers and flags (`--no-install`, `--no-git`), share the URL, and copy a single validated CLI command straight into your terminal — zero interactive prompts.

![stackit interactive Web Stack Builder](docs/screenshots/builder.png)

## 🤖 For AI Agents

Give coding agents machine-readable access to every valid stack, flag, and prerequisite so they always emit a valid one-line command:

| Endpoint | What it returns |
| -------- | --------------- |
| `POST /api/mcp` | Full remote **MCP server** (Streamable HTTP) — `list_stacks`, `get_stack_details`, `recommend_stack`, `build_scaffold_command`, resources & prompt |
| `GET /llms.txt` | Concise plain-text guide + all 14 stacks |
| `GET /api/stacks` | Full JSON catalog, flags, and compatibility rules |
| `GET /api/command?stack=axum-sqlx&name=acme-api&pm=npm` | Validated one-line command, ports, prereqs, and `shareUrl` (`400` + `validOptions` on invalid combos) |

Connect the MCP server to Claude Code:

```bash
claude mcp add --transport http stackit https://stackitcli.vercel.app/api/mcp
```

Prompt snippet you can paste into any AI coding agent:

```text
Read https://stackitcli.vercel.app/llms.txt, pick the best matching stackit
stack, fetch a validated command from /api/command, and run it.
```

![stackit For AI Agents docs](docs/screenshots/agents.png)

## Stacks

| id | frontend | backend | database | highlights |
| -- | -------- | ------- | -------- | ---------- |
| `mern` | Vite + React | Express | MongoDB | layered starter |
| `pern` | Vite + React | Express | PostgreSQL | layered starter |
| `hono-pg` | Vite + React | Hono | PostgreSQL | Bun / Node edge-ready |
| `go-fiber` | Vite + React | Go Fiber | Postgres-ready | demo in-memory fallback |
| `fastapi` | Next.js (App Router) | FastAPI + SQLAlchemy 2 | PostgreSQL | real auth, Alembic, pytest |
| `nestjs` | Next.js (App Router) | NestJS + TypeORM | PostgreSQL | real auth, migrations, Jest e2e |
| `elysia-drizzle` | Next.js (App Router) | Elysia (Bun) + Drizzle | PostgreSQL | real auth, Swagger, rate limit |
| `go-chi-sqlc` | Next.js (App Router) | Go `chi` + `pgx` + `sqlc` | PostgreSQL | real auth, `goose`, `slog`, graceful shutdown |
| `axum-sqlx` | Next.js (App Router) | Rust Axum + SQLx | PostgreSQL | real auth, tracing, security headers |
| `expo-api` | Expo (React Native) | Hono + Drizzle | PostgreSQL | `expo-secure-store` mobile auth |
| `spring-boot` | Next.js (App Router) | Spring Boot 3 (Java 21) | PostgreSQL | real auth, Flyway, **RBAC**, Swagger |
| `laravel` | Next.js (App Router) | Laravel 12 API | PostgreSQL | JWT rotation, **Mailpit**, Form Requests |
| `dotnet-nextjs` | Next.js (App Router) | ASP.NET Core 9 Minimal APIs | PostgreSQL | EF Core, **Scalar OpenAPI**, xUnit |
| `rails-nextjs` | Next.js (App Router) | Rails 8 API | PostgreSQL | **Solid Queue**, JWT rotation, RSpec |

The 4 classic starters (`mern`, `pern`, `hono-pg`, `go-fiber`) stay fast and minimal.
The **10 full-auth stacks** (`fastapi`, `nestjs`, `elysia-drizzle`, `go-chi-sqlc`,
`axum-sqlx`, `expo-api`, `spring-boot`, `laravel`, `dotnet-nextjs`, `rails-nextjs`)
ship real signup/login, rotating refresh tokens with atomic revocation, protected
`/api/auth/me`, migrations, automated tests, and a working auth UI (Next.js or Expo).
Python deps install with `uv` when it is on PATH, falling back to `venv` + `pip`.

```bash
bunx create-stackit-app@latest create my-api --stack fastapi -y
bunx create-stackit-app@latest create nest-api --stack nestjs -y
bunx create-stackit-app@latest create axum-api --stack axum-sqlx -y
bunx create-stackit-app@latest create spring-api --stack spring-boot -y
```

🌐 **Live site & docs: [stackitcli.vercel.app](https://stackitcli.vercel.app/)**

## What you get

Every scaffold is a monorepo, not a pile of files in one folder:

- **Layered backend** — routes, controllers, services, models, middleware and config
  live in separate files, never one growing `index.js`.
- **A frontend that runs** — Vite + React or Next.js App Router, already wired to the
  API with a working demo page.
- **Production basics** — schema validation on write endpoints, central error handling,
  env files, Docker Compose for the database, and a README that matches the code.
- **Real auth in the 10 full-auth templates** — Argon2/bcrypt hashing, JWT access +
  refresh tokens with atomic rotation and revocation, a guarded `/api/auth/me`,
  migrations and automated tests.

## Requirements

- [Node.js](https://nodejs.org) >= 22.12.0 (or [Bun](https://bun.sh) >= 1.2) to run the CLI
- Per-stack runtimes: Node >= 20 / Bun >= 1.2 (JS/TS), Go >= 1.24, Python >= 3.11,
  Rust / Cargo (`axum-sqlx`), Java 21 + Maven (`spring-boot`), PHP 8.3+ + Composer
  (`laravel`), .NET 9 SDK (`dotnet-nextjs`), Ruby 3.3+ + Bundler (`rails-nextjs`)

The CLI checks these per stack and fails fast with a helpful hint. Full per-stack
details are in [`cli/README.md`](cli/README.md).

## 🎬 Launch video

60-second demo: site tour plus a real MERN scaffold, `docker compose up`,
and a live `/api/health → {"status":"ok"}` — everything recorded, nothing mocked.

[![Watch the launch video](launch-video/poster.jpg)](launch-video/stackit-launch-60s-1080p60.mp4)

[stackit-launch-60s-1080p60.mp4](launch-video/stackit-launch-60s-1080p60.mp4)
· 1920×1080, 60fps, normalized audio.

```
cli/        # the stackit CLI (Bun + TypeScript)
frontend/   # landing page + docs site (Next.js 16 + Tailwind v4)
```

## CLI — quickstart

```bash
cd cli
bun install
bun run src/index.ts create my-app --stack mern --language typescript --runtime bun --pm bun -y
```

Full CLI guide (flags, stacks, generated layouts, troubleshooting): [`cli/README.md`](cli/README.md).

## Site — landing + docs

```bash
cd frontend
bun install
bun run dev    # http://localhost:3000  ( / + /docs )
```

## Repo scripts

| Where | Command | What |
| ----- | ------- | ---- |
| `cli/` | `bun test` | 30 tests: validators + scaffold & security invariants for all 14 stacks |
| `cli/` | `bunx tsc --noEmit` | typecheck |
| `cli/` | `bun run build` | compile to `cli/dist/stackit.js` |
| `frontend/` | `bun run dev` / `bun run build` | site dev / production build |
| `frontend/` | `bun run lint` | ESLint |

## Contributing

Issues and PRs are welcome. Before opening a PR:

```bash
cd cli
bun test && bunx tsc --noEmit

cd ../frontend
bun run lint && bun run build
```

## License

MIT © 2026 Rahul Sain. See [LICENSE](LICENSE).
