export type StackCategory = "js-ts" | "systems" | "python" | "enterprise" | "mobile";
export type CliRunner = "bunx" | "npx";

export interface CliRequirement {
  tool: string;
  minVersion: string;
  hint: string;
}

export interface CliStackSpec {
  id: string;
  label: string;
  category: StackCategory;
  description: string;
  frontend: string;
  backend: string;
  database: string;
  languages: readonly string[];
  runtimes: readonly string[];
  packageManagers: readonly string[];
  defaultRuntime: string;
  fullAuth: boolean;
  fileCount: number;
  defaultFolder: string;
  ports: string[];
  docsPath?: string;
  requirements: readonly CliRequirement[];
  optionalWarnings?: readonly string[];
  highlights: readonly string[];
}

export const SITE_URL = "https://stackitcli.vercel.app";
export const CLI_VERSION = "0.4.1";
export const PROJECT_NAME_RE = /^[a-z0-9][a-z0-9-_]{0,63}$/;

const JS_TS = ["typescript", "javascript"] as const;
const NODE_BUN = ["node", "bun"] as const;
const ALL_PM = ["npm", "pnpm", "yarn", "bun"] as const;

/**
 * Mirrors cli/src/config/stacks.ts so the Web Stack Builder and Agent API
 * only expose combinations the published CLI genuinely validates & scaffolds.
 */
