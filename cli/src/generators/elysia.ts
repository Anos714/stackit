import type { ProjectOptions } from "../types/index.ts";
import type { FileMap } from "../utils/fs.ts";
import { runScript } from "./common.ts";

/*
 * Elysia + Drizzle stack: Next.js (App Router, TypeScript) client + Bun-native Elysia API.
 *
 * Same depth bar as FastAPI and NestJS, tuned for Bun:
 *   - layered API (routes → services → repository → Drizzle schema)
 *   - real auth: Argon2id via Bun.password + JWT (jose) access/refresh with atomic rotation
 *   - Drizzle ORM + Postgres migrations + seed script + dev auto-create
 *   - Swagger / OpenAPI docs at /swagger, rate limiting, security headers
 *   - bun test e2e suite on in-memory bun:sqlite, strict tsc, multi-stage Dockerfile
 */

const DEV_JWT_SECRET = "dev-only-change-me-replace-before-production-32b";

const SERVER_PACKAGE_JSON = `{
  "name": "server",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "bun --hot src/index.ts",
    "start": "bun src/index.ts",
    "build": "bun build src/index.ts --target bun --outfile dist/index.js",
    "typecheck": "bunx tsc --noEmit",
    "test": "bun test",
    "db:generate": "bunx drizzle-kit generate",
    "db:migrate": "bunx drizzle-kit migrate",
    "db:seed": "bun src/db/seed.ts"
  },
  "dependencies": {
    "@elysiajs/cors": "^1.2.0",
    "@elysiajs/swagger": "^1.2.0",
    "drizzle-orm": "^0.40.0",
    "elysia": "^1.2.25",
    "jose": "^5.9.6",
    "postgres": "^3.4.5",
    "zod": "^3.24.2"
  },
  "devDependencies": {
    "@types/bun": "^1.2.0",
    "drizzle-kit": "^0.30.4",
    "typescript": "^5.8.3"
  }
}
`;

const SERVER_TSCONFIG = `{
  "compilerOptions": {
    "lib": ["ESNext"],
    "target": "ESNext",
    "module": "Preserve",
    "moduleDetection": "force",
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "strict": true,
    "skipLibCheck": true,
    "noUncheckedIndexedAccess": true,
    "noFallthroughCasesInSwitch": true,
    "noEmit": true,
    "types": ["bun"]
  },
  "include": ["src", "tests"]
}
`;

const DRIZZLE_CONFIG = `import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./src/db/migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/stackit",
  },
});
`;

const ENV_EXAMPLE = `# Copy to server/.env (Bun loads .env automatically).
NODE_ENV=development
PORT=5000
CLIENT_URL=http://localhost:3000

# Postgres — started by \`docker compose up -d\`.
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/stackit

# Dev creates tables on boot. In production set this to false and run:
#   bun run db:migrate
AUTO_CREATE_TABLES=true

# Must be at least 32 characters. Generate one:
#   bun -e "console.log(Buffer.from(crypto.getRandomValues(new Uint8Array(48))).toString('base64url'))"
JWT_SECRET=${DEV_JWT_SECRET}
ACCESS_TOKEN_EXPIRE_MINUTES=15
REFRESH_TOKEN_EXPIRE_DAYS=7
`;

const ENV_TS = `import { z } from "zod";

const DEV_SECRET = "${DEV_JWT_SECRET}";

const envSchema = z.object({
  NODE_ENV: z.string().default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  CLIENT_URL: z.string().url().default("http://localhost:3000"),
  DATABASE_URL: z.string().min(1).default("postgresql://postgres:postgres@localhost:5432/stackit"),
  AUTO_CREATE_TABLES: z.enum(["true", "false"]).default("true"),
  JWT_SECRET: z.string().min(32).default(DEV_SECRET),
  ACCESS_TOKEN_EXPIRE_MINUTES: z.coerce.number().int().positive().default(15),
  REFRESH_TOKEN_EXPIRE_DAYS: z.coerce.number().int().positive().default(7),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(raw: Record<string, string | undefined> = process.env): Env {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => \`\${i.path.join(".")}: \${i.message}\`)
      .join("; ");
    throw new Error(\`Invalid environment configuration — \${issues}\`);
  }
  const data = parsed.data;
  const isDev = ["development", "dev", "test", "local"].includes(data.NODE_ENV.toLowerCase());
  if (!isDev) {
    if (data.JWT_SECRET === DEV_SECRET) {
      throw new Error("Set a strong JWT_SECRET (>= 32 chars) outside development");
    }
    if (data.AUTO_CREATE_TABLES === "true") {
      throw new Error("Set AUTO_CREATE_TABLES=false outside development and run migrations");
    }
  }
  return data;
}
`;

