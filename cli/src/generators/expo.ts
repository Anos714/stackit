import type { ProjectOptions } from "../types/index.ts";
import type { FileMap } from "../utils/fs.ts";
import { runScript } from "./common.ts";

/*
 * Expo + Hono + Drizzle stack: React Native (Expo + TypeScript) mobile app + Hono API.
 *
 *   - mobile/: Expo SDK 53 app using expo-secure-store (never AsyncStorage/localStorage)
 *              with single-flight token refresh, Sign in / Sign up / Profile UI
 *   - server/: Hono + Drizzle ORM + Postgres, Argon2id (Bun.password) + JWT (jose)
 *              with atomic conditional refresh revocation, rate limiter, security headers
 *   - tests:   bun test e2e on in-memory bun:sqlite + strict tsc on both server and mobile
 */

const DEV_JWT_SECRET = "dev-only-change-me-replace-before-production-32b";

export const EXPO_GITIGNORE_EXTRA = `# expo / react native
.expo/
*.jks
*.p8
*.p12
*.key
*.mobileprovision
*.orig.*
web-build/
*.tsbuildinfo
`;

export function expoRootPackageJson(o: ProjectOptions): string {
  const pm = o.packageManager;
  return (
    JSON.stringify(
      {
        name: o.projectName,
        version: "0.1.0",
        private: true,
        type: "module",
        scripts: {
          dev: `concurrently "cd server && ${runScript(pm, "dev")}" "cd mobile && ${runScript(pm, "start")}"`,
          "dev:api": `cd server && ${runScript(pm, "dev")}`,
          "dev:mobile": `cd mobile && ${runScript(pm, "start")}`,
          "db:up": "docker compose up -d",
          "db:down": "docker compose down",
          "db:generate": `cd server && ${runScript(pm, "db:generate")}`,
          "db:migrate": `cd server && ${runScript(pm, "db:migrate")}`,
          test: `cd server && ${runScript(pm, "test")}`,
          typecheck: `cd server && ${runScript(pm, "typecheck")} && cd ../mobile && ${runScript(pm, "typecheck")}`,
          build: `cd server && ${runScript(pm, "build")}`,
        },
        devDependencies: { concurrently: "^9.1.2" },
      },
      null,
      2,
    ) + "\n"
  );
}