export const CLI_STACKS: readonly CliStackSpec[] = [
  {
    id: "mern",
    label: "MERN",
    category: "js-ts",
    description: "MongoDB + Express + React (Vite) + Node/Bun",
    frontend: "vite-react",
    backend: "express",
    database: "mongodb",
    languages: JS_TS,
    runtimes: NODE_BUN,
    packageManagers: ALL_PM,
    defaultRuntime: "bun",
    fullAuth: false,
    fileCount: 31,
    defaultFolder: "my-app",
    ports: ["frontend :5173", "api :5000", "mongo :27017"],
    requirements: [
      { tool: "node", minVersion: "20.0.0", hint: "https://nodejs.org — LTS >= 20" },
      { tool: "bun", minVersion: "1.2.0", hint: "https://bun.sh — if runtime=bun or pm=bun" },
    ],
    highlights: ["minimal starter", "layered Express + Mongoose", "Docker Compose"],
  },
  {
    id: "pern",
    label: "PERN",
    category: "js-ts",
    description: "PostgreSQL + Express + React (Vite) + Node/Bun",
    frontend: "vite-react",
    backend: "express",
    database: "postgres",
    languages: JS_TS,
    runtimes: NODE_BUN,
    packageManagers: ALL_PM,
    defaultRuntime: "bun",
    fullAuth: false,
    fileCount: 31,
    defaultFolder: "shop-api",
    ports: ["frontend :5173", "api :5000", "postgres :5432"],
    requirements: [
      { tool: "node", minVersion: "20.0.0", hint: "https://nodejs.org — LTS >= 20" },
      { tool: "bun", minVersion: "1.2.0", hint: "https://bun.sh — if runtime=bun or pm=bun" },
    ],
    highlights: ["minimal starter", "pg Pool + Zod", "Docker Compose"],
  },
  {
    id: "hono-pg",
    label: "React + Hono + Postgres",
    category: "js-ts",
    description: "React (Vite) + Hono API + PostgreSQL — edge-ready",
    frontend: "vite-react",
    backend: "hono",
    database: "postgres",
    languages: JS_TS,
    runtimes: NODE_BUN,
    packageManagers: ALL_PM,
    defaultRuntime: "bun",
    fullAuth: false,
    fileCount: 24,
    defaultFolder: "edge-api",
    ports: ["frontend :5173", "api :5000", "postgres :5432"],
    requirements: [
      { tool: "node", minVersion: "20.0.0", hint: "https://nodejs.org — LTS >= 20" },
      { tool: "bun", minVersion: "1.2.0", hint: "https://bun.sh — recommended for Hono" },
    ],
    highlights: ["minimal starter", "edge-ready Hono", "zod-validator"],
  },
  {
    id: "elysia-drizzle",
    label: "Elysia + Drizzle",
    category: "js-ts",
    description: "Next.js (App Router) + Elysia (Bun) + Drizzle ORM + Postgres, with real auth & Swagger",
    frontend: "nextjs",
    backend: "elysia",
    database: "postgres",
    languages: ["typescript"],
    runtimes: ["bun"],
    packageManagers: ["bun"],
    defaultRuntime: "bun",
    fullAuth: true,
    fileCount: 35,
    defaultFolder: "elysia-app",
    ports: ["frontend :3000", "api :5000", "postgres :5432"],
    docsPath: "/swagger",
    requirements: [{ tool: "bun", minVersion: "1.2.0", hint: "https://bun.sh — >= 1.2" }],
    highlights: ["full auth", "Argon2id + JWT rotation", "Swagger UI", "bun test e2e"],
  },
  {
    id: "nestjs",
    label: "NestJS + Next.js",
    category: "js-ts",
    description: "Next.js (App Router) + NestJS + TypeORM + Postgres, with real auth",
    frontend: "nextjs",
    backend: "nestjs",
    database: "postgres",
    languages: ["typescript"],
    runtimes: ["node"],
    packageManagers: ALL_PM,
    defaultRuntime: "node",
    fullAuth: true,
    fileCount: 43,
    defaultFolder: "nest-api",
    ports: ["frontend :3000", "api :5000", "postgres :5432"],
    requirements: [
      { tool: "node", minVersion: "20.0.0", hint: "https://nodejs.org — LTS >= 20 (22 recommended)" },
    ],
    highlights: ["full auth", "TypeORM migrations", "Jest e2e on SQLite", "pnpm v10 ready"],
  },
  {
    id: "go-fiber",
    label: "Go + Fiber",
    category: "systems",
    description: "React (Vite) + Go Fiber API + PostgreSQL-ready",
    frontend: "vite-react",
    backend: "fiber",
    database: "postgres",
    languages: ["go"],
    runtimes: ["go"],
    packageManagers: [],
    defaultRuntime: "go",
    fullAuth: false,
    fileCount: 26,
    defaultFolder: "go-api",
    ports: ["frontend :5173", "api :5000", "postgres :5432"],
    requirements: [
      { tool: "go", minVersion: "1.24.0", hint: "https://go.dev/dl — >= 1.24" },
      { tool: "node", minVersion: "20.0.0", hint: "https://nodejs.org — needed for Vite frontend" },
    ],
    optionalWarnings: ["Uses npm for client/ install — no --pm flag supported."],
    highlights: ["minimal starter", "in-memory demo fallback", "Makefile"],
  },
  {
    id: "go-chi-sqlc",
    label: "Go chi + sqlc",
    category: "systems",
    description: "Next.js (App Router) + Go chi + pgx + sqlc + goose + Postgres, with real auth",
    frontend: "nextjs",
    backend: "chi",
    database: "postgres",
    languages: ["go"],
    runtimes: ["go"],
    packageManagers: ALL_PM,
    defaultRuntime: "go",
    fullAuth: true,
    fileCount: 28,
    defaultFolder: "chi-api",
    ports: ["frontend :3000", "api :5000", "postgres :5432"],
    requirements: [
      { tool: "go", minVersion: "1.24.0", hint: "https://go.dev/dl — >= 1.24" },
      { tool: "node", minVersion: "20.0.0", hint: "https://nodejs.org — needed for Next.js frontend" },
    ],
    highlights: ["full auth", "sqlc + goose migrations", "slog + graceful shutdown", "go test"],
  },
  {
    id: "axum-sqlx",
    label: "Rust Axum + SQLx",
    category: "systems",
    description: "Next.js (App Router) + Axum + SQLx + Postgres, with real auth & tracing",
    frontend: "nextjs",
    backend: "axum",
    database: "postgres",
    languages: ["rust"],
    runtimes: ["rust"],
    packageManagers: ALL_PM,
    defaultRuntime: "rust",
    fullAuth: true,
    fileCount: 26,
    defaultFolder: "axum-api",
    ports: ["frontend :3000", "api :5000", "postgres :5432"],
    requirements: [
      { tool: "cargo", minVersion: "1.80.0", hint: "https://rustup.rs — Rust toolchain >= 1.80" },
      { tool: "node", minVersion: "20.0.0", hint: "https://nodejs.org — needed for Next.js frontend" },
    ],
    highlights: ["full auth", "SQLx rustls", "Argon2 + tower-http", "cargo test"],
  },
  {
    id: "fastapi",
    label: "FastAPI + Next.js",
    category: "python",
    description: "Next.js (App Router) + FastAPI + SQLAlchemy 2 + Postgres, with real auth",
    frontend: "nextjs",
    backend: "fastapi",
    database: "postgres",
    languages: ["python"],
    runtimes: ["python"],
    packageManagers: ALL_PM,
    defaultRuntime: "python",
    fullAuth: true,
    fileCount: 49,
    defaultFolder: "my-api",
    ports: ["frontend :3000", "api :5000", "postgres :5432"],
    docsPath: "/docs",
    requirements: [
      { tool: "python", minVersion: "3.11.0", hint: "https://python.org — >= 3.11 (3.12 recommended)" },
      { tool: "node", minVersion: "20.0.0", hint: "https://nodejs.org — needed for Next.js frontend" },
    ],
    optionalWarnings: ["Uses uv when available on PATH; falls back to venv + pip."],
    highlights: ["full auth", "Alembic migrations", "ruff + mypy strict", "pytest"],
  },
  {
    id: "spring-boot",
    label: "Spring Boot 3 + Next.js",
    category: "enterprise",
    description: "Next.js (App Router) + Spring Boot 3 (Java 21) + Flyway + RBAC + Swagger",
    frontend: "nextjs",
    backend: "spring",
    database: "postgres",
    languages: ["java"],
    runtimes: ["java"],
    packageManagers: ALL_PM,
    defaultRuntime: "java",
    fullAuth: true,
    fileCount: 37,
    defaultFolder: "spring-api",
    ports: ["frontend :3000", "api :5000", "postgres :5432"],
    docsPath: "/swagger-ui.html",
    requirements: [
      { tool: "java", minVersion: "21.0.0", hint: "https://adoptium.net — Java 21 LTS" },
      { tool: "node", minVersion: "20.0.0", hint: "https://nodejs.org — needed for Next.js frontend" },
    ],
    optionalWarnings: ["Backend build/dev requires Maven (mvn)."],
    highlights: ["full auth", "Spring Security 6 + RBAC", "Flyway", "MockMvc on H2"],
  },
  {
    id: "laravel",
    label: "Laravel API + Next.js",
    category: "enterprise",
    description: "Next.js (App Router) + Laravel 12 API + Postgres + Mailpit + JWT rotation",
    frontend: "nextjs",
    backend: "laravel",
    database: "postgres",
    languages: ["php"],
    runtimes: ["php"],
    packageManagers: ALL_PM,
    defaultRuntime: "php",
    fullAuth: true,
    fileCount: 35,
    defaultFolder: "laravel-api",
    ports: ["frontend :3000", "api :5000", "postgres :5432", "mailpit :8025"],
    requirements: [
      { tool: "php", minVersion: "8.3.0", hint: "https://php.net — PHP >= 8.3" },
      { tool: "node", minVersion: "20.0.0", hint: "https://nodejs.org — needed for Next.js frontend" },
    ],
    optionalWarnings: ["Backend install requires Composer."],
    highlights: ["full auth", "firebase/php-jwt v7", "Mailpit", "PHPUnit"],
  },
  {
    id: "dotnet-nextjs",
    label: "ASP.NET Core 9 + Next.js",
    category: "enterprise",
    description: "Next.js (App Router) + .NET 9 Minimal APIs + EF Core + Scalar OpenAPI + xUnit",
    frontend: "nextjs",
    backend: "dotnet",
    database: "postgres",
    languages: ["csharp"],
    runtimes: ["dotnet"],
    packageManagers: ALL_PM,
    defaultRuntime: "dotnet",
    fullAuth: true,
    fileCount: 25,
    defaultFolder: "dotnet-api",
    ports: ["frontend :3000", "api :5000", "postgres :5432"],
    docsPath: "/scalar/v1",
    requirements: [
      { tool: "dotnet", minVersion: "9.0.0", hint: "https://dot.net — .NET 9 SDK" },
      { tool: "node", minVersion: "20.0.0", hint: "https://nodejs.org — needed for Next.js frontend" },
    ],
    highlights: ["full auth", "EF Core + atomic revoke", "Scalar OpenAPI", "xUnit SQLite"],
  },
  {
    id: "rails-nextjs",
    label: "Rails 8 API + Next.js",
    category: "enterprise",
    description: "Next.js (App Router) + Rails 8 API + Postgres + Solid Queue + RSpec",
    frontend: "nextjs",
    backend: "rails",
    database: "postgres",
    languages: ["ruby"],
    runtimes: ["ruby"],
    packageManagers: ALL_PM,
    defaultRuntime: "ruby",
    fullAuth: true,
    fileCount: 32,
    defaultFolder: "rails-api",
    ports: ["frontend :3000", "api :5000", "postgres :5432"],
    requirements: [
      { tool: "ruby", minVersion: "3.3.0", hint: "https://www.ruby-lang.org — Ruby >= 3.3" },
      { tool: "node", minVersion: "20.0.0", hint: "https://nodejs.org — needed for Next.js frontend" },
    ],
    optionalWarnings: ["Backend install requires Bundler."],
    highlights: ["full auth", "Solid Queue", "JWT rotation", "RSpec + RuboCop"],
  },
  {
    id: "expo-api",
    label: "Expo + Hono API",
    category: "mobile",
    description: "React Native (Expo) mobile app + Hono/Drizzle API + Postgres, with SecureStore auth",
    frontend: "expo",
    backend: "hono",
    database: "postgres",
    languages: ["typescript"],
    runtimes: ["bun"],
    packageManagers: ["bun"],
    defaultRuntime: "bun",
    fullAuth: true,
    fileCount: 24,
    defaultFolder: "mobile-app",
    ports: ["expo metro :8081", "api :5000", "postgres :5432"],
    requirements: [
      { tool: "bun", minVersion: "1.2.0", hint: "https://bun.sh — >= 1.2" },
      { tool: "node", minVersion: "20.0.0", hint: "https://nodejs.org — needed for Expo Metro bundler" },
    ],
    highlights: ["full auth", "expo-secure-store", "single-flight refresh", "Drizzle ORM"],
  },
] as const;