const ERRORS_TS = `export class AppError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "AppError";
    this.status = status;
  }
}
`;

const SECURITY_TS = `import { SignJWT, jwtVerify } from "jose";

export type TokenType = "access" | "refresh";

export interface TokenPayload {
  sub: string;
  type: TokenType;
  jti: string;
}

function secretKey(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

/** Hash passwords using Bun's built-in Argon2id implementation (no native addons). */
export function hashPassword(password: string): Promise<string> {
  return Bun.password.hash(password, { algorithm: "argon2id" });
}

export function verifyPassword(password: string, hash: string): Promise<boolean> {
  return Bun.password.verify(password, hash);
}

export async function signToken(
  secret: string,
  sub: string,
  type: TokenType,
  expiresInSeconds: number,
  jti: string = crypto.randomUUID(),
): Promise<{ token: string; jti: string }> {
  const token = await new SignJWT({ type, jti })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(sub)
    .setJti(jti)
    .setIssuedAt()
    .setExpirationTime(\`\${expiresInSeconds}s\`)
    .sign(secretKey(secret));
  return { token, jti };
}

export async function verifyToken(
  secret: string,
  token: string,
  expectedType: TokenType,
): Promise<TokenPayload> {
  const { payload } = await jwtVerify(token, secretKey(secret), { algorithms: ["HS256"] });
  if (payload.type !== expectedType) {
    throw new Error(\`Expected a \${expectedType} token\`);
  }
  if (typeof payload.sub !== "string" || typeof payload.jti !== "string") {
    throw new Error("Token is missing required claims");
  }
  return { sub: payload.sub, type: expectedType, jti: payload.jti };
}
`;

const RATE_LIMIT_TS = `interface Bucket {
  count: number;
  resetAt: number;
}

/** Lightweight in-memory sliding-window limiter for auth routes (use Redis in multi-instance prod). */
export function createRateLimiter(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, Bucket>();

  return function check(key: string): boolean {
    const now = Date.now();
    const existing = buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    if (existing.count >= maxRequests) return false;
    existing.count += 1;
    return true;
  };
}
`;

const SCHEMA_TS = `import { boolean, index, pgTable, timestamp, varchar } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: varchar("id", { length: 36 }).primaryKey(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  fullName: varchar("full_name", { length: 80 }).notNull(),
  hashedPassword: varchar("hashed_password", { length: 255 }).notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const refreshTokens = pgTable(
  "refresh_tokens",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    jti: varchar("jti", { length: 64 }).notNull().unique(),
    revoked: boolean("revoked").notNull().default(false),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("ix_refresh_tokens_user_id").on(table.userId)],
);

export type UserRow = typeof users.$inferSelect;
export type RefreshTokenRow = typeof refreshTokens.$inferSelect;
`;

const DB_INDEX_TS = `import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.ts";

export function createDb(databaseUrl: string) {
  const client = postgres(databaseUrl, { max: 10 });
  const db = drizzle(client, { schema });
  return { db, client };
}

export async function ensureTables(client: ReturnType<typeof postgres>): Promise<void> {
  await client\`
    CREATE TABLE IF NOT EXISTS users (
      id VARCHAR(36) PRIMARY KEY,
      email VARCHAR(255) NOT NULL UNIQUE,
      full_name VARCHAR(80) NOT NULL,
      hashed_password VARCHAR(255) NOT NULL,
      is_active BOOLEAN NOT NULL DEFAULT true,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  \`;
  await client\`
    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id VARCHAR(36) PRIMARY KEY,
      user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      jti VARCHAR(64) NOT NULL UNIQUE,
      revoked BOOLEAN NOT NULL DEFAULT false,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  \`;
  await client\`
    CREATE INDEX IF NOT EXISTS ix_refresh_tokens_user_id ON refresh_tokens (user_id)
  \`;
}
`;

