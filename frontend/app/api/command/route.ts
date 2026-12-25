import { NextRequest, NextResponse } from "next/server";
import { validateAndBuildCommand } from "../../../lib/cli-catalog";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Cache-Control": "no-store",
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

function parseBool(value: string | null, defaultValue: boolean): boolean {
  if (value === null) return defaultValue;
  const v = value.trim().toLowerCase();
  if (v === "false" || v === "0" || v === "no") return false;
  if (v === "true" || v === "1" || v === "yes") return true;
  return defaultValue;
}

export function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const result = validateAndBuildCommand({
    stack: sp.get("stack"),
    name: sp.get("name"),
    language: sp.get("language"),
    runtime: sp.get("runtime"),
    pm: sp.get("pm"),
    runner: sp.get("runner"),
    install: parseBool(sp.get("install"), true),
    git: parseBool(sp.get("git"), true),
    explicitFlags: parseBool(sp.get("explicit"), false),
  });

  if (!result.ok) {
    return NextResponse.json(result, { status: 400, headers: CORS_HEADERS });
  }

  return NextResponse.json(
    {
      ok: true,
      command: result.command,
      shareUrl: result.shareUrl,
      options: result.options,
      fullAuth: result.stack.fullAuth,
      fileCount: result.stack.fileCount,
      ports: result.stack.ports,
      docsPath: result.stack.docsPath ?? null,
      prerequisites: result.stack.requirements,
      warnings: result.stack.optionalWarnings ?? [],
    },
    { headers: CORS_HEADERS },
  );
}
