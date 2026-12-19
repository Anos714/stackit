import { describe, expect, test } from "bun:test";
import { STACK_IDS, getStack, isSupportedCombo } from "../src/config/stacks.ts";
import { buildFileMap } from "../src/generators/index.ts";
import type { ProjectOptions } from "../src/types/index.ts";

function opts(over: Partial<ProjectOptions> = {}): ProjectOptions {
  return {
    projectName: "demo",
    stack: "mern",
    language: "typescript",
    runtime: "bun",
    packageManager: "bun",
    install: false,
    git: false,
    targetDir: "/tmp/demo",
    ...over,
  };
}

describe("stack registry", () => {
  test("ships fourteen stacks", () => {
    expect(STACK_IDS).toEqual([
      "mern",
      "pern",
      "hono-pg",
      "go-fiber",
      "fastapi",
      "nestjs",
      "elysia-drizzle",
      "go-chi-sqlc",
      "axum-sqlx",
      "expo-api",
      "spring-boot",
      "laravel",
      "dotnet-nextjs",
      "rails-nextjs",
    ]);
  });

  test("go-fiber only supports go", () => {
    expect(getStack("go-fiber").languages).toEqual(["go"]);
    expect(isSupportedCombo("go-fiber", "go", "go")).toBe(true);
    expect(isSupportedCombo("mern", "go", "go")).toBe(false);
    expect(isSupportedCombo("mern", "typescript", "bun")).toBe(true);
  });

  test("nestjs is typescript on node and still lets you pick a pm", () => {
    const def = getStack("nestjs");
    expect(def.label).toBe("NestJS + Next.js");
    expect(def.frontend).toBe("nextjs");
    expect(def.languages).toEqual(["typescript"]);
    expect(def.runtimes).toEqual(["node"]);
    expect(def.packageManagers).toEqual(["npm", "pnpm", "yarn", "bun"]);
    expect(isSupportedCombo("nestjs", "typescript", "node")).toBe(true);
    expect(isSupportedCombo("nestjs", "javascript", "node")).toBe(false);
  });

  test("fastapi is python for the server and lets you pick a client pm", () => {
    const def = getStack("fastapi");
    expect(def.languages).toEqual(["python"]);
    expect(def.runtimes).toEqual(["python"]);
    expect(def.packageManagers).toEqual(["npm", "pnpm", "yarn", "bun"]);
    expect(isSupportedCombo("fastapi", "python", "python")).toBe(true);
    expect(isSupportedCombo("fastapi", "typescript", "python")).toBe(false);
  });
});