const MIGRATION_SQL = `CREATE TABLE IF NOT EXISTS "users" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "email" varchar(255) NOT NULL UNIQUE,
  "full_name" varchar(80) NOT NULL,
  "hashed_password" varchar(255) NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "refresh_tokens" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "jti" varchar(64) NOT NULL UNIQUE,
  "revoked" boolean DEFAULT false NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "ix_refresh_tokens_user_id" ON "refresh_tokens" ("user_id");
`;

const REPOSITORY_TS = `import { and, desc, eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type * as schema from "./schema.ts";
import { refreshTokens, users } from "./schema.ts";

export interface UserEntity {
  id: string;
  email: string;
  fullName: string;
  hashedPassword: string;
  isActive: boolean;
  createdAt: Date;
}

export interface RefreshTokenEntity {
  id: string;
  userId: string;
  jti: string;
  revoked: boolean;
  expiresAt: Date;
}

export interface UserResponse {
  id: string;
  email: string;
  full_name: string;
  is_active: boolean;
  created_at: string;
}

export function presentUser(user: UserEntity): UserResponse {
  return {
    id: user.id,
    email: user.email,
    full_name: user.fullName,
    is_active: user.isActive,
    created_at: user.createdAt.toISOString(),
  };
}

export interface AuthRepository {
  ping(): Promise<void>;
  findUserByEmail(email: string): Promise<UserEntity | null>;
  findUserById(id: string): Promise<UserEntity | null>;
  listUsers(): Promise<UserEntity[]>;
  createUser(input: { email: string; fullName: string; hashedPassword: string }): Promise<UserEntity>;
  createRefreshToken(input: { userId: string; jti: string; expiresAt: Date }): Promise<void>;
  findRefreshToken(jti: string): Promise<RefreshTokenEntity | null>;
  /** Atomically mark an active refresh token revoked. Returns false if already revoked or missing. */
  revokeRefreshTokenIfActive(jti: string): Promise<boolean>;
}

export function createPostgresRepository(
  db: PostgresJsDatabase<typeof schema>,
): AuthRepository {
  return {
    async ping() {
      await db.execute("SELECT 1");
    },

    async findUserByEmail(email) {
      const [row] = await db.select().from(users).where(eq(users.email, email)).limit(1);
      return row ?? null;
    },

    async findUserById(id) {
      const [row] = await db.select().from(users).where(eq(users.id, id)).limit(1);
      return row ?? null;
    },

    async listUsers() {
      return db.select().from(users).orderBy(desc(users.createdAt));
    },

    async createUser(input) {
      const [row] = await db
        .insert(users)
        .values({
          id: crypto.randomUUID(),
          email: input.email,
          fullName: input.fullName,
          hashedPassword: input.hashedPassword,
        })
        .returning();
      if (!row) throw new Error("Failed to insert user");
      return row;
    },

    async createRefreshToken(input) {
      await db.insert(refreshTokens).values({
        id: crypto.randomUUID(),
        userId: input.userId,
        jti: input.jti,
        expiresAt: input.expiresAt,
      });
    },

    async findRefreshToken(jti) {
      const [row] = await db
        .select()
        .from(refreshTokens)
        .where(eq(refreshTokens.jti, jti))
        .limit(1);
      return row ?? null;
    },

    async revokeRefreshTokenIfActive(jti) {
      const updated = await db
        .update(refreshTokens)
        .set({ revoked: true })
        .where(and(eq(refreshTokens.jti, jti), eq(refreshTokens.revoked, false)))
        .returning({ id: refreshTokens.id });
      return updated.length === 1;
    },
  };
}
`;

const SEED_TS = `import { loadEnv } from "../config/env.ts";
import { hashPassword } from "../core/security.ts";
import { createDb, ensureTables } from "./index.ts";
import { createPostgresRepository } from "./repository.ts";

const env = loadEnv();
const { db, client } = createDb(env.DATABASE_URL);
await ensureTables(client);

const repo = createPostgresRepository(db);
const email = "demo@example.com";
const existing = await repo.findUserByEmail(email);

if (!existing) {
  await repo.createUser({
    email,
    fullName: "Demo User",
    hashedPassword: await hashPassword("demo-password-123"),
  });
  console.log(\`Seeded \${email} (password: demo-password-123)\`);
} else {
  console.log(\`Seed skipped: \${email} already exists\`);
}

await client.end();
`;

