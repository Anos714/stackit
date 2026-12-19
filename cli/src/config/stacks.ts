import type { Language, PackageManager, Runtime, StackDef, StackId } from "../types/index.ts";

const JS_TS: readonly Language[] = ["typescript", "javascript"] as const;
const NODE_BUN: readonly Runtime[] = ["node", "bun"] as const;
const ALL_PM: readonly PackageManager[] = ["npm", "pnpm", "yarn", "bun"] as const;

export const STACKS: Record<StackId, StackDef> = {
  mern: {
    id: "mern",
    label: "MERN",
    description: "MongoDB + Express + React (Vite) + Node/Bun",
    frontend: "vite-react",
    backend: "express",
    database: "mongodb",
    languages: JS_TS,
    runtimes: NODE_BUN,
    packageManagers: ALL_PM,
    defaultRuntime: "bun",
    requirements: [
      { tool: "node", minVersion: "20.0.0", hint: "https://nodejs.org — LTS >= 20" },
      { tool: "bun", minVersion: "1.2.0", hint: "https://bun.sh — only if runtime/bun or pm=bun" },
    ],
  },
  pern: {
    id: "pern",
    label: "PERN",
    description: "PostgreSQL + Express + React (Vite) + Node/Bun",
    frontend: "vite-react",
    backend: "express",
    database: "postgres",
    languages: JS_TS,
    runtimes: NODE_BUN,
    packageManagers: ALL_PM,
    defaultRuntime: "bun",
    requirements: [
      { tool: "node", minVersion: "20.0.0", hint: "https://nodejs.org — LTS >= 20" },
      { tool: "bun", minVersion: "1.2.0", hint: "https://bun.sh — only if runtime/bun or pm=bun" },
    ],
  },
  "hono-pg": {
    id: "hono-pg",
    label: "React + Hono + Postgres",
    description: "React (Vite) + Hono API + PostgreSQL — edge-ready",
    frontend: "vite-react",
    backend: "hono",
    database: "postgres",
    languages: JS_TS,
    runtimes: NODE_BUN,
    packageManagers: ALL_PM,
    defaultRuntime: "bun",
    requirements: [
      { tool: "node", minVersion: "20.0.0", hint: "https://nodejs.org — LTS >= 20" },
      { tool: "bun", minVersion: "1.2.0", hint: "https://bun.sh — recommended for Hono" },
    ],
  },
  "go-fiber": {
    id: "go-fiber",
    label: "Go + Fiber",
    description: "React (Vite) + Go Fiber API + PostgreSQL-ready",
    frontend: "vite-react",
    backend: "fiber",
    database: "postgres",
    languages: ["go"] as const,
    runtimes: ["go"] as const,
    packageManagers: [],
    defaultRuntime: "go",
    requirements: [
      { tool: "go", minVersion: "1.24.0", hint: "https://go.dev/dl — >= 1.24" },
      { tool: "node", minVersion: "20.0.0", hint: "https://nodejs.org — needed for Vite frontend" },
    ],
  },
  fastapi: {
    id: "fastapi",
    label: "FastAPI + Next.js",
    description: "Next.js (App Router) + FastAPI + SQLAlchemy 2 + Postgres, with real auth",
    frontend: "nextjs",
    backend: "fastapi",
    database: "postgres",
    languages: ["python"] as const,
    runtimes: ["python"] as const,
    packageManagers: ALL_PM,
    defaultRuntime: "python",
    requirements: [
      { tool: "python", minVersion: "3.11.0", hint: "https://python.org — >= 3.11 (3.12 recommended)" },
      { tool: "node", minVersion: "20.0.0", hint: "https://nodejs.org — needed for the Next.js frontend" },
    ],
  },
  nestjs: {
    id: "nestjs",
    label: "NestJS + Next.js",
    description: "Next.js (App Router) + NestJS + TypeORM + Postgres, with real auth",
    frontend: "nextjs",
    backend: "nestjs",
    database: "postgres",
    languages: ["typescript"] as const,
    runtimes: ["node"] as const,
    packageManagers: ALL_PM,
    defaultRuntime: "node",
    requirements: [
      { tool: "node", minVersion: "20.0.0", hint: "https://nodejs.org — LTS >= 20 (22 recommended)" },
    ],
  },
  "elysia-drizzle": {
    id: "elysia-drizzle",
    label: "Elysia + Drizzle",
    description: "Next.js (App Router) + Elysia (Bun) + Drizzle ORM + Postgres, with real auth & Swagger",
    frontend: "nextjs",
    backend: "elysia",
    database: "postgres",
    languages: ["typescript"] as const,
    runtimes: ["bun"] as const,
    packageManagers: ["bun"] as const,
    defaultRuntime: "bun",
    requirements: [
      { tool: "bun", minVersion: "1.2.0", hint: "https://bun.sh — >= 1.2" },
    ],
  },
  "go-chi-sqlc": {
    id: "go-chi-sqlc",
    label: "Go chi + sqlc",
    description: "Next.js (App Router) + Go chi + pgx + sqlc + goose + Postgres, with real auth",
    frontend: "nextjs",
    backend: "chi",
    database: "postgres",
    languages: ["go"] as const,
    runtimes: ["go"] as const,
    packageManagers: ALL_PM,
    defaultRuntime: "go",
    requirements: [
      { tool: "go", minVersion: "1.24.0", hint: "https://go.dev/dl — >= 1.24" },
      { tool: "node", minVersion: "20.0.0", hint: "https://nodejs.org — needed for the Next.js frontend" },
    ],
  },
  "axum-sqlx": {
    id: "axum-sqlx",
    label: "Rust Axum + SQLx",
    description: "Next.js (App Router) + Axum + SQLx + Postgres, with real auth & tracing",
    frontend: "nextjs",
    backend: "axum",
    database: "postgres",
    languages: ["rust"] as const,
    runtimes: ["rust"] as const,
    packageManagers: ALL_PM,
    defaultRuntime: "rust",
    requirements: [
      { tool: "cargo", minVersion: "1.80.0", hint: "https://rustup.rs — Rust toolchain >= 1.80" },
      { tool: "node", minVersion: "20.0.0", hint: "https://nodejs.org — needed for the Next.js frontend" },
    ],
  },
  "expo-api": {
    id: "expo-api",
    label: "Expo + Hono API",
    description: "React Native (Expo) mobile app + Hono/Drizzle API + Postgres, with SecureStore auth",
    frontend: "expo",
    backend: "hono",
    database: "postgres",
    languages: ["typescript"] as const,
    runtimes: ["bun"] as const,
    packageManagers: ["bun"] as const,
    defaultRuntime: "bun",
    requirements: [
      { tool: "bun", minVersion: "1.2.0", hint: "https://bun.sh — >= 1.2" },
      { tool: "node", minVersion: "20.0.0", hint: "https://nodejs.org — needed for Expo Metro bundler" },
    ],
  },
  "spring-boot": {
    id: "spring-boot",
    label: "Spring Boot 3 + Next.js",
    description: "Next.js (App Router) + Spring Boot 3 (Java 21) + Flyway + RBAC + Swagger",
    frontend: "nextjs",
    backend: "spring",
    database: "postgres",
    languages: ["java"] as const,
    runtimes: ["java"] as const,
    packageManagers: ALL_PM,
    defaultRuntime: "java",
    requirements: [
      { tool: "java", minVersion: "21.0.0", hint: "https://adoptium.net — Java 21 LTS" },
      { tool: "node", minVersion: "20.0.0", hint: "https://nodejs.org — needed for the Next.js frontend" },
    ],
  },
  laravel: {
    id: "laravel",
    label: "Laravel API + Next.js",
    description: "Next.js (App Router) + Laravel 12 API + Postgres + Mailpit + JWT rotation",
    frontend: "nextjs",
    backend: "laravel",
    database: "postgres",
    languages: ["php"] as const,
    runtimes: ["php"] as const,
    packageManagers: ALL_PM,
    defaultRuntime: "php",
    requirements: [
      { tool: "php", minVersion: "8.3.0", hint: "https://php.net — PHP >= 8.3" },
      { tool: "node", minVersion: "20.0.0", hint: "https://nodejs.org — needed for the Next.js frontend" },
    ],
  },
  "dotnet-nextjs": {
    id: "dotnet-nextjs",
    label: "ASP.NET Core 9 + Next.js",
    description: "Next.js (App Router) + .NET 9 Minimal APIs + EF Core + Scalar OpenAPI + xUnit",
    frontend: "nextjs",
    backend: "dotnet",
    database: "postgres",
    languages: ["csharp"] as const,
    runtimes: ["dotnet"] as const,
    packageManagers: ALL_PM,
    defaultRuntime: "dotnet",
    requirements: [
      { tool: "dotnet", minVersion: "9.0.0", hint: "https://dot.net — .NET 9 SDK" },
      { tool: "node", minVersion: "20.0.0", hint: "https://nodejs.org — needed for the Next.js frontend" },
    ],
  },
} as const;

export const STACK_IDS = Object.keys(STACKS) as StackId[];

export function getStack(id: StackId): StackDef {
  return STACKS[id];
}

export function isSupportedCombo(stack: StackId, language: Language, runtime: Runtime): boolean {
  const def = STACKS[stack];
  return def.languages.includes(language) && def.runtimes.includes(runtime);
}
