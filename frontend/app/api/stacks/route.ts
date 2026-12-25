import { NextResponse } from "next/server";
import { CLI_STACKS, CLI_VERSION, SITE_URL } from "../../../lib/cli-catalog";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Cache-Control": "public, max-age=3600, s-maxage=3600",
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export function GET() {
  return NextResponse.json(
    {
      name: "create-stackit-app",
      version: CLI_VERSION,
      description:
        "Opinionated full-stack project scaffolder — 14 validated production stacks across 9 ecosystems.",
      cliRequirements: {
        bun: ">=1.2.0 (via bunx)",
        node: ">=22.12.0 (via npx or global install)",
      },
      endpoints: {
        stacks: `${SITE_URL}/api/stacks`,
        command: `${SITE_URL}/api/command?stack=axum-sqlx&name=my-api&pm=npm`,
        builder: `${SITE_URL}/builder`,
        llms: `${SITE_URL}/llms.txt`,
      },
      flags: {
        projectName: "lowercase letters, numbers, hyphens, underscores (1-64 chars)",
        stack: CLI_STACKS.map((s) => s.id),
        language: "auto-set for single-language stacks; typescript | javascript for mern/pern/hono-pg",
        runtime: "auto-set for single-runtime stacks; bun | node for mern/pern/hono-pg",
        pm: "npm | pnpm | yarn | bun (bun-only for elysia-drizzle/expo-api; omitted for go-fiber)",
        yes: "-y (skip interactive prompts)",
        noInstall: "--no-install (skip dependency installation)",
        noGit: "--no-git (skip git init)",
      },
      stacks: CLI_STACKS,
    },
    { headers: CORS_HEADERS },
  );
}