describe("buildFileMap", () => {
  test("mern/typescript has layered express + mongo + vite client", () => {
    const files = buildFileMap(opts());
    const keys = Object.keys(files);
    for (const f of [
      "client/src/App.tsx",
      "client/src/lib/api.ts",
      "server/src/app.ts",
      "server/src/config/db.ts",
      "server/src/models/user.ts",
      "server/src/routes/users.ts",
      "server/src/middlewares/validate.ts",
      "docker-compose.yml",
      "README.md",
    ]) {
      expect(keys).toContain(f);
    }
    expect(files["server/package.json"]).toContain("mongoose");
    expect(files["server/package.json"]).not.toContain("pg");
  });

  test("pern/javascript uses js/jsx and pg", () => {
    const files = buildFileMap(
      opts({ stack: "pern", language: "javascript", runtime: "node", packageManager: "npm" }),
    );
    expect(Object.keys(files)).toContain("server/src/app.js");
    expect(Object.keys(files)).toContain("client/src/App.jsx");
    expect(files["server/package.json"]).toContain('"pg"');
    expect(files["server/package.json"]).not.toContain("mongoose");
  });

  test("root scripts avoid npm-only --prefix (work under bun/pnpm/yarn)", () => {
    for (const pm of ["npm", "pnpm", "yarn", "bun"] as const) {
      const files = buildFileMap(opts({ packageManager: pm }));
      const root = JSON.parse(files["package.json"] as string);
      expect(root.scripts.dev).toContain("cd client");
      expect(root.scripts.dev).not.toContain("--prefix");
      expect(root.scripts.build).not.toContain("--prefix");
    }
  });

  test("generated TS uses .js import specifiers (never .ts/.tsx)", () => {
    const files = buildFileMap(opts());
    for (const [name, content] of Object.entries(files)) {
      if (!/\.(ts|tsx)$/.test(name)) continue;
      const bad = (content as string)
        .split("\n")
        .filter((l) => /^\s*import .* from ["']\.\.?\//.test(l) && /\.(ts|tsx)["']/.test(l));
      expect(bad, name).toEqual([]);
    }
  });

  test("generated JS contains no TypeScript syntax", () => {
    const files = buildFileMap(
      opts({ stack: "pern", language: "javascript", runtime: "node", packageManager: "npm" }),
    );
    for (const [name, content] of Object.entries(files)) {
      if (!name.endsWith(".js") && !name.endsWith(".jsx")) continue;
      expect(content as string, `${name}: return-type annotation`).not.toMatch(/\)\s*:\s*Promise</);
      expect(content as string, `${name}: typed declaration`).not.toMatch(/(let|const|function \w+)\s+\w+\s*:\s*[A-Z]/);
    }
  });

  test("hono-pg uses hono with runtime-specific entry", () => {
    const bunFiles = buildFileMap(opts({ stack: "hono-pg", runtime: "bun" }));
    expect(bunFiles["server/src/index.ts"]).toContain("fetch: app.fetch");
    expect(bunFiles["server/src/index.ts"]).not.toContain("@hono/node-server");

    const nodeFiles = buildFileMap(
      opts({ stack: "hono-pg", runtime: "node", packageManager: "npm" }),
    );
    expect(nodeFiles["server/src/index.ts"]).toContain("@hono/node-server");
    expect(nodeFiles["server/package.json"]).toContain("@hono/zod-validator");
  });

  test("go-fiber emits go server + ts client + makefile", () => {
    const files = buildFileMap(opts({ stack: "go-fiber", language: "go", runtime: "go" }));
    const keys = Object.keys(files);
    for (const f of [
      "server/go.mod",
      "server/cmd/api/main.go",
      "server/internal/handlers/users.go",
      "server/internal/routes/routes.go",
      "Makefile",
      "client/src/App.tsx",
    ]) {
      expect(keys).toContain(f);
    }
  });

  test("fastapi emits typed python api, migrations, tests and a Next.js auth client", () => {
    const files = buildFileMap(opts({ stack: "fastapi", language: "python", runtime: "python" }));
    const keys = Object.keys(files);
    for (const f of [
      "server/app/main.py",
      "server/app/core/config.py",
      "server/app/core/security.py",
      "server/app/db/session.py",
      "server/app/models/user.py",
      "server/app/models/refresh_token.py",
      "server/app/schemas/user.py",
      "server/app/services/auth.py",
      "server/app/api/deps.py",
      "server/app/api/routes/auth.py",
      "server/alembic.ini",
      "server/alembic/versions/0001_initial.py",
      "server/tests/test_auth.py",
      "server/pyproject.toml",
      "scripts/py.mjs",
      "client/app/layout.tsx",
      "client/app/page.tsx",
      "client/app/globals.css",
      "client/lib/api.ts",
      "client/next.config.ts",
      "client/package.json",
      "docker-compose.yml",
    ]) {
      expect(keys).toContain(f);
    }

    expect(keys).not.toContain("client/src/App.tsx");
    expect(keys).not.toContain("client/vite.config.ts");

    expect(files["server/requirements.txt"]).toContain("fastapi");
    expect(files["server/requirements.txt"]).toContain("sqlalchemy");
    expect(files["server/requirements.txt"]).toContain("alembic");
    expect(files["server/requirements-dev.txt"]).toContain("pytest");
    expect(files["server/app/api/routes/auth.py"]).toContain("/refresh");
    expect(files["server/app/core/security.py"]).toContain("PasswordHash");
    expect(files["server/app/schemas/user.py"]).not.toContain("hashed_password:");
    expect(files["client/app/page.tsx"]).toContain("Sign up");
    expect(files["client/app/page.tsx"]).toContain('"use client"');
    expect(files["client/package.json"]).toContain('"next": "16.4.5"');
    expect(files["client/next.config.ts"]).toContain("/api/:path*");
    expect(files["client/lib/api.ts"]).not.toContain("import.meta.env");
    expect(files["package.json"]).toContain("scripts/py.mjs");
    expect(files[".gitignore"]).toContain(".venv/");
    expect(files[".gitignore"]).toContain(".next/");
    expect(files["server/.env.example"]).toContain("postgresql+asyncpg");
  });

  test("nestjs emits layered modules, migration, e2e and the shared Next.js client", () => {
    const files = buildFileMap(opts({ stack: "nestjs", language: "typescript", runtime: "node" }));
    const keys = Object.keys(files);
    for (const f of [
      "server/src/main.ts",
      "server/src/app.module.ts",
      "server/src/config/env.ts",
      "server/src/common/http-exception.filter.ts",
      "server/src/users/user.entity.ts",
      "server/src/users/users.controller.ts",
      "server/src/users/users.service.ts",
      "server/src/users/users.module.ts",
      "server/src/auth/auth.controller.ts",
      "server/src/auth/auth.service.ts",
      "server/src/auth/auth.module.ts",
      "server/src/auth/jwt-auth.guard.ts",
      "server/src/auth/refresh-token.entity.ts",
      "server/src/auth/dto/auth.dto.ts",
      "server/src/health/health.controller.ts",
      "server/src/database/data-source.ts",
      "server/src/database/migrations/1730000000000-InitialSchema.ts",
      "server/test/app.e2e-spec.ts",
      "server/nest-cli.json",
      "server/tsconfig.build.json",
      "client/app/layout.tsx",
      "client/app/page.tsx",
      "client/lib/api.ts",
      "client/next.config.ts",
      "client/package.json",
      "docker-compose.yml",
    ]) {
      expect(keys).toContain(f);
    }

    expect(keys).not.toContain("client/src/App.tsx");
    expect(keys).not.toContain("client/vite.config.ts");

    expect(files["server/package.json"]).toContain("@nestjs/core");
    expect(files["server/package.json"]).toContain("@nestjs/typeorm");
    expect(files["server/package.json"]).toContain("argon2");
    expect(files["server/package.json"]).not.toContain("mongoose");
    expect(files["server/src/auth/auth.controller.ts"]).toContain('@Post("refresh")');
    expect(files["server/src/auth/auth.service.ts"]).toContain("argon2.hash");
    expect(files["server/src/auth/auth.service.ts"]).toContain("revoked: true");
    expect(files["server/src/users/user.entity.ts"]).toContain("select: false");
    expect(files["server/src/config/env.ts"]).toContain("TYPEORM_SYNC=false in production");
    expect(files["server/src/database/migrations/1730000000000-InitialSchema.ts"]).toContain("ON DELETE CASCADE");
    expect(files["server/src/users/user-response.ts"]).toContain("full_name");
    expect(files["server/test/app.e2e-spec.ts"]).toContain("better-sqlite3");
    expect(files["server/test/app.e2e-spec.ts"]).toContain("/api/auth/refresh");
    expect(files["client/package.json"]).toContain('"next": "16.4.5"');
    expect(files["client/next.config.ts"]).toContain("/api/:path*");
    expect(files["package.json"]).toContain("cd server");
    expect(files["package.json"]).toContain("cd client");
    expect(files[".gitignore"]).toContain(".next/");
    expect(files[".gitignore"]).toContain("dist/");
    expect(files["server/.env.example"]).toContain("DATABASE_URL");
    expect(files["server/.env.example"]).toContain("JWT_SECRET");
    expect(files["README.md"]).toContain("NestJS");
  });

  test("elysia-drizzle emits bun elysia api, drizzle schema, tests and shared Next.js client", () => {
    const files = buildFileMap(opts({ stack: "elysia-drizzle", language: "typescript", runtime: "bun", packageManager: "bun" }));
    const keys = Object.keys(files);
    for (const f of [
      "server/package.json",
      "server/drizzle.config.ts",
      "server/Dockerfile",
      "server/src/index.ts",
      "server/src/app.ts",
      "server/src/config/env.ts",
      "server/src/core/security.ts",
      "server/src/core/rateLimit.ts",
      "server/src/db/schema.ts",
      "server/src/db/repository.ts",
      "server/src/db/seed.ts",
      "server/src/db/migrations/0000_initial.sql",
      "server/src/services/auth.ts",
      "server/src/routes/auth.ts",
      "server/src/routes/health.ts",
      "server/src/routes/users.ts",
      "server/tests/app.test.ts",
      "client/app/page.tsx",
      "client/lib/api.ts",
      "docker-compose.yml",
    ]) {
      expect(keys).toContain(f);
    }
    expect(files["server/src/core/security.ts"]).toContain("Bun.password.hash");
    expect(files["server/src/db/repository.ts"]).toContain("revokeRefreshTokenIfActive");
    expect(files["server/src/app.ts"]).toContain("swagger(");
    expect(files["docker-compose.yml"]).toContain("127.0.0.1:5432:5432");
  });

  test("go-chi-sqlc emits chi api, sqlc queries, goose migration, tests and shared Next.js client", () => {
    const files = buildFileMap(opts({ stack: "go-chi-sqlc", language: "go", runtime: "go", packageManager: "npm" }));
    const keys = Object.keys(files);
    for (const f of [
      "server/go.mod",
      "server/sqlc.yaml",
      "server/migrations/00001_initial.sql",
      "server/internal/db/queries/auth.sql",
      "server/internal/db/sqlc/auth.sql.go",
      "server/internal/security/security.go",
      "server/internal/server/server.go",
      "server/internal/server/server_test.go",
      "server/cmd/api/main.go",
      "server/Dockerfile",
      "client/app/page.tsx",
      "docker-compose.yml",
    ]) {
      expect(keys).toContain(f);
    }
    expect(files["server/internal/security/security.go"]).toContain("argon2.IDKey");
    expect(files["server/internal/db/sqlc/auth.sql.go"]).toContain("WHERE jti = $1 AND revoked = false");
    expect(files["docker-compose.yml"]).toContain("127.0.0.1:5432:5432");
  });

  test("axum-sqlx emits rust axum api, sqlx migration, integration test and shared Next.js client", () => {
    const files = buildFileMap(opts({ stack: "axum-sqlx", language: "rust", runtime: "rust", packageManager: "npm" }));
    const keys = Object.keys(files);
    for (const f of [
      "server/Cargo.toml",
      "server/migrations/0001_initial.sql",
      "server/src/config.rs",
      "server/src/error.rs",
      "server/src/security.rs",
      "server/src/repository.rs",
      "server/src/routes.rs",
      "server/src/lib.rs",
      "server/src/main.rs",
      "server/tests/api.rs",
      "server/Dockerfile",
      "client/app/page.tsx",
      "docker-compose.yml",
    ]) {
      expect(keys).toContain(f);
    }
    expect(files["server/src/security.rs"]).toContain("Argon2::default()");
    expect(files["server/src/repository.rs"]).toContain("WHERE jti = $1 AND revoked = false");
    expect(files["docker-compose.yml"]).toContain("127.0.0.1:5432:5432");
  });

  test("expo-api emits mobile expo app with SecureStore and hono drizzle api", () => {
    const files = buildFileMap(opts({ stack: "expo-api", language: "typescript", runtime: "bun", packageManager: "bun" }));
    const keys = Object.keys(files);
    for (const f of [
      "mobile/package.json",
      "mobile/app.json",
      "mobile/App.tsx",
      "mobile/src/lib/api.ts",
      "server/package.json",
      "server/src/app.ts",
      "server/src/db/schema.ts",
      "server/src/db/repository.ts",
      "server/tests/app.test.ts",
      "docker-compose.yml",
    ]) {
      expect(keys).toContain(f);
    }
    expect(files["mobile/src/lib/api.ts"]).toContain("expo-secure-store");
    expect(files["mobile/src/lib/api.ts"]).toContain("refreshInFlight");
    expect(files["docker-compose.yml"]).toContain("127.0.0.1:5432:5432");
  });

  test("spring-boot emits java 21 api with flyway, rbac, swagger, mockmvc test and shared client", () => {
    const files = buildFileMap(opts({ stack: "spring-boot", language: "java", runtime: "java", packageManager: "npm" }));
    const keys = Object.keys(files);
    for (const f of [
      "server/pom.xml",
      "server/src/main/resources/application.yml",
      "server/src/main/resources/db/migration/V1__initial_schema.sql",
      "server/src/main/java/com/example/api/security/SecurityConfig.java",
      "server/src/main/java/com/example/api/service/AuthService.java",
      "server/src/main/java/com/example/api/web/UsersController.java",
      "server/src/test/java/com/example/api/AuthFlowTest.java",
      "server/Dockerfile",
      "client/app/page.tsx",
      "docker-compose.yml",
    ]) {
      expect(keys).toContain(f);
    }
    expect(files["server/src/main/java/com/example/api/web/UsersController.java"]).toContain("hasRole('ADMIN')");
    expect(files["server/src/main/java/com/example/api/repository/RefreshTokenRepository.java"]).toContain("AND t.revoked = false");
  });

  test("laravel emits api with jwt rotation, mailpit, form requests, resources and shared client", () => {
    const files = buildFileMap(opts({ stack: "laravel", language: "php", runtime: "php", packageManager: "npm" }));
    const keys = Object.keys(files);
    for (const f of [
      "server/composer.json",
      "server/routes/api.php",
      "server/bootstrap/app.php",
      "server/app/Services/JwtService.php",
      "server/app/Http/Controllers/AuthController.php",
      "server/app/Http/Requests/SignupRequest.php",
      "server/app/Http/Resources/UserResource.php",
      "server/tests/Feature/AuthFlowTest.php",
      "server/Dockerfile",
      "client/app/page.tsx",
      "docker-compose.yml",
    ]) {
      expect(keys).toContain(f);
    }
    expect(files["docker-compose.yml"]).toContain("axllent/mailpit");
    expect(files["server/app/Http/Controllers/AuthController.php"]).toContain("->where('revoked', false)");
  });

  test("dotnet-nextjs emits .NET 9 minimal API with EF Core, Scalar, xUnit and shared client", () => {
    const files = buildFileMap(opts({ stack: "dotnet-nextjs", language: "csharp", runtime: "dotnet", packageManager: "npm" }));
    const keys = Object.keys(files);
    for (const f of [
      "server/Api/Api.csproj",
      "server/Api/Program.cs",
      "server/Api/Data/AppDbContext.cs",
      "server/Api/Security/JwtService.cs",
      "server/Api.Tests/Api.Tests.csproj",
      "server/Api.Tests/AuthFlowTests.cs",
      "server/Dockerfile",
      "client/app/page.tsx",
      "docker-compose.yml",
    ]) {
      expect(keys).toContain(f);
    }
    expect(files["server/Api/Program.cs"]).toContain("ExecuteUpdateAsync");
    expect(files["server/Api/Program.cs"]).toContain("MapScalarApiReference");
  });

  test("rails-nextjs emits rails 8 api with solid queue, jwt rotation, rspec and shared client", () => {
    const files = buildFileMap(opts({ stack: "rails-nextjs", language: "ruby", runtime: "ruby", packageManager: "npm" }));
    const keys = Object.keys(files);
    for (const f of [
      "server/Gemfile",
      "server/config/routes.rb",
      "server/app/models/user.rb",
      "server/app/services/jwt_service.rb",
      "server/app/jobs/welcome_email_job.rb",
      "server/app/controllers/api/auth_controller.rb",
      "server/spec/requests/auth_spec.rb",
      "server/Dockerfile",
      "client/app/page.tsx",
      "docker-compose.yml",
    ]) {
      expect(keys).toContain(f);
    }
    expect(files["server/Gemfile"]).toContain("solid_queue");
    expect(files["server/app/controllers/api/auth_controller.rb"]).toContain("revoked: false).update_all");
  });

  test("security and reliability invariants across templates", () => {
    for (const stack of STACK_IDS) {
      const o =
        stack === "go-fiber" || stack === "go-chi-sqlc"
          ? opts({ stack, language: "go", runtime: "go", packageManager: "npm" })
          : stack === "axum-sqlx"
            ? opts({ stack, language: "rust", runtime: "rust", packageManager: "npm" })
            : stack === "spring-boot"
              ? opts({ stack, language: "java", runtime: "java", packageManager: "npm" })
              : stack === "laravel"
                ? opts({ stack, language: "php", runtime: "php", packageManager: "npm" })
                : stack === "dotnet-nextjs"
                  ? opts({ stack, language: "csharp", runtime: "dotnet", packageManager: "npm" })
                  : stack === "rails-nextjs"
                    ? opts({ stack, language: "ruby", runtime: "ruby", packageManager: "npm" })
                    : stack === "fastapi"
                      ? opts({ stack, language: "python", runtime: "python", packageManager: "npm" })
                      : stack === "elysia-drizzle" || stack === "expo-api"
                        ? opts({ stack, language: "typescript", runtime: "bun", packageManager: "bun" })
                        : opts({ stack, packageManager: "bun" });
      const files = buildFileMap(o);
      expect(files["README.md"], `${stack}: README should not use --prefix`).not.toContain("--prefix");
      expect(files["docker-compose.yml"], `${stack}: DB port bound to localhost`).toContain("127.0.0.1:");
    }

    const mern = buildFileMap(opts({ stack: "mern" }));
    expect(mern["server/package.json"]).toContain('"@types/express": "^4.17.21"');

    const hono = buildFileMap(opts({ stack: "hono-pg" }));
    expect(hono["server/src/routes/users.ts"]).toContain("23505");
    expect(hono["server/src/routes/users.ts"]).toContain("ready = null");

    const go = buildFileMap(opts({ stack: "go-fiber", language: "go", runtime: "go" }));
    expect(go["server/internal/handlers/users.go"]).toContain("rows.Err()");
    expect(go["server/internal/handlers/users.go"]).toContain("memory = []models.User{}");

    const fastapi = buildFileMap(opts({ stack: "fastapi", language: "python", runtime: "python" }));
    expect(fastapi["server/app/services/auth.py"]).toContain("RefreshToken.revoked.is_(False)");
    expect(fastapi["server/app/services/auth.py"]).toContain("expires_at <= datetime.now(UTC)");
    expect(fastapi["client/lib/api.ts"]).toContain("refreshInFlight");
  });

  test("every template file is non-empty", () => {
    for (const stack of STACK_IDS) {
      const o =
        stack === "go-fiber"
          ? opts({ stack, language: "go", runtime: "go" })
          : stack === "fastapi"
            ? opts({ stack, language: "python", runtime: "python" })
            : opts({ stack });
      for (const [name, content] of Object.entries(buildFileMap(o))) {
        expect(content.length, `${stack}:${name}`).toBeGreaterThan(0);
      }
    }
  });
});