export const CLI_STACK_MAP: Record<string, CliStackSpec> = Object.fromEntries(
  CLI_STACKS.map((s) => [s.id, s]),
);

export interface BuildCommandInput {
  stack?: string | null;
  name?: string | null;
  language?: string | null;
  runtime?: string | null;
  pm?: string | null;
  runner?: string | null;
  install?: boolean;
  git?: boolean;
  explicitFlags?: boolean;
}

export type BuildCommandResult =
  | {
      ok: true;
      command: string;
      shareUrl: string;
      stack: CliStackSpec;
      options: {
        runner: CliRunner;
        name: string;
        stack: string;
        language: string;
        runtime: string;
        pm: string | null;
        install: boolean;
        git: boolean;
      };
    }
  | {
      ok: false;
      error: string;
      validOptions?: Record<string, readonly string[]>;
    };

export function validateAndBuildCommand(input: BuildCommandInput): BuildCommandResult {
  const stackId = (input.stack ?? "mern").trim().toLowerCase();
  const spec = CLI_STACK_MAP[stackId];
  if (!spec) {
    return {
      ok: false,
      error: `Unknown stack "${stackId}".`,
      validOptions: { stack: CLI_STACKS.map((s) => s.id) },
    };
  }

  const name = (input.name ?? spec.defaultFolder).trim();
  if (!PROJECT_NAME_RE.test(name)) {
    return {
      ok: false,
      error: `Invalid project name "${name}". Use lowercase letters, numbers, hyphens, or underscores (start with letter/number, max 64 chars).`,
    };
  }

  const runnerRaw = (input.runner ?? "bunx").trim().toLowerCase();
  if (runnerRaw !== "bunx" && runnerRaw !== "npx") {
    return {
      ok: false,
      error: `Invalid runner "${runnerRaw}".`,
      validOptions: { runner: ["bunx", "npx"] },
    };
  }
  const runner: CliRunner = runnerRaw;

  const language = (input.language ?? spec.languages[0]).trim().toLowerCase();
  if (!spec.languages.includes(language)) {
    return {
      ok: false,
      error: `Stack "${spec.id}" does not support language "${language}".`,
      validOptions: { language: spec.languages },
    };
  }

  const runtime = (input.runtime ?? spec.defaultRuntime).trim().toLowerCase();
  if (!spec.runtimes.includes(runtime)) {
    return {
      ok: false,
      error: `Stack "${spec.id}" does not support runtime "${runtime}".`,
      validOptions: { runtime: spec.runtimes },
    };
  }

  let pm: string | null = null;
  if (spec.packageManagers.length > 0) {
    const defaultPm = runtime === "bun" && spec.packageManagers.includes("bun") ? "bun" : spec.packageManagers[0];
    const requestedPm = (input.pm ?? defaultPm).trim().toLowerCase();
    if (!spec.packageManagers.includes(requestedPm)) {
      return {
        ok: false,
        error: `Stack "${spec.id}" does not support package manager "${requestedPm}".`,
        validOptions: { pm: spec.packageManagers },
      };
    }
    pm = requestedPm;
  } else if (input.pm && input.pm.trim().length > 0) {
    return {
      ok: false,
      error: `Stack "${spec.id}" manages dependencies natively and does not accept --pm.`,
      validOptions: { pm: [] },
    };
  }

  const install = input.install ?? true;
  const git = input.git ?? true;
  const explicit = input.explicitFlags ?? false;

  const parts: string[] = [
    `${runner} create-stackit-app@latest create`,
    name,
    `--stack ${spec.id}`,
  ];

  if (spec.languages.length > 1 || explicit) {
    parts.push(`--language ${language}`);
  }
  if (spec.runtimes.length > 1 || explicit) {
    parts.push(`--runtime ${runtime}`);
  }
  if (pm && (spec.packageManagers.length > 1 || explicit)) {
    parts.push(`--pm ${pm}`);
  }

  parts.push("-y");
  if (!install) parts.push("--no-install");
  if (!git) parts.push("--no-git");

  const params = new URLSearchParams();
  params.set("stack", spec.id);
  if (name !== spec.defaultFolder) params.set("name", name);
  if (runner !== "bunx") params.set("runner", runner);
  if (language !== spec.languages[0]) params.set("language", language);
  if (runtime !== spec.defaultRuntime) params.set("runtime", runtime);
  if (pm) params.set("pm", pm);
  if (!install) params.set("install", "false");
  if (!git) params.set("git", "false");

  return {
    ok: true,
    command: parts.join(" "),
    shareUrl: `${SITE_URL}/builder?${params.toString()}`,
    stack: spec,
    options: { runner, name, stack: spec.id, language, runtime, pm, install, git },
  };
}
