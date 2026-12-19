export type StackId =
  | "mern"
  | "pern"
  | "hono-pg"
  | "go-fiber"
  | "fastapi"
  | "nestjs"
  | "elysia-drizzle"
  | "go-chi-sqlc"
  | "axum-sqlx"
  | "expo-api"
  | "spring-boot"
  | "laravel"
  | "dotnet-nextjs"
  | "rails-nextjs";

export type Language = "typescript" | "javascript" | "go" | "python" | "rust" | "java" | "php" | "csharp" | "ruby";

export type Runtime = "node" | "bun" | "go" | "python" | "rust" | "java" | "php" | "dotnet" | "ruby";

export type PackageManager = "npm" | "pnpm" | "yarn" | "bun";

export interface ProjectOptions {
  projectName: string;
  stack: StackId;
  language: Language;
  runtime: Runtime;
  packageManager: PackageManager;
  install: boolean;
  git: boolean;
  targetDir: string;
}

export interface StackRequirement {
  tool: string;
  minVersion: string;
  hint: string;
}

export interface StackDef {
  id: StackId;
  label: string;
  description: string;
  frontend: "vite-react" | "nextjs" | "expo";
  backend: "express" | "hono" | "fiber" | "fastapi" | "nestjs" | "elysia" | "chi" | "axum" | "spring" | "laravel" | "dotnet" | "rails";
  database: "mongodb" | "postgres" | "none";
  languages: readonly Language[];
  runtimes: readonly Runtime[];
  packageManagers: readonly PackageManager[];
  requirements: readonly StackRequirement[];
  defaultRuntime: Runtime;
}