const AUTH_SERVICE_TS = `import type { Env } from "../config/env.ts";
import { AppError } from "../core/errors.ts";
import { hashPassword, signToken, verifyPassword, verifyToken } from "../core/security.ts";
import type { AuthRepository, UserEntity } from "../db/repository.ts";

export interface TokenPair {
  access_token: string;
  refresh_token: string;
  token_type: "bearer";
  expires_in: number;
}

export function createAuthService(repo: AuthRepository, env: Env) {
  const accessSeconds = env.ACCESS_TOKEN_EXPIRE_MINUTES * 60;
  const refreshSeconds = env.REFRESH_TOKEN_EXPIRE_DAYS * 86400;

  async function issueTokens(user: UserEntity): Promise<TokenPair> {
    const access = await signToken(env.JWT_SECRET, user.id, "access", accessSeconds);
    const refresh = await signToken(env.JWT_SECRET, user.id, "refresh", refreshSeconds);
    await repo.createRefreshToken({
      userId: user.id,
      jti: refresh.jti,
      expiresAt: new Date(Date.now() + refreshSeconds * 1000),
    });
    return {
      access_token: access.token,
      refresh_token: refresh.token,
      token_type: "bearer",
      expires_in: accessSeconds,
    };
  }

  return {
    async signup(input: { email: string; full_name: string; password: string }): Promise<UserEntity> {
      const email = input.email.toLowerCase();
      if (await repo.findUserByEmail(email)) {
        throw new AppError(409, "Email already registered");
      }
      try {
        return await repo.createUser({
          email,
          fullName: input.full_name,
          hashedPassword: await hashPassword(input.password),
        });
      } catch (err) {
        const code = (err as { code?: string; cause?: { code?: string } })?.code ??
          (err as { cause?: { code?: string } })?.cause?.code;
        if (code === "23505" || code === "SQLITE_CONSTRAINT_UNIQUE") {
          throw new AppError(409, "Email already registered");
        }
        throw err;
      }
    },

    async login(email: string, password: string): Promise<TokenPair> {
      const user = await repo.findUserByEmail(email.toLowerCase());
      if (!user || !(await verifyPassword(password, user.hashedPassword))) {
        throw new AppError(401, "Incorrect email or password");
      }
      if (!user.isActive) throw new AppError(403, "Inactive user");
      return issueTokens(user);
    },

    async rotate(refreshToken: string): Promise<TokenPair> {
      let payload;
      try {
        payload = await verifyToken(env.JWT_SECRET, refreshToken, "refresh");
      } catch {
        throw new AppError(401, "Invalid or expired token");
      }
      const stored = await repo.findRefreshToken(payload.jti);
      if (!stored || stored.revoked) {
        throw new AppError(401, "Refresh token has been revoked");
      }
      if (stored.expiresAt.getTime() <= Date.now()) {
        throw new AppError(401, "Refresh token has expired");
      }
      const user = await repo.findUserById(payload.sub);
      if (!user || !user.isActive) {
        throw new AppError(401, "User not found or inactive");
      }
      const revoked = await repo.revokeRefreshTokenIfActive(payload.jti);
      if (!revoked) {
        throw new AppError(401, "Refresh token has been revoked");
      }
      return issueTokens(user);
    },

    async logout(refreshToken: string): Promise<void> {
      try {
        const payload = await verifyToken(env.JWT_SECRET, refreshToken, "refresh");
        await repo.revokeRefreshTokenIfActive(payload.jti);
      } catch {
        // Logout is idempotent: unknown or expired tokens are a no-op.
      }
    },

    async authenticateAccess(authHeader: string | null): Promise<UserEntity> {
      if (!authHeader?.startsWith("Bearer ")) {
        throw new AppError(401, "Not authenticated");
      }
      let payload;
      try {
        payload = await verifyToken(env.JWT_SECRET, authHeader.slice(7), "access");
      } catch {
        throw new AppError(401, "Invalid or expired token");
      }
      const user = await repo.findUserById(payload.sub);
      if (!user || !user.isActive) {
        throw new AppError(401, "User not found or inactive");
      }
      return user;
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
`;

