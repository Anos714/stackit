import { ArrowLeft, ArrowRight, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { CodeBlock } from "../../components/CodeBlock";
import { DocsSidebar, ReadingProgress } from "../../components/DocsChrome";
import { Reveal } from "../../components/Reveal";
import { FLAGS, STACKS } from "../../lib/content";

export const metadata = {
  title: "Docs — stackit",
  description: "How to install, use and understand stackit: commands, flags, stacks and generated structure.",
};

const SECTIONS = [
  { id: "install", label: "Installation" },
  { id: "quickstart", label: "Quickstart" },
  { id: "commands", label: "Commands & flags" },
  { id: "stacks", label: "Stacks" },
  { id: "agents", label: "For AI Agents" },
  { id: "structure", label: "Generated structure" },
  { id: "run", label: "Running it" },
  { id: "troubleshooting", label: "Troubleshooting" },
];

export default function DocsPage() {
  return (
    <div className="relative">
      <ReadingProgress />
      {/* backdrop */}
      <div className="bg-grid mask-fade-y pointer-events-none absolute inset-x-0 top-0 h-[480px]" aria-hidden />

      <div className="relative mx-auto max-w-6xl px-5 pb-24 pt-28 sm:px-8 sm:pt-32">
        <Reveal>
          <nav className="flex items-center gap-2 font-mono text-xs text-zinc-600" aria-label="Breadcrumb">
            <Link href="/" className="transition-colors hover:text-volt-300">
              home
            </Link>
            <span>/</span>
            <span className="text-zinc-400">docs</span>
          </nav>
          <h1 className="mt-4 font-display text-4xl font-semibold tracking-[-0.02em] text-zinc-50 sm:text-5xl">
            Documentation
          </h1>
          <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-zinc-400">
            Install it, scaffold with it, run what it generates. Everything below mirrors the
            CLI&apos;s real behavior.
          </p>
        </Reveal>

        <div className="mt-10 grid gap-10 lg:grid-cols-[230px_minmax(0,1fr)]">
          <aside className="hidden lg:block">
            <DocsSidebar sections={SECTIONS} />
          </aside>

          {/* mobile TOC */}
          <details className="rounded-xl border border-white/10 bg-white/[0.02] px-4 py-3 lg:hidden">
            <summary className="cursor-pointer font-mono text-[13px] text-zinc-300">
              On this page
            </summary>
            <nav className="mt-2 space-y-1 pb-1">
              {SECTIONS.map((s) => (
                <a
                  key={s.id}
                  href={`#${s.id}`}
                  className="block rounded-lg px-2 py-1.5 font-mono text-[13px] text-zinc-500 hover:text-volt-300"
                >
                  {s.label}
                </a>
              ))}
            </nav>
          </details>

          <div className="min-w-0 space-y-14">
          <DocSection id="install" kicker="install" title="Installation">
            <p>No setup needed — run it straight from the registry (Bun 1.2+ for the CLI itself is not even required this way):</p>
            <CodeBlock
              title="terminal"
              code={`bunx create-stackit-app@latest create my-app
# or with npm
npx create-stackit-app@latest create my-app`}
            />
            <p>Prefer a permanent command? Install once, use everywhere:</p>
            <CodeBlock
              title="terminal"
              code={`npm install -g create-stackit-app
stackit create my-app`}
            />
            <p>
              Running from source instead? Clone, install, and run from{" "}
              <code>cli/</code> — every <code>bunx …</code> command below becomes{" "}
              <code>bun run src/index.ts …</code>:
            </p>
            <CodeBlock
              title="terminal"
              code={`git clone https://github.com/Anos714/stackit.git stackit
cd stackit/cli
bun install`}
            />
            <p>
              Per-stack runtimes (Node 20+, Bun 1.2+, Go 1.24+, Python 3.11+, Rust/Cargo, Java 21 +
              Maven, PHP 8.3 + Composer, .NET 9 SDK, Ruby 3.3 + Bundler) are checked automatically
              before scaffolding.
            </p>
          </DocSection>

          <DocSection id="quickstart" kicker="quickstart" title="Quickstart">
            <p>Interactive mode asks 4 questions — stack, language, runtime, package manager:</p>
            <CodeBlock title="terminal" code={`bunx create-stackit-app@latest create my-app`} />
            <p>Fully non-interactive with flags (great for scripts and CI):</p>
            <CodeBlock
              title="terminal"
              code={`# MERN + Bun + TypeScript, zero prompts
bunx create-stackit-app@latest create my-app --stack mern --language typescript --runtime bun --pm bun -y

# PERN + Node + JavaScript, skip install & git (fastest)
bunx create-stackit-app@latest create shop-api --stack pern --language javascript --runtime node --pm npm -y --no-install --no-git

# Go + Fiber (language/runtime auto-resolve to go)
bunx create-stackit-app@latest create go-api --stack go-fiber -y

# FastAPI + Next.js with real auth (language/runtime auto-resolve to python)
bunx create-stackit-app@latest create my-api --stack fastapi -y

# NestJS + Next.js with real auth (language/runtime auto-resolve to typescript/node)
bunx create-stackit-app@latest create nest-api --stack nestjs -y

# Elysia + Drizzle (Bun-native + Swagger + Argon2id auth)
bunx create-stackit-app@latest create elysia-app --stack elysia-drizzle -y

# Go idiomatic (chi + pgx + sqlc + goose + Next.js)
bunx create-stackit-app@latest create chi-api --stack go-chi-sqlc -y

# Rust Axum + SQLx + Next.js
bunx create-stackit-app@latest create axum-api --stack axum-sqlx -y

# Spring Boot 3 (Java 21 + Spring Security + Flyway + RBAC)
bunx create-stackit-app@latest create spring-app --stack spring-boot -y

# Laravel 12 API + Mailpit + Next.js
bunx create-stackit-app@latest create laravel-app --stack laravel -y

# ASP.NET Core 9 Minimal APIs + EF Core + Scalar + Next.js
bunx create-stackit-app@latest create dotnet-app --stack dotnet-nextjs -y

# Ruby on Rails 8 API + Solid Queue + Next.js
bunx create-stackit-app@latest create rails-app --stack rails-nextjs -y

# Expo React Native + Hono/Drizzle Bun API
bunx create-stackit-app@latest create mobile-app --stack expo-api -y`}
            />
          </DocSection>

            <DocSection id="commands" kicker="commands" title="Commands & flags">
              <p>
                One command exists today — <code>create</code>. Flags always win over prompts;
                invalid combos are rejected instead of generating broken projects.
              </p>
              <div className="hidden overflow-hidden rounded-xl border border-white/10 sm:block">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-white/10 bg-volt-400/[0.06] font-mono text-[11px] uppercase tracking-widest text-zinc-400">
                        <th className="px-4 py-3">Flag</th>
                        <th className="px-4 py-3">Values</th>
                        <th className="px-4 py-3">Default</th>
                      </tr>
                    </thead>
                    <tbody>
                      {FLAGS.map((f) => (
                        <tr
                          key={f.flag}
                          className="border-b border-white/5 transition-colors last:border-0 hover:bg-volt-400/[0.03]"
                        >
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[13px] text-volt-300">
                            {f.flag}
                          </td>
                          <td className="px-4 py-3 text-zinc-400">{f.values}</td>
                          <td className="px-4 py-3 text-zinc-500">{f.def}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              {/* mobile: stacked cards */}
              <div className="space-y-2.5 sm:hidden">
                {FLAGS.map((f) => (
                  <div key={f.flag} className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
                    <p className="break-all font-mono text-[13px] text-volt-300">{f.flag}</p>
                    <dl className="mt-2 space-y-1 text-[13px]">
                      <div className="flex gap-2">
                        <dt className="w-16 shrink-0 text-zinc-600">values</dt>
                        <dd className="min-w-0 break-words text-zinc-400">{f.values}</dd>
                      </div>
                      <div className="flex gap-2">
                        <dt className="w-16 shrink-0 text-zinc-600">default</dt>
                        <dd className="min-w-0 break-words text-zinc-500">{f.def}</dd>
                      </div>
                    </dl>
                  </div>
                ))}
              </div>
            </DocSection>

            <DocSection id="stacks" kicker="stacks" title="Stacks">
              <p>Fourteen stacks, each a frontend (or Expo mobile app) plus a backend with its own database:</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {STACKS.map((s) => (
                  <div
                    key={s.id}
                    className="group rounded-xl border border-white/10 bg-white/[0.02] p-5 transition-all duration-300 hover:-translate-y-0.5 hover:border-volt-400/30"
                  >
                    <h3 className="font-display font-semibold text-zinc-50">{s.label}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-zinc-400">{s.tagline}</p>
                    <dl className="mt-3 space-y-1 font-mono text-xs">
                      <div className="flex gap-2">
                        <dt className="w-20 shrink-0 text-zinc-600">backend</dt>
                        <dd className="text-zinc-300">{s.backend}</dd>
                      </div>
                      <div className="flex gap-2">
                        <dt className="w-20 shrink-0 text-zinc-600">database</dt>
                        <dd className="text-zinc-300">{s.database}</dd>
                      </div>
                      <div className="flex gap-2">
                        <dt className="w-20 shrink-0 text-zinc-600">runtime</dt>
                        <dd className="text-zinc-300">{s.runtime}</dd>
                      </div>
                    </dl>
                  </div>
                ))}
              </div>
            </DocSection>

            <DocSection id="agents" kicker="agents" title="For AI Agents &amp; MCP">
              <p>
                Connect the full remote <strong>stackit MCP server</strong> (Streamable HTTP) to
                Claude, Antigravity, Codex, OpenCode, or Cursor — or query the REST endpoints
                directly:
              </p>
              <CodeBlock
                title="endpoints"
                lang="text"
                code={`POST https://stackitcli.vercel.app/api/mcp          # MCP server (4 tools, 2 resources, 1 prompt)
GET  https://stackitcli.vercel.app/llms.txt
GET  https://stackitcli.vercel.app/api/stacks
GET  https://stackitcli.vercel.app/api/command?stack=axum-sqlx&name=acme-api&pm=npm`}
              />
              <p>
                MCP tools exposed: <code>list_stacks</code>, <code>get_stack_details</code>,{" "}
                <code>recommend_stack</code>, and <code>build_scaffold_command</code>. Resources:{" "}
                <code>stackit://catalog</code>, <code>stackit://llms.txt</code>. Prompt:{" "}
                <code>scaffold_app</code>.
              </p>
              <CodeBlock
                title="Claude Code CLI"
                lang="bash"
                code={`claude mcp add --transport http stackit https://stackitcli.vercel.app/api/mcp`}
              />
              <CodeBlock
                title="Antigravity / Cursor mcp.json"
                lang="json"
                code={`{
  "mcpServers": {
    "stackit": { "serverUrl": "https://stackitcli.vercel.app/api/mcp" }
  }
}`}
              />
              <CodeBlock
                title="agent prompt"
                lang="text"
                code={`Read https://stackitcli.vercel.app/llms.txt, pick the best matching stackit
stack, fetch a validated command from /api/command, and run it.`}
              />
            </DocSection>

            <DocSection id="structure" kicker="structure" title="Generated structure">
              <p>JS stacks (mern / pern / hono-pg) share this layout — TypeScript just swaps extensions and adds tsconfigs:</p>
              <CodeBlock
                title="my-app/"
                lang="text"
                code={`my-app/
├── client/                  # Vite + React (proxies /api → :5000)
│   └── src/{App, main, lib/api}
├── server/                  # Express / Hono API
│   └── src/
│       ├── index.*          # entrypoint (env → connect → listen)
│       ├── app.*            # app factory (middleware + routes)
│       ├── config/          # env, db connection
│       ├── routes/          # health, users
│       ├── controllers/     # handlers (express)
│       ├── models/          # mongoose schema / SQL DDL
│       ├── middlewares/     # errorHandler, notFound, zod validation
│       └── utils/           # asyncHandler, ApiError
├── docker-compose.yml       # one-command Mongo / Postgres
└── .env.example`}
              />
              <p>Go + Fiber instead generates <code>server/cmd/api/main.go</code> plus <code className="break-all">server/internal/{"{config,db,handlers,middleware,models,routes}"}</code> and a Makefile.</p>
              <p>Go chi + sqlc uses idiomatic <code>chi</code> + <code>pgx</code> with pre-generated <code>sqlc</code> queries, <code>goose</code> SQL migrations, <code>slog</code> structured logging, Argon2id auth, JWT rotation and graceful shutdown.</p>
              <p>FastAPI ships a Python API in <code>server/app/</code> (<code>core · db · models · schemas · services · api</code>), Alembic migrations, a pytest suite and a Next.js (App Router) client that signs up, signs in and loads <code>/api/auth/me</code> through a <code>/api</code> rewrite.</p>
              <p>NestJS ships modules in <code>server/src/</code> (<code>auth · users · health · config · common · database</code>), TypeORM entities with a production migration, a Jest e2e suite on in-memory SQLite, and the same Next.js auth client talking to <code>:5000</code> through the <code>/api</code> rewrite.</p>
              <p>Elysia + Drizzle runs on Bun with <code>Bun.password</code> Argon2id, JWT rotation, rate limiting, Swagger UI at <code>/swagger</code>, a <code>bun test</code> SQLite e2e suite and the Next.js client.</p>
              <p>Rust Axum + SQLx pairs Axum 0.8 + SQLx 0.8 (rustls) + Argon2 + <code>tower-http</code> with integration tests and the Next.js client.</p>
              <p>Spring Boot 3 (Java 21) ships Spring Security 6, Flyway migrations, RBAC (<code>@PreAuthorize</code>), Swagger UI at <code>/swagger-ui.html</code> and MockMvc tests on H2.</p>
              <p>Laravel 12 API uses <code>firebase/php-jwt</code> with atomic refresh rotation, Form Requests, API Resources, Mailpit in Compose (<code>:8025</code>) and PHPUnit feature tests.</p>
              <p>.NET 9 Minimal APIs uses EF Core, Scalar OpenAPI at <code>/scalar/v1</code>, atomic token revocation via <code>ExecuteUpdateAsync</code> and xUnit tests on SQLite.</p>
              <p>Rails 8 API includes Solid Queue job scaffolding, bcrypt, JWT rotation, RSpec request specs and RuboCop config.</p>
              <p>Expo + API replaces <code>client/</code> with <code>mobile/</code> (Expo SDK 53, <code>expo-secure-store</code>, single-flight refresh) wired to a Bun Hono + Drizzle backend.</p>
            </DocSection>

            <DocSection id="run" kicker="run" title="Running it">
              <CodeBlock
                title="terminal"
                code={`cd my-app
cp .env.example server/.env   # fill in MONGO_URI / DATABASE_URL
docker compose up -d          # starts MongoDB / PostgreSQL
bun run dev                   # (or npm/pnpm/yarn run dev) → client + server`}
              />
              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  ["Frontend / Mobile", "Vite :5173 · Next.js :3000 · Expo Go"],
                  ["API & Docs", ":5000 · /swagger · /swagger-ui.html · /scalar/v1"],
                  ["Health & Mail", ":5000/api/health · Mailpit :8025 (Laravel)"],
                ].map(([k, v]) => (
                  <div
                    key={k}
                    className="rounded-xl border border-white/10 bg-black/40 p-4 transition-colors hover:border-volt-400/25"
                  >
                    <p className="font-mono text-[11px] uppercase tracking-widest text-zinc-500">{k}</p>
                    <p className="mt-1 break-all font-mono text-[13px] text-volt-300">{v}</p>
                  </div>
                ))}
              </div>
              <p>
                Go stacks: <code>cd server && go mod tidy && go run ./cmd/api</code>, or everything
                via <code>make dev</code>. Without <code>DATABASE_URL</code> the API runs in demo
                mode (in-memory store); set it for real Postgres persistence. FastAPI stacks
                create their tables on boot in dev — set <code>AUTO_CREATE_TABLES=false</code> and
                run <code>npm run db:migrate</code> in production. NestJS stacks keep
                <code>TYPEORM_SYNC=true</code> in dev; set it to <code>false</code> and run{" "}
                <code>npm run db:migrate</code> in production. Python deps use{" "}
                <code>uv</code> when it is installed (<code>uv venv server/.venv</code> then{" "}
                <code>uv pip install --python server/.venv -r server/requirements-dev.txt</code>) and
                fall back to <code>python -m venv</code> + pip otherwise.
              </p>
            </DocSection>

            <DocSection id="troubleshooting" kicker="troubleshooting" title="Troubleshooting">
              <div className="space-y-3">
                <Note title="“X is not installed” before scaffolding">
                  The CLI checks the runtime your stack needs. Install what it names (it prints the
                  exact hint, e.g. Node LTS ≥ 20) and re-run. Package-manager gaps are warnings only.
                </Note>
                <Note title="Server exits: Missing env var …">
                  You skipped copying the env file. <code>cp .env.example server/.env</code> and fill
                  in <code>MONGO_URI</code> or <code>DATABASE_URL</code> — boot fails fast on purpose.
                </Note>
                <Note title="API connects nowhere / users endpoints 500">
                  The database isn&apos;t reachable. <code>docker compose up -d</code> from the project
                  root, then confirm the port (27017 mongo / 5432 postgres) matches your env.
                </Note>
                <Note title="Vite shows the demo page but “API: …” never loads">
                  The dev proxy points at <code>http://localhost:5000</code>. Make sure the server is
                  running, or set <code>VITE_API_URL</code> in <code>client/.env</code>.
                </Note>
                <Note title="Next.js shows “API offline” (auth-ready stacks)">
                  The rewrite in <code>client/next.config.ts</code> points at{" "}
                  <code>http://localhost:5000</code>. Start the API, or set{" "}
                  <code>API_URL</code> in <code>client/.env</code> and restart{" "}
                  <code>next dev</code>.
                </Note>
                <Note title="Optional tool warning (mvn / composer / bundle)">
                  If a build tool like Maven, Composer or Bundler isn&apos;t installed yet, the CLI
                  still lets you scaffold with a warning — install the missing tool (or use Docker)
                  before running install/dev commands inside <code>server/</code>.
                </Note>
              </div>
            </DocSection>

            {/* prev / next */}
            <Reveal>
              <div className="grid gap-3 sm:grid-cols-2">
                <Link
                  href="/#workflow"
                  className="group rounded-2xl border border-white/10 bg-white/[0.02] p-5 transition-all hover:border-volt-400/30"
                >
                  <p className="flex items-center gap-2 font-mono text-xs text-zinc-500">
                    <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-1" /> previous
                  </p>
                  <p className="mt-2 font-display font-semibold text-zinc-100">See the workflow</p>
                </Link>
                <Link
                  href="/#stacks"
                  className="group rounded-2xl border border-white/10 bg-white/[0.02] p-5 text-right transition-all hover:border-volt-400/30"
                >
                  <p className="flex items-center justify-end gap-2 font-mono text-xs text-zinc-500">
                    next <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                  </p>
                  <p className="mt-2 font-display font-semibold text-zinc-100">Pick a stack</p>
                </Link>
              </div>
            </Reveal>
          </div>
        </div>
      </div>
    </div>
  );
}

function DocSection({
  id,
  kicker,
  title,
  children,
}: {
  id: string;
  kicker: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-36">
      <Reveal>
        <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-volt-400">
          <span className="text-zinc-600">$ </span>
          {kicker}
        </p>
        <h2 className="mt-3 font-display text-2xl font-semibold tracking-[-0.015em] text-zinc-50 sm:text-3xl">
          {title}
        </h2>
        <div className="mt-5 space-y-4 text-[15px] leading-relaxed text-zinc-400 [&_code]:rounded [&_code]:bg-white/10 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[13px] [&_code]:text-volt-300 [&_p]:text-pretty">
          {children}
        </div>
      </Reveal>
    </section>
  );
}

function Note({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 rounded-xl border border-amber-400/20 bg-amber-400/[0.05] p-4 transition-colors hover:border-amber-400/35">
      <TriangleAlert className="h-4 w-4 shrink-0 text-amber-300" />
      <div className="text-sm leading-relaxed text-zinc-400">
        <p className="font-medium text-zinc-200">{title}</p>
        <div className="mt-1 [&_code]:rounded [&_code]:bg-white/10 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs [&_code]:text-volt-300">
          {children}
        </div>
      </div>
    </div>
  );
}
