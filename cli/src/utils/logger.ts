import pc from "picocolors";
import type { StackId } from "../types/index.ts";

export const log = {
  info: (msg: string) => console.log(`${pc.cyan("ℹ")} ${msg}`),
  ok: (msg: string) => console.log(`${pc.green("✔")} ${msg}`),
  warn: (msg: string) => console.log(`${pc.yellow("⚠")} ${msg}`),
  error: (msg: string) => console.error(`${pc.red("✖")} ${msg}`),
  dim: (msg: string) => console.log(pc.dim(msg)),
  title: (msg: string) => console.log(`\n${pc.bold(pc.cyan(msg))}`),
};

export function nextSteps(targetDir: string, pm: string, install: boolean, stack?: StackId): void {
  log.title("Next steps:");
  console.log(`  ${pc.dim("$")} ${pc.bold(`cd ${targetDir}`)}`);

  if (stack === "fastapi") {
    console.log(`  ${pc.dim("$")} ${pc.bold("docker compose up -d")}  ${pc.dim("# Postgres on :5432")}`);
    if (!install) {
      console.log(
        `  ${pc.dim("$")} ${pc.bold("uv venv server/.venv && uv pip install --python server/.venv -r server/requirements-dev.txt")}`,
      );
      console.log(
        `  ${pc.dim("# no uv?")} ${process.platform === "win32" ? "python -m venv server/.venv && server\\.venv\\Scripts\\pip" : "python3 -m venv server/.venv && server/.venv/bin/pip"} install -r server/requirements-dev.txt`,
      );
      console.log(`  ${pc.dim("$")} ${pc.bold(`cd client && ${pm} install && cd ..`)}`);
    }
    console.log(`  ${pc.dim("$")} ${pc.bold(`${pm} run dev`)}  ${pc.dim("# API :5000 + Next.js :3000")}`);
    return;
  }

  if (stack === "nestjs" || stack === "elysia-drizzle") {
    const label = stack === "elysia-drizzle" ? "Elysia" : "NestJS";
    console.log(`  ${pc.dim("$")} ${pc.bold("cp .env.example server/.env")}`);
    console.log(`  ${pc.dim("$")} ${pc.bold("docker compose up -d")}  ${pc.dim("# Postgres on :5432")}`);
    if (!install) {
      const cmd = pm === "npm" ? "npm install" : `${pm} install`;
      console.log(`  ${pc.dim("$")} ${pc.bold(cmd)}  ${pc.dim("# root (concurrently)")}`);
      console.log(`  ${pc.dim("$")} ${pc.bold(`cd client && ${cmd} && cd ../server && ${cmd} && cd ..`)}`);
    }
    console.log(`  ${pc.dim("$")} ${pc.bold(`${pm} run dev`)}  ${pc.dim(`# ${label} :5000 + Next.js :3000`)}`);
    return;
  }

  if (stack === "rails-nextjs") {
    console.log(`  ${pc.dim("$")} ${pc.bold("cp .env.example server/.env")}`);
    console.log(`  ${pc.dim("$")} ${pc.bold("docker compose up -d")}  ${pc.dim("# Postgres on :5432")}`);
    if (!install) {
      const cmd = pm === "npm" ? "npm install" : `${pm} install`;
      console.log(`  ${pc.dim("$")} ${pc.bold(`${cmd} && cd server && bundle install && cd ../client && ${cmd} && cd ..`)}`);
    }
    console.log(`  ${pc.dim("$")} ${pc.bold(`${pm} run dev`)}  ${pc.dim("# Rails 8 :5000 + Next.js :3000")}`);
    return;
  }

  if (stack === "dotnet-nextjs") {
    console.log(`  ${pc.dim("$")} ${pc.bold("docker compose up -d")}  ${pc.dim("# Postgres on :5432")}`);
    if (!install) {
      const cmd = pm === "npm" ? "npm install" : `${pm} install`;
      console.log(`  ${pc.dim("$")} ${pc.bold(`${cmd} && cd client && ${cmd} && cd ..`)}`);
    }
    console.log(`  ${pc.dim("$")} ${pc.bold(`${pm} run dev`)}  ${pc.dim("# .NET 9 :5000 + Next.js :3000")}`);
    return;
  }

  if (stack === "laravel") {
    console.log(`  ${pc.dim("$")} ${pc.bold("cp .env.example server/.env")}`);
    console.log(`  ${pc.dim("$")} ${pc.bold("docker compose up -d")}  ${pc.dim("# Postgres :5432 + Mailpit :8025")}`);
    if (!install) {
      const cmd = pm === "npm" ? "npm install" : `${pm} install`;
      console.log(`  ${pc.dim("$")} ${pc.bold(`${cmd} && cd server && composer install && php artisan key:generate && cd ../client && ${cmd} && cd ..`)}`);
    }
    console.log(`  ${pc.dim("$")} ${pc.bold(`${pm} run dev`)}  ${pc.dim("# Laravel :5000 + Next.js :3000")}`);
    return;
  }

  if (stack === "spring-boot") {
    console.log(`  ${pc.dim("$")} ${pc.bold("docker compose up -d")}  ${pc.dim("# Postgres on :5432")}`);
    if (!install) {
      const cmd = pm === "npm" ? "npm install" : `${pm} install`;
      console.log(`  ${pc.dim("$")} ${pc.bold(`${cmd} && cd client && ${cmd} && cd ..`)}`);
    }
    console.log(`  ${pc.dim("$")} ${pc.bold(`${pm} run dev`)}  ${pc.dim("# Spring Boot :5000 + Next.js :3000 (needs mvn)")}`);
    return;
  }

  if (stack === "expo-api") {
    console.log(`  ${pc.dim("$")} ${pc.bold("cp .env.example server/.env && cp mobile/.env.example mobile/.env")}`);
    console.log(`  ${pc.dim("$")} ${pc.bold("docker compose up -d")}  ${pc.dim("# Postgres on :5432")}`);
    if (!install) {
      console.log(`  ${pc.dim("$")} ${pc.bold(`${pm} install && cd mobile && ${pm} install && cd ../server && ${pm} install && cd ..`)}`);
    }
    console.log(`  ${pc.dim("$")} ${pc.bold(`${pm} run dev`)}  ${pc.dim("# Hono :5000 + Expo Metro")}`);
    return;
  }

  if (stack === "axum-sqlx") {
    console.log(`  ${pc.dim("$")} ${pc.bold("cp .env.example server/.env")}`);
    console.log(`  ${pc.dim("$")} ${pc.bold("docker compose up -d")}  ${pc.dim("# Postgres on :5432")}`);
    if (!install) {
      const cmd = pm === "npm" ? "npm install" : `${pm} install`;
      console.log(`  ${pc.dim("$")} ${pc.bold(`${cmd} && cd client && ${cmd} && cd ..`)}`);
    }
    console.log(`  ${pc.dim("$")} ${pc.bold(`${pm} run dev`)}  ${pc.dim("# Axum :5000 + Next.js :3000")}`);
    return;
  }

  if (stack === "go-chi-sqlc") {
    console.log(`  ${pc.dim("$")} ${pc.bold("cp .env.example server/.env")}`);
    console.log(`  ${pc.dim("$")} ${pc.bold("docker compose up -d")}  ${pc.dim("# Postgres on :5432")}`);
    if (!install) {
      const cmd = pm === "npm" ? "npm install" : `${pm} install`;
      console.log(`  ${pc.dim("$")} ${pc.bold(`${cmd} && cd server && go mod tidy && cd ../client && ${cmd} && cd ..`)}`);
    }
    console.log(`  ${pc.dim("$")} ${pc.bold(`${pm} run dev`)}  ${pc.dim("# Go chi :5000 + Next.js :3000")}`);
    return;
  }

  if (stack === "go-fiber") {
    if (!install) {
      console.log(`  ${pc.dim("$")} ${pc.bold("cd server && go mod tidy && cd ../client && npm install && cd ..")}`);
    }
    console.log(`  ${pc.dim("$")} ${pc.bold("make dev")}  ${pc.dim("# Go API :5000 + Vite :5173 (or run server & client separately)")}`);
    return;
  }

  const runDev = pm === "npm" ? "npm run dev" : `${pm} run dev`;
  if (!install) {
    const cmd = pm === "npm" ? "npm install" : `${pm} install`;
    console.log(`  ${pc.dim("$")} ${pc.bold(cmd)}  ${pc.dim("# root (concurrently)")}`);
    console.log(`  ${pc.dim("$")} ${pc.bold(`cd client && ${cmd} && cd ../server && ${cmd} && cd ..`)}`);
  }
  console.log(`  ${pc.dim("$")} ${pc.bold(runDev)}  ${pc.dim("# runs client + server")}`);
}