const HEALTH_ROUTE_TS = `import { Elysia } from "elysia";
import { AppError } from "../core/errors.ts";
import type { AuthRepository } from "../db/repository.ts";

const startedAt = Date.now();

export function healthRoutes(repo: AuthRepository) {
  return new Elysia({ prefix: "/api/health" })
    .get("/", () => ({
      status: "ok",
      uptime: Number(((Date.now() - startedAt) / 1000).toFixed(3)),
    }))
    .get("/ready", async () => {
      try {
        await repo.ping();
      } catch {
        throw new AppError(503, "database unavailable");
      }
      return { status: "ready", database: "ok" };
    });
}
`;

const AUTH_ROUTE_TS = `import { Elysia, t } from "elysia";
import { AppError } from "../core/errors.ts";
import { createRateLimiter } from "../core/rateLimit.ts";
import { presentUser } from "../db/repository.ts";
import type { AuthService } from "../services/auth.ts";

export function authRoutes(auth: AuthService) {
  const limit = createRateLimiter(30, 60_000);

  const checkRate = (request: Request) => {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    if (!limit(ip)) {
      throw new AppError(429, "Too many requests — try again shortly");
    }
  };

  return new Elysia({ prefix: "/api/auth" })
    .post(
      "/signup",
      async ({ body, set, request }) => {
        checkRate(request);
        const user = await auth.signup(body);
        set.status = 201;
        return presentUser(user);
      },
      {
        body: t.Object({
          email: t.String({ format: "email" }),
          full_name: t.String({ minLength: 1, maxLength: 80 }),
          password: t.String({ minLength: 8, maxLength: 128 }),
        }),
      },
    )
    .post(
      "/login",
      async ({ body, request }) => {
        checkRate(request);
        return auth.login(body.email, body.password);
      },
      {
        body: t.Object({
          email: t.String({ format: "email" }),
          password: t.String({ minLength: 1, maxLength: 128 }),
        }),
      },
    )
    .post(
      "/refresh",
      async ({ body }) => auth.rotate(body.refresh_token),
      {
        body: t.Object({
          refresh_token: t.String({ minLength: 1 }),
        }),
      },
    )
    .post(
      "/logout",
      async ({ body }) => {
        await auth.logout(body.refresh_token);
        return { message: "Logged out" };
      },
      {
        body: t.Object({
          refresh_token: t.String({ minLength: 1 }),
        }),
      },
    )
    .get("/me", async ({ request }) => {
      const user = await auth.authenticateAccess(request.headers.get("authorization"));
      return presentUser(user);
    });
}
`;

const USERS_ROUTE_TS = `import { Elysia } from "elysia";
import { presentUser, type AuthRepository } from "../db/repository.ts";
import type { AuthService } from "../services/auth.ts";

export function usersRoutes(repo: AuthRepository, auth: AuthService) {
  return new Elysia({ prefix: "/api/users" }).get("/", async ({ request }) => {
    await auth.authenticateAccess(request.headers.get("authorization"));
    const rows = await repo.listUsers();
    return rows.map(presentUser);
  });
}
`;

const APP_TS = `import { cors } from "@elysiajs/cors";
import { swagger } from "@elysiajs/swagger";
import { Elysia } from "elysia";
import type { Env } from "./config/env.ts";
import { AppError } from "./core/errors.ts";
import type { AuthRepository } from "./db/repository.ts";
import { authRoutes } from "./routes/auth.ts";
import { healthRoutes } from "./routes/health.ts";
import { usersRoutes } from "./routes/users.ts";
import { createAuthService } from "./services/auth.ts";

export function createApp(repo: AuthRepository, env: Env, projectName = "__PROJECT_NAME__") {
  const auth = createAuthService(repo, env);

  return new Elysia()
    .use(
      cors({
        origin: env.CLIENT_URL,
        credentials: true,
      }),
    )
    .onAfterHandle(({ set }) => {
      set.headers["x-content-type-options"] = "nosniff";
      set.headers["x-frame-options"] = "DENY";
      set.headers["referrer-policy"] = "strict-origin-when-cross-origin";
    })
    .use(
      swagger({
        path: "/swagger",
        documentation: {
          info: { title: \`\${projectName} API\`, version: "0.1.0" },
        },
      }),
    )
    .onError(({ error, code, set }) => {
      if (error instanceof AppError) {
        set.status = error.status;
        return { detail: error.message };
      }
      if (code === "VALIDATION") {
        set.status = 400;
        return { detail: "Invalid request payload" };
      }
      if (code === "NOT_FOUND") {
        set.status = 404;
        return { detail: "Not found" };
      }
      console.error(error);
      set.status = 500;
      return { detail: "Internal server error" };
    })
    .get("/", () => ({
      name: projectName,
      docs: "/swagger",
      health: "/api/health",
    }))
    .use(healthRoutes(repo))
    .use(authRoutes(auth))
    .use(usersRoutes(repo, auth));
}
`;