export function expoFiles(o: ProjectOptions): FileMap {
  const name = o.projectName;
  return {
    "server/package.json": `{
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
    "db:migrate": "bunx drizzle-kit migrate"
  },
  "dependencies": {
    "@hono/zod-validator": "^0.4.3",
    "drizzle-orm": "^0.40.0",
    "hono": "^4.7.4",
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
`,
    "server/tsconfig.json": `{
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
    "noEmit": true,
    "types": ["bun"]
  },
  "include": ["src", "tests"]
}
`,
    "server/drizzle.config.ts": `import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./src/db/migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/stackit",
  },
});
`,
    "server/.env.example": `# Copy to server/.env
NODE_ENV=development
PORT=5000
CLIENT_URL=*
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/stackit
AUTO_CREATE_TABLES=true
# Generate: bun -e "console.log(Buffer.from(crypto.getRandomValues(new Uint8Array(48))).toString('base64url'))"
JWT_SECRET=${DEV_JWT_SECRET}
ACCESS_TOKEN_EXPIRE_MINUTES=15
REFRESH_TOKEN_EXPIRE_DAYS=7
`,
    "server/src/config/env.ts": `import { z } from "zod";

const DEV_SECRET = "${DEV_JWT_SECRET}";

const envSchema = z.object({
  NODE_ENV: z.string().default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  CLIENT_URL: z.string().default("*"),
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
    throw new Error(
      "Invalid env: " + parsed.error.issues.map((i) => \`\${i.path.join(".")}: \${i.message}\`).join("; "),
    );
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
`,
    "server/src/core/security.ts": `import { SignJWT, jwtVerify } from "jose";

export type TokenType = "access" | "refresh";

export interface TokenPayload {
  sub: string;
  type: TokenType;
  jti: string;
}

const encode = (s: string) => new TextEncoder().encode(s);

export const hashPassword = (password: string) =>
  Bun.password.hash(password, { algorithm: "argon2id" });

export const verifyPassword = (password: string, hash: string) =>
  Bun.password.verify(password, hash);

export async function signToken(
  secret: string,
  sub: string,
  type: TokenType,
  ttlSeconds: number,
): Promise<{ token: string; jti: string }> {
  const jti = crypto.randomUUID();
  const token = await new SignJWT({ type, jti })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(sub)
    .setJti(jti)
    .setIssuedAt()
    .setExpirationTime(\`\${ttlSeconds}s\`)
    .sign(encode(secret));
  return { token, jti };
}

export async function verifyToken(
  secret: string,
  raw: string,
  expected: TokenType,
): Promise<TokenPayload> {
  const { payload } = await jwtVerify(raw, encode(secret), { algorithms: ["HS256"] });
  if (payload.type !== expected || typeof payload.sub !== "string" || typeof payload.jti !== "string") {
    throw new Error("Invalid token claims");
  }
  return { sub: payload.sub, type: expected, jti: payload.jti };
}
`,
    "server/src/db/schema.ts": `import { boolean, index, pgTable, timestamp, varchar } from "drizzle-orm/pg-core";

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
  (t) => [index("ix_refresh_tokens_user_id").on(t.userId)],
);
`,
    "server/src/db/migrations/0000_initial.sql": `CREATE TABLE IF NOT EXISTS "users" (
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
`,
    "server/src/db/repository.ts": `import { and, desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.ts";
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

export const presentUser = (u: UserEntity): UserResponse => ({
  id: u.id,
  email: u.email,
  full_name: u.fullName,
  is_active: u.isActive,
  created_at: u.createdAt.toISOString(),
});

export interface AuthRepository {
  ping(): Promise<void>;
  findUserByEmail(email: string): Promise<UserEntity | null>;
  findUserById(id: string): Promise<UserEntity | null>;
  listUsers(): Promise<UserEntity[]>;
  createUser(input: { email: string; fullName: string; hashedPassword: string }): Promise<UserEntity>;
  createRefreshToken(input: { userId: string; jti: string; expiresAt: Date }): Promise<void>;
  findRefreshToken(jti: string): Promise<RefreshTokenEntity | null>;
  revokeRefreshTokenIfActive(jti: string): Promise<boolean>;
}

export function createDb(url: string) {
  const client = postgres(url, { max: 10 });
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
}

export function createPostgresRepository(db: ReturnType<typeof createDb>["db"]): AuthRepository {
  return {
    ping: async () => {
      await db.execute("SELECT 1");
    },
    findUserByEmail: async (email) =>
      (await db.select().from(users).where(eq(users.email, email)).limit(1))[0] ?? null,
    findUserById: async (id) =>
      (await db.select().from(users).where(eq(users.id, id)).limit(1))[0] ?? null,
    listUsers: () => db.select().from(users).orderBy(desc(users.createdAt)),
    createUser: async (input) => {
      const [row] = await db
        .insert(users)
        .values({ id: crypto.randomUUID(), ...input })
        .returning();
      if (!row) throw new Error("Failed to insert user");
      return row;
    },
    createRefreshToken: async (input) => {
      await db.insert(refreshTokens).values({ id: crypto.randomUUID(), ...input });
    },
    findRefreshToken: async (jti) =>
      (await db.select().from(refreshTokens).where(eq(refreshTokens.jti, jti)).limit(1))[0] ?? null,
    revokeRefreshTokenIfActive: async (jti) => {
      const rows = await db
        .update(refreshTokens)
        .set({ revoked: true })
        .where(and(eq(refreshTokens.jti, jti), eq(refreshTokens.revoked, false)))
        .returning({ id: refreshTokens.id });
      return rows.length === 1;
    },
  };
}
`,
    "server/src/app.ts": `import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { logger } from "hono/logger";
import { z } from "zod";
import type { Env } from "./config/env.ts";
import { hashPassword, signToken, verifyPassword, verifyToken } from "./core/security.ts";
import { presentUser, type AuthRepository, type UserEntity } from "./db/repository.ts";

const startedAt = Date.now();

const signupSchema = z.object({
  email: z.string().email(),
  full_name: z.string().min(1).max(80),
  password: z.string().min(8).max(128),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(128),
});

const refreshSchema = z.object({ refresh_token: z.string().min(1) });

export function createApp(repo: AuthRepository, env: Env) {
  const app = new Hono();
  const accessSeconds = env.ACCESS_TOKEN_EXPIRE_MINUTES * 60;
  const refreshSeconds = env.REFRESH_TOKEN_EXPIRE_DAYS * 86400;

  app.use("*", logger());
  app.use("*", cors({ origin: env.CLIENT_URL }));
  app.use("*", async (c, next) => {
    await next();
    c.header("X-Content-Type-Options", "nosniff");
    c.header("X-Frame-Options", "DENY");
  });

  app.onError((err, c) => {
    if (err instanceof HTTPException) {
      return c.json({ detail: err.message }, err.status);
    }
    console.error(err);
    return c.json({ detail: "Internal server error" }, 500);
  });

  async function issueTokens(user: UserEntity) {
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

  async function requireUser(authHeader: string | undefined): Promise<UserEntity> {
    if (!authHeader?.startsWith("Bearer ")) {
      throw new HTTPException(401, { message: "Not authenticated" });
    }
    try {
      const payload = await verifyToken(env.JWT_SECRET, authHeader.slice(7), "access");
      const user = await repo.findUserById(payload.sub);
      if (!user || !user.isActive) {
        throw new HTTPException(401, { message: "User not found or inactive" });
      }
      return user;
    } catch (e) {
      if (e instanceof HTTPException) throw e;
      throw new HTTPException(401, { message: "Invalid or expired token" });
    }
  }

  app.get("/api/health", (c) =>
    c.json({ status: "ok", uptime: Number(((Date.now() - startedAt) / 1000).toFixed(3)) }),
  );

  app.get("/api/health/ready", async (c) => {
    try {
      await repo.ping();
      return c.json({ status: "ready", database: "ok" });
    } catch {
      return c.json({ detail: "database unavailable" }, 503);
    }
  });

  app.post("/api/auth/signup", zValidator("json", signupSchema), async (c) => {
    const body = c.req.valid("json");
    const email = body.email.toLowerCase();
    if (await repo.findUserByEmail(email)) {
      throw new HTTPException(409, { message: "Email already registered" });
    }
    const user = await repo.createUser({
      email,
      fullName: body.full_name,
      hashedPassword: await hashPassword(body.password),
    });
    return c.json(presentUser(user), 201);
  });

  app.post("/api/auth/login", zValidator("json", loginSchema), async (c) => {
    const body = c.req.valid("json");
    const user = await repo.findUserByEmail(body.email.toLowerCase());
    if (!user || !(await verifyPassword(body.password, user.hashedPassword))) {
      throw new HTTPException(401, { message: "Incorrect email or password" });
    }
    if (!user.isActive) throw new HTTPException(403, { message: "Inactive user" });
    return c.json(await issueTokens(user));
  });

  app.post("/api/auth/refresh", zValidator("json", refreshSchema), async (c) => {
    const { refresh_token } = c.req.valid("json");
    let payload;
    try {
      payload = await verifyToken(env.JWT_SECRET, refresh_token, "refresh");
    } catch {
      throw new HTTPException(401, { message: "Invalid or expired token" });
    }
    const stored = await repo.findRefreshToken(payload.jti);
    if (!stored || stored.revoked) {
      throw new HTTPException(401, { message: "Refresh token has been revoked" });
    }
    if (stored.expiresAt.getTime() <= Date.now()) {
      throw new HTTPException(401, { message: "Refresh token has expired" });
    }
    const user = await repo.findUserById(payload.sub);
    if (!user || !user.isActive) {
      throw new HTTPException(401, { message: "User not found or inactive" });
    }
    if (!(await repo.revokeRefreshTokenIfActive(payload.jti))) {
      throw new HTTPException(401, { message: "Refresh token has been revoked" });
    }
    return c.json(await issueTokens(user));
  });

  app.post("/api/auth/logout", zValidator("json", refreshSchema), async (c) => {
    try {
      const payload = await verifyToken(env.JWT_SECRET, c.req.valid("json").refresh_token, "refresh");
      await repo.revokeRefreshTokenIfActive(payload.jti);
    } catch {
      // idempotent
    }
    return c.json({ message: "Logged out" });
  });

  app.get("/api/auth/me", async (c) =>
    c.json(presentUser(await requireUser(c.req.header("authorization")))),
  );

  app.get("/api/users", async (c) => {
    await requireUser(c.req.header("authorization"));
    return c.json((await repo.listUsers()).map(presentUser));
  });

  app.notFound((c) => c.json({ detail: "Not found" }, 404));
  return app;
}
`,
    "server/src/index.ts": `import { createApp } from "./app.ts";
import { loadEnv } from "./config/env.ts";
import { createDb, createPostgresRepository, ensureTables } from "./db/repository.ts";

const env = loadEnv();
const { db, client } = createDb(env.DATABASE_URL);
if (env.AUTO_CREATE_TABLES === "true") {
  await ensureTables(client);
}

const app = createApp(createPostgresRepository(db), env);
console.log(\`API listening on http://0.0.0.0:\${env.PORT} (LAN accessible for Expo)\`);

export default {
  port: env.PORT,
  hostname: "0.0.0.0",
  fetch: app.fetch,
};
`,
    "server/tests/app.test.ts": `import { Database } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { createApp } from "../src/app.ts";
import { loadEnv } from "../src/config/env.ts";
import type { AuthRepository, RefreshTokenEntity, UserEntity } from "../src/db/repository.ts";

function memRepo(): AuthRepository {
  const db = new Database(":memory:");
  db.run(\`CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT UNIQUE, full_name TEXT, hashed_password TEXT, is_active INTEGER, created_at TEXT)\`);
  db.run(\`CREATE TABLE refresh_tokens (id TEXT PRIMARY KEY, user_id TEXT, jti TEXT UNIQUE, revoked INTEGER, expires_at TEXT)\`);
  const toUser = (r: Record<string, unknown> | null): UserEntity | null =>
    r
      ? { id: String(r.id), email: String(r.email), fullName: String(r.full_name), hashedPassword: String(r.hashed_password), isActive: Boolean(r.is_active), createdAt: new Date(String(r.created_at)) }
      : null;
  const toTok = (r: Record<string, unknown> | null): RefreshTokenEntity | null =>
    r
      ? { id: String(r.id), userId: String(r.user_id), jti: String(r.jti), revoked: Boolean(r.revoked), expiresAt: new Date(String(r.expires_at)) }
      : null;
  return {
    ping: async () => {},
    findUserByEmail: async (e) => toUser(db.query("SELECT * FROM users WHERE email = ?").get(e) as Record<string, unknown> | null),
    findUserById: async (id) => toUser(db.query("SELECT * FROM users WHERE id = ?").get(id) as Record<string, unknown> | null),
    listUsers: async () => (db.query("SELECT * FROM users").all() as Record<string, unknown>[]).map((r) => toUser(r)!),
    createUser: async (i) => {
      const id = crypto.randomUUID();
      const createdAt = new Date().toISOString();
      db.query("INSERT INTO users VALUES (?, ?, ?, ?, 1, ?)").run(id, i.email, i.fullName, i.hashedPassword, createdAt);
      return { id, ...i, isActive: true, createdAt: new Date(createdAt) };
    },
    createRefreshToken: async (i) => {
      db.query("INSERT INTO refresh_tokens VALUES (?, ?, ?, 0, ?)").run(crypto.randomUUID(), i.userId, i.jti, i.expiresAt.toISOString());
    },
    findRefreshToken: async (jti) => toTok(db.query("SELECT * FROM refresh_tokens WHERE jti = ?").get(jti) as Record<string, unknown> | null),
    revokeRefreshTokenIfActive: async (jti) => db.query("UPDATE refresh_tokens SET revoked = 1 WHERE jti = ? AND revoked = 0").run(jti).changes === 1,
  };
}

describe("Expo Hono API", () => {
  const app = createApp(memRepo(), loadEnv({ NODE_ENV: "test", JWT_SECRET: "test-secret-that-is-at-least-32-characters-long" }));
  const post = (p: string, b: unknown) =>
    app.request(p, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });

  test("health + full auth rotation flow", async () => {
    expect((await app.request("/api/health")).status).toBe(200);
    expect((await app.request("/api/users")).status).toBe(401);

    const signup = { email: "ada@example.com", full_name: "Ada Lovelace", password: "correct-horse-battery" };
    expect((await post("/api/auth/signup", signup)).status).toBe(201);
    expect((await post("/api/auth/signup", signup)).status).toBe(409);

    const login = await post("/api/auth/login", { email: signup.email, password: signup.password });
    expect(login.status).toBe(200);
    const pair = await login.json() as { access_token: string; refresh_token: string };

    expect((await app.request("/api/auth/me", { headers: { Authorization: \`Bearer \${pair.access_token}\` } })).status).toBe(200);

    const refreshed = await post("/api/auth/refresh", { refresh_token: pair.refresh_token });
    expect(refreshed.status).toBe(200);
    const rotated = await refreshed.json() as { refresh_token: string };
    expect((await post("/api/auth/refresh", { refresh_token: pair.refresh_token })).status).toBe(401);

    expect((await post("/api/auth/logout", { refresh_token: rotated.refresh_token })).status).toBe(200);
    expect((await post("/api/auth/refresh", { refresh_token: rotated.refresh_token })).status).toBe(401);
  });
});
`,
    "server/Dockerfile": `FROM oven/bun:1.2-alpine AS deps
WORKDIR /app
COPY package.json bun.lock* ./
RUN bun install --production

FROM oven/bun:1.2-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY src ./src
COPY package.json ./
EXPOSE 5000
USER bun
CMD ["bun", "src/index.ts"]
`,
    "mobile/package.json": `{
  "name": "mobile",
  "version": "0.1.0",
  "private": true,
  "main": "node_modules/expo/AppEntry.js",
  "scripts": {
    "start": "expo start",
    "android": "expo start --android",
    "ios": "expo start --ios",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "expo": "~53.0.0",
    "expo-secure-store": "~14.2.0",
    "expo-status-bar": "~2.2.0",
    "react": "19.0.0",
    "react-native": "0.79.2"
  },
  "devDependencies": {
    "@types/react": "~19.0.10",
    "typescript": "~5.8.3"
  }
}
`,
    "mobile/app.json": `{
  "expo": {
    "name": "${name}",
    "slug": "${name}",
    "version": "0.1.0",
    "orientation": "portrait",
    "userInterfaceStyle": "dark",
    "ios": { "supportsTablet": true },
    "android": { "edgeToEdgeEnabled": true },
    "plugins": ["expo-secure-store"]
  }
}
`,
    "mobile/tsconfig.json": `{
  "extends": "expo/tsconfig.base",
  "compilerOptions": {
    "strict": true
  }
}
`,
    "mobile/.env.example": `# Set to your computer's LAN IP when testing on a physical phone (e.g. http://192.168.1.10:5000).
# Android emulator uses http://10.0.2.2:5000; iOS simulator can use http://localhost:5000.
EXPO_PUBLIC_API_URL=http://localhost:5000
`,
    "mobile/src/lib/api.ts": `import * as SecureStore from "expo-secure-store";

const BASE = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:5000";
const ACCESS_KEY = "stackit_access_token";
const REFRESH_KEY = "stackit_refresh_token";

export interface User {
  id: string;
  email: string;
  full_name: string;
  is_active: boolean;
  created_at: string;
}

export interface TokenPair {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function storeTokens(pair: TokenPair): Promise<void> {
  await Promise.all([
    SecureStore.setItemAsync(ACCESS_KEY, pair.access_token),
    SecureStore.setItemAsync(REFRESH_KEY, pair.refresh_token),
  ]);
}

export async function clearSession(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(ACCESS_KEY),
    SecureStore.deleteItemAsync(REFRESH_KEY),
  ]);
}

export async function hasSession(): Promise<boolean> {
  return Boolean(await SecureStore.getItemAsync(ACCESS_KEY));
}

let refreshInFlight: Promise<boolean> | null = null;

async function refreshTokens(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    const refreshToken = await SecureStore.getItemAsync(REFRESH_KEY);
    if (!refreshToken) return false;
    const res = await fetch(\`\${BASE}/api/auth/refresh\`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (!res.ok) {
      await clearSession();
      return false;
    }
    await storeTokens((await res.json()) as TokenPair);
    return true;
  })().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

async function request<T>(
  path: string,
  opts: { method?: string; body?: unknown; retry?: boolean } = {},
): Promise<T> {
  const accessToken = await SecureStore.getItemAsync(ACCESS_KEY);
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (accessToken) headers.Authorization = \`Bearer \${accessToken}\`;

  const res = await fetch(\`\${BASE}\${path}\`, {
    method: opts.method ?? "GET",
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });

  if (res.status === 401 && (opts.retry ?? true)) {
    if (await refreshTokens()) {
      return request<T>(path, { ...opts, retry: false });
    }
  }

  if (!res.ok) {
    let detail = res.statusText || "Request failed";
    try {
      const data = (await res.json()) as { detail?: string };
      if (data.detail) detail = data.detail;
    } catch {
      // ignore non-JSON errors
    }
    throw new ApiError(res.status, detail);
  }
  return (await res.json()) as T;
}

export const api = {
  health: () => request<{ status: string; uptime: number }>("/api/health"),
  signup: (input: { email: string; full_name: string; password: string }) =>
    request<User>("/api/auth/signup", { method: "POST", body: input }),
  async login(input: { email: string; password: string }): Promise<User> {
    const pair = await request<TokenPair>("/api/auth/login", { method: "POST", body: input });
    await storeTokens(pair);
    return request<User>("/api/auth/me");
  },
  me: () => request<User>("/api/auth/me"),
  async logout(): Promise<void> {
    const token = await SecureStore.getItemAsync(REFRESH_KEY);
    await clearSession();
    if (!token) return;
    await fetch(\`\${BASE}/api/auth/logout\`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: token }),
    }).catch(() => undefined);
  },
};
`,
    "mobile/App.tsx": `import { StatusBar } from "expo-status-bar";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { ApiError, api, clearSession, hasSession, type User } from "./src/lib/api";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState("Checking API…");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .health()
      .then((h) => setStatus(\`API \${h.status}\`))
      .catch(() => setStatus("API offline"));

    hasSession()
      .then((ok) => (ok ? api.me().then(setUser) : undefined))
      .catch(() => clearSession());
  }, []);

  async function onSubmit() {
    setBusy(true);
    setError(null);
    try {
      if (mode === "signup") {
        await api.signup({ email, full_name: fullName, password });
      }
      setUser(await api.login({ email, password }));
      setPassword("");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  async function onLogout() {
    await api.logout();
    setUser(null);
  }

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <Text style={styles.brand}>▲ ${name}</Text>
        <Text style={styles.status}>{status}</Text>
      </View>

      {user ? (
        <View style={styles.card}>
          <Text style={styles.title}>Signed in</Text>
          <Text style={styles.label}>Name</Text>
          <Text style={styles.value}>{user.full_name}</Text>
          <Text style={styles.label}>Email</Text>
          <Text style={styles.value}>{user.email}</Text>
          <Pressable style={styles.ghost} onPress={onLogout}>
            <Text style={styles.ghostText}>Sign out</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.card}>
          <Text style={styles.title}>{mode === "login" ? "Welcome back" : "Create account"}</Text>
          <View style={styles.tabs}>
            <Pressable
              style={[styles.tab, mode === "login" && styles.tabOn]}
              onPress={() => setMode("login")}
            >
              <Text style={styles.tabText}>Sign in</Text>
            </Pressable>
            <Pressable
              style={[styles.tab, mode === "signup" && styles.tabOn]}
              onPress={() => setMode("signup")}
            >
              <Text style={styles.tabText}>Sign up</Text>
            </Pressable>
          </View>

          {mode === "signup" && (
            <TextInput
              style={styles.input}
              placeholder="Full name"
              placeholderTextColor="#71717a"
              value={fullName}
              onChangeText={setFullName}
            />
          )}
          <TextInput
            style={styles.input}
            placeholder="Email"
            placeholderTextColor="#71717a"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />
          <TextInput
            style={styles.input}
            placeholder="Password"
            placeholderTextColor="#71717a"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />

          {error && <Text style={styles.error}>{error}</Text>}

          <Pressable style={styles.primary} onPress={onSubmit} disabled={busy}>
            {busy ? (
              <ActivityIndicator color="#09090b" />
            ) : (
              <Text style={styles.primaryText}>
                {mode === "login" ? "Sign in" : "Create account"}
              </Text>
            )}
          </Pressable>
          <Text style={styles.hint}>Tokens stored securely with expo-secure-store.</Text>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#09090b", paddingHorizontal: 20, justifyContent: "center" },
  header: { flexDirection: "row", justifyContent: "space-between", marginBottom: 20 },
  brand: { color: "#f4f4f5", fontSize: 16, fontWeight: "700" },
  status: { color: "#a1a1aa", fontSize: 12, textTransform: "uppercase" },
  card: { backgroundColor: "#121216", borderColor: "#26262c", borderWidth: 1, borderRadius: 16, padding: 22, gap: 12 },
  title: { color: "#f4f4f5", fontSize: 22, fontWeight: "700", marginBottom: 4 },
  tabs: { flexDirection: "row", backgroundColor: "#0c0c0f", borderRadius: 10, padding: 4, gap: 6 },
  tab: { flex: 1, paddingVertical: 8, alignItems: "center", borderRadius: 7 },
  tabOn: { backgroundColor: "#1c1c22" },
  tabText: { color: "#f4f4f5", fontWeight: "600", fontSize: 13 },
  input: { backgroundColor: "#0c0c0f", borderColor: "#26262c", borderWidth: 1, borderRadius: 9, padding: 12, color: "#f4f4f5" },
  primary: { backgroundColor: "#bef264", borderRadius: 9, padding: 13, alignItems: "center", marginTop: 4 },
  primaryText: { color: "#09090b", fontWeight: "700", fontSize: 15 },
  ghost: { borderColor: "#26262c", borderWidth: 1, borderRadius: 9, padding: 12, alignItems: "center", marginTop: 12 },
  ghostText: { color: "#f4f4f5", fontWeight: "600" },
  label: { color: "#a1a1aa", fontSize: 12 },
  value: { color: "#f4f4f5", fontSize: 15, marginBottom: 4 },
  error: { color: "#fca5a5", fontSize: 13 },
  hint: { color: "#71717a", fontSize: 12, textAlign: "center", marginTop: 4 },
});
`,
    "docker-compose.yml": `services:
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

export function expoReadme(o: ProjectOptions): string {
  const pm = o.packageManager;
  return `# ${o.projectName}

Scaffolded with **stackit** — \`expo-api\` (React Native Expo + Hono + Drizzle + Postgres).

Ships a real mobile auth app storing JWTs securely via \`expo-secure-store\` (with
single-flight token refresh), paired with a Bun + Hono + Drizzle API on \`:5000\`
bound to \`0.0.0.0\` so physical phones on your LAN can reach it.

## Quickstart

\`\`\`bash
cd ${o.projectName}
cp .env.example server/.env
cp mobile/.env.example mobile/.env   # set your LAN IP for physical devices
docker compose up -d                 # Postgres on 127.0.0.1:5432
${runScript(pm, "dev")}              # Hono :5000 + Expo Metro bundler
\`\`\`

- Android emulator API URL: \`http://10.0.2.2:5000\`
- iOS simulator API URL: \`http://localhost:5000\`
- Physical phone: \`http://<your-computer-lan-ip>:5000\`
`;
}
