import { NextResponse } from "next/server";
import { CLI_STACKS, CLI_VERSION, SITE_URL } from "../../lib/cli-catalog";

export function GET() {
  const lines = [
    `# stackit (create-stackit-app v${CLI_VERSION})`,
    "",
    "> Opinionated full-stack project scaffolder CLI — 14 validated production stacks across 9 ecosystems.",
    "",
    "## Machine-Readable Endpoints",
    `- Remote MCP server (Streamable HTTP): ${SITE_URL}/api/mcp`,
    `- Stack catalog JSON: ${SITE_URL}/api/stacks`,
    `- Command generator JSON: ${SITE_URL}/api/command?stack=<id>&name=<project-name>&pm=<pm>&install=true&git=true`,
    `- Interactive Stack Builder: ${SITE_URL}/builder`,
    `- Docs: ${SITE_URL}/docs`,
    `- GitHub: https://github.com/Anos714/stackit`,
    `- npm: https://www.npmjs.com/package/create-stackit-app`,
    "",
    "## One-Command Usage",
    "Always pass `-y` for non-interactive execution. CLI requires Bun >= 1.2 (for `bunx`) or Node.js >= 22.12.0 (for `npx`).",
    "",
    "```bash",
    "bunx create-stackit-app@latest create <project-name> --stack <id> -y",
    "```",
    "",
    "## Supported Stacks (14)",
    ...CLI_STACKS.map((s) => {
      const auth = s.fullAuth ? "full-auth" : "minimal starter";
      const langs = s.languages.join("/");
      const rts = s.runtimes.join("/");
      const pms = s.packageManagers.length ? s.packageManagers.join("/") : "native (npm client)";
      return `- \`${s.id}\` (${s.label}) — ${s.description} | ${auth} | lang: ${langs} | runtime: ${rts} | pm: ${pms}`;
    }),
    "",
    "## Example Agent Query",
    `GET ${SITE_URL}/api/command?stack=axum-sqlx&name=acme-api&pm=npm`,
    "",
    "Returns JSON with `command`, `prerequisites`, `warnings`, `ports`, `docsPath`, and `shareUrl`. Invalid combinations return HTTP 400 with `validOptions`.",
    "",
  ];

  return new NextResponse(lines.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