const INDEX_TS = `import { createApp } from "./app.ts";
import { loadEnv } from "./config/env.ts";
import { createDb, ensureTables } from "./db/index.ts";
import { createPostgresRepository } from "./db/repository.ts";

const env = loadEnv();
const { db, client } = createDb(env.DATABASE_URL);

if (env.AUTO_CREATE_TABLES === "true") {
  await ensureTables(client);
}

const repo = createPostgresRepository(db);
const app = createApp(repo, env).listen(env.PORT);

console.log(\`API listening on http://localhost:\${app.server?.port ?? env.PORT}\`);
console.log(\`Swagger UI at http://localhost:\${app.server?.port ?? env.PORT}/swagger\`);
`;

const TEST_TS = `import { Database } from "bun:sqlite";
import { beforeAll, describe, expect, test } from "bun:test";
import { createApp } from "../src/app.ts";
import { loadEnv } from "../src/config/env.ts";
import type { AuthRepository, RefreshTokenEntity, UserEntity } from "../src/db/repository.ts";

function createSqliteRepo(): AuthRepository {
  const sqlite = new Database(":memory:");
  sqlite.run(\`
    CREATE TABLE users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      hashed_password TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
  \`);
  sqlite.run(\`
    CREATE TABLE refresh_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      jti TEXT NOT NULL UNIQUE,
      revoked INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  \`);

  const mapUser = (r: Record<string, unknown> | null): UserEntity | null =>
    r
      ? {
          id: String(r.id),
          email: String(r.email),
          fullName: String(r.full_name),
          hashedPassword: String(r.hashed_password),
          isActive: Boolean(r.is_active),
          createdAt: new Date(String(r.created_at)),
        }
      : null;

  const mapToken = (r: Record<string, unknown> | null): RefreshTokenEntity | null =>
    r
      ? {
          id: String(r.id),
          userId: String(r.user_id),
          jti: String(r.jti),
          revoked: Boolean(r.revoked),
          expiresAt: new Date(String(r.expires_at)),
        }
      : null;

  return {
    async ping() {
      sqlite.query("SELECT 1").get();
    },
    async findUserByEmail(email) {
      return mapUser(sqlite.query("SELECT * FROM users WHERE email = ?").get(email) as Record<string, unknown> | null);
    },
    async findUserById(id) {
      return mapUser(sqlite.query("SELECT * FROM users WHERE id = ?").get(id) as Record<string, unknown> | null);
    },
    async listUsers() {
      const rows = sqlite.query("SELECT * FROM users ORDER BY created_at DESC").all() as Record<string, unknown>[];
      return rows.map((r) => mapUser(r)!);
    },
    async createUser(input) {
      const id = crypto.randomUUID();
      const createdAt = new Date().toISOString();
      sqlite
        .query("INSERT INTO users (id, email, full_name, hashed_password, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)")
        .run(id, input.email, input.fullName, input.hashedPassword, createdAt);
      return { id, email: input.email, fullName: input.fullName, hashedPassword: input.hashedPassword, isActive: true, createdAt: new Date(createdAt) };
    },
    async createRefreshToken(input) {
      sqlite
        .query("INSERT INTO refresh_tokens (id, user_id, jti, revoked, expires_at, created_at) VALUES (?, ?, ?, 0, ?, ?)")
        .run(crypto.randomUUID(), input.userId, input.jti, input.expiresAt.toISOString(), new Date().toISOString());
    },
    async findRefreshToken(jti) {
      return mapToken(sqlite.query("SELECT * FROM refresh_tokens WHERE jti = ?").get(jti) as Record<string, unknown> | null);
    },
    async revokeRefreshTokenIfActive(jti) {
      const res = sqlite.query("UPDATE refresh_tokens SET revoked = 1 WHERE jti = ? AND revoked = 0").run(jti);
      return res.changes === 1;
    },
  };
}

const SIGNUP = {
  email: "ada@example.com",
  full_name: "Ada Lovelace",
  password: "correct-horse-battery",
};

describe("Elysia API (e2e)", () => {
  let app: ReturnType<typeof createApp>;

  const req = (path: string, init?: RequestInit) =>
    app.handle(new Request(\`http://localhost\${path}\`, init));

  const jsonReq = (path: string, body: unknown, method = "POST") =>
    req(path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  beforeAll(() => {
    const env = loadEnv({
      NODE_ENV: "test",
      JWT_SECRET: "test-secret-that-is-at-least-32-characters-long",
    });
    app = createApp(createSqliteRepo(), env, "test");
  });

  test("serves health and readiness", async () => {
    const health = await req("/api/health");
    expect(health.status).toBe(200);
    expect((await health.json() as { status: string }).status).toBe("ok");

    const ready = await req("/api/health/ready");
    expect(ready.status).toBe(200);
    expect((await ready.json() as { database: string }).database).toBe("ok");
  });

  test("runs full auth flow with refresh rotation and logout", async () => {
    const signup = await jsonReq("/api/auth/signup", SIGNUP);
    expect(signup.status).toBe(201);
    const created = await signup.json() as Record<string, unknown>;
    expect(created.email).toBe(SIGNUP.email);
    expect(created.hashed_password).toBeUndefined();

    const dup = await jsonReq("/api/auth/signup", SIGNUP);
    expect(dup.status).toBe(409);

    const bad = await jsonReq("/api/auth/login", { email: SIGNUP.email, password: "wrong" });
    expect(bad.status).toBe(401);

    const login = await jsonReq("/api/auth/login", { email: SIGNUP.email, password: SIGNUP.password });
    expect(login.status).toBe(200);
    const tokens = await login.json() as { access_token: string; refresh_token: string };

    const me = await req("/api/auth/me", {
      headers: { Authorization: \`Bearer \${tokens.access_token}\` },
    });
    expect(me.status).toBe(200);
    expect((await me.json() as { full_name: string }).full_name).toBe(SIGNUP.full_name);

    const refreshed = await jsonReq("/api/auth/refresh", { refresh_token: tokens.refresh_token });
    expect(refreshed.status).toBe(200);
    const rotated = await refreshed.json() as { refresh_token: string };

    // Old token must be rejected after rotation.
    const replay = await jsonReq("/api/auth/refresh", { refresh_token: tokens.refresh_token });
    expect(replay.status).toBe(401);

    const logout = await jsonReq("/api/auth/logout", { refresh_token: rotated.refresh_token });
    expect(logout.status).toBe(200);

    const afterLogout = await jsonReq("/api/auth/refresh", { refresh_token: rotated.refresh_token });
    expect(afterLogout.status).toBe(401);
  });

  test("validates signup payload and protects /api/users", async () => {
    const unauth = await req("/api/users");
    expect(unauth.status).toBe(401);

    const invalid = await jsonReq("/api/auth/signup", {
      email: "not-an-email",
      full_name: "",
      password: "short",
    });
    expect(invalid.status).toBe(400);

    const login = await jsonReq("/api/auth/login", { email: SIGNUP.email, password: SIGNUP.password });
    const tokens = await login.json() as { access_token: string };

    const users = await req("/api/users", {
      headers: { Authorization: \`Bearer \${tokens.access_token}\` },
    });
    expect(users.status).toBe(200);
    const list = await users.json() as Record<string, unknown>[];
    expect(list.length).toBeGreaterThanOrEqual(1);
    expect(list[0]?.hashed_password).toBeUndefined();
  });
});
`;

const DOCKERFILE = `FROM oven/bun:1.2-alpine AS deps
WORKDIR /app
COPY package.json bun.lock* ./
RUN bun install --production

FROM oven/bun:1.2-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY src ./src
COPY package.json ./
EXPOSE 5000
USER bun
CMD ["bun", "src/index.ts"]
`;

const COMPOSE = `services:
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
`;

export const ELYSIA_GITIGNORE_EXTRA = `# next.js
.next/
next-env.d.ts
*.tsbuildinfo
`;

export function elysiaRootPackageJson(o: ProjectOptions): string {
  const pm = o.packageManager;
  return (
    JSON.stringify(
      {
        name: o.projectName,
        version: "0.1.0",
        private: true,
        type: "module",
        scripts: {
          dev: `concurrently "cd server && ${runScript(pm, "dev")}" "cd client && ${runScript(pm, "dev")}"`,
          "dev:api": `cd server && ${runScript(pm, "dev")}`,
          "dev:client": `cd client && ${runScript(pm, "dev")}`,
          "db:up": "docker compose up -d",
          "db:down": "docker compose down",
          "db:generate": `cd server && ${runScript(pm, "db:generate")}`,
          "db:migrate": `cd server && ${runScript(pm, "db:migrate")}`,
          "db:seed": `cd server && ${runScript(pm, "db:seed")}`,
          test: `cd server && ${runScript(pm, "test")}`,
          typecheck: `cd server && ${runScript(pm, "typecheck")}`,
          build: `cd server && ${runScript(pm, "build")} && cd ../client && ${runScript(pm, "build")}`,
        },
        devDependencies: { concurrently: "^9.1.2" },
      },
      null,
      2,
    ) + "\n"
  );
}

export function elysiaFiles(o: ProjectOptions): FileMap {
  const sub = (s: string) => s.replaceAll("__PROJECT_NAME__", o.projectName);
  return {
    "server/package.json": SERVER_PACKAGE_JSON,
    "server/tsconfig.json": SERVER_TSCONFIG,
    "server/drizzle.config.ts": DRIZZLE_CONFIG,
    "server/.env.example": ENV_EXAMPLE,
    "server/Dockerfile": DOCKERFILE,
    "server/src/index.ts": INDEX_TS,
    "server/src/app.ts": sub(APP_TS),
    "server/src/config/env.ts": ENV_TS,
    "server/src/core/errors.ts": ERRORS_TS,
    "server/src/core/security.ts": SECURITY_TS,
    "server/src/core/rateLimit.ts": RATE_LIMIT_TS,
    "server/src/db/schema.ts": SCHEMA_TS,
    "server/src/db/index.ts": DB_INDEX_TS,
    "server/src/db/repository.ts": REPOSITORY_TS,
    "server/src/db/seed.ts": SEED_TS,
    "server/src/db/migrations/0000_initial.sql": MIGRATION_SQL,
    "server/src/services/auth.ts": AUTH_SERVICE_TS,
    "server/src/routes/health.ts": HEALTH_ROUTE_TS,
    "server/src/routes/auth.ts": AUTH_ROUTE_TS,
    "server/src/routes/users.ts": USERS_ROUTE_TS,
    "server/tests/app.test.ts": TEST_TS,
    "docker-compose.yml": COMPOSE,
  };
}

export function elysiaReadme(o: ProjectOptions): string {
  const pm = o.packageManager;
  return `# ${o.projectName}

Scaffolded with **stackit** — \`elysia-drizzle\` (Bun + Elysia + Drizzle + Next.js App Router).

Ships real auth (Argon2id via \`Bun.password\`, JWT access/refresh with atomic rotation),
Swagger UI at \`/swagger\`, rate limiting, security headers, Drizzle migrations + seed script,
in-memory \`bun:sqlite\` e2e tests, and a multi-stage \`Dockerfile\`.

## Quickstart

\`\`\`bash
cd ${o.projectName}
cp .env.example server/.env
docker compose up -d          # Postgres on 127.0.0.1:5432
${runScript(pm, "dev")}       # API :5000 + Next.js :3000
\`\`\`

- Client: http://localhost:3000
- API: http://localhost:5000/api/health
- Readiness: http://localhost:5000/api/health/ready
- Swagger UI: http://localhost:5000/swagger

> Dev mode creates tables on boot (\`AUTO_CREATE_TABLES=true\`). In production set
> \`NODE_ENV=production\`, \`AUTO_CREATE_TABLES=false\`, a strong \`JWT_SECRET\`, and run
> \`${runScript(pm, "db:migrate")}\`.

## Scripts

| Command | What it does |
| ------- | ------------ |
| \`${runScript(pm, "dev")}\` | Elysia (hot reload) + Next.js |
| \`${runScript(pm, "test")}\` | \`bun test\` e2e suite (in-memory SQLite) |
| \`${runScript(pm, "typecheck")}\` | strict \`tsc --noEmit\` |
| \`${runScript(pm, "db:generate")}\` | generate Drizzle migration |
| \`${runScript(pm, "db:migrate")}\` | apply Drizzle migrations |
| \`${runScript(pm, "db:seed")}\` | seed \`demo@example.com\` |
| \`${runScript(pm, "build")}\` | build server + Next.js client |
`;
}
