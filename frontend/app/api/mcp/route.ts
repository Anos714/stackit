import { NextRequest, NextResponse } from "next/server";
import {
  CLI_STACKS,
  CLI_STACK_MAP,
  CLI_VERSION,
  SITE_URL,
  validateAndBuildCommand,
} from "../../../lib/cli-catalog";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version",
  "Cache-Control": "no-store",
};

const SUPPORTED_PROTOCOL = "2025-03-26";

const TOOLS = [
  {
    name: "list_stacks",
    description:
      "List all 14 validated stackit full-stack presets, optionally filtered by ecosystem category or full-auth support.",
    inputSchema: {
      type: "object",
      properties: {
        category: {
          type: "string",
          enum: ["js-ts", "systems", "python", "enterprise", "mobile"],
          description: "Optional ecosystem filter.",
        },
        fullAuthOnly: {
          type: "boolean",
          description: "If true, return only the 10 full-auth stacks.",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_stack_details",
    description:
      "Get full architecture details, ports, prerequisites, warnings, and auth highlights for a specific stackit stack ID.",
    inputSchema: {
      type: "object",
      properties: {
        stack: {
          type: "string",
          enum: CLI_STACKS.map((s) => s.id),
          description: "Stack preset ID.",
        },
      },
      required: ["stack"],
      additionalProperties: false,
    },
  },
  {
    name: "recommend_stack",
    description:
      "Recommend the best matching stackit preset(s) based on target language/ecosystem, mobile requirement, or authentication needs.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Free-text requirement, e.g. 'rust postgres auth' or 'mobile expo api' or 'minimal mern'.",
        },
        needsAuth: {
          type: "boolean",
          description: "Whether the project requires built-in JWT auth & refresh rotation.",
        },
        mobile: {
          type: "boolean",
          description: "Whether the client should be React Native (Expo).",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "build_scaffold_command",
    description:
      "Validate flags and return the exact non-interactive one-line create-stackit-app CLI command plus shareable builder URL, prerequisites, and ports.",
    inputSchema: {
      type: "object",
      properties: {
        stack: {
          type: "string",
          enum: CLI_STACKS.map((s) => s.id),
        },
        name: {
          type: "string",
          description: "Project directory name (lowercase letters, digits, hyphens, underscores).",
        },
        language: {
          type: "string",
          enum: ["typescript", "javascript", "go", "python", "rust", "java", "php", "csharp", "ruby"],
        },
        runtime: {
          type: "string",
          enum: ["bun", "node", "go", "python", "rust", "java", "php", "dotnet", "ruby"],
        },
        pm: {
          type: "string",
          enum: ["bun", "npm", "pnpm", "yarn"],
        },
        runner: {
          type: "string",
          enum: ["bunx", "npx"],
          default: "bunx",
        },
        install: {
          type: "boolean",
          default: true,
        },
        git: {
          type: "boolean",
          default: true,
        },
        explicitFlags: {
          type: "boolean",
          default: false,
        },
      },
      required: ["stack"],
      additionalProperties: false,
    },
  },
];

const RESOURCES = [
  {
    uri: "stackit://catalog",
    name: "stackit Stack Catalog",
    description: "JSON catalog of all 14 validated production stacks, supported flags, and prerequisites.",
    mimeType: "application/json",
  },
  {
    uri: "stackit://llms.txt",
    name: "stackit llms.txt",
    description: "Concise plain-text usage guide for AI coding agents.",
    mimeType: "text/plain",
  },
];

const PROMPTS = [
  {
    name: "scaffold_app",
    description: "Help pick the best stackit preset and produce a validated one-line scaffold command.",
    arguments: [
      { name: "requirements", description: "What you want to build (language, auth, mobile, etc.)", required: true },
      { name: "projectName", description: "Target directory name", required: false },
    ],
  },
];

function jsonRpcOk(id: unknown, result: unknown) {
  return NextResponse.json({ jsonrpc: "2.0", id, result }, { headers: CORS_HEADERS });
}

function jsonRpcErr(id: unknown, code: number, message: string, data?: unknown) {
  return NextResponse.json(
    { jsonrpc: "2.0", id: id ?? null, error: { code, message, ...(data ? { data } : {}) } },
    { status: code === -32700 ? 400 : 200, headers: CORS_HEADERS },
  );
}

function textResult(payload: unknown, isError = false) {
  return {
    content: [
      {
        type: "text",
        text: typeof payload === "string" ? payload : JSON.stringify(payload, null, 2),
      },
    ],
    ...(isError ? { isError: true } : {}),
  };
}

function handleToolCall(name: string, args: Record<string, unknown>) {
  switch (name) {
    case "list_stacks": {
      const cat = typeof args.category === "string" ? args.category : null;
      const authOnly = args.fullAuthOnly === true;
      const list = CLI_STACKS.filter(
        (s) => (!cat || s.category === cat) && (!authOnly || s.fullAuth),
      );
      return textResult({
        count: list.length,
        version: CLI_VERSION,
        stacks: list.map((s) => ({
          id: s.id,
          label: s.label,
          category: s.category,
          frontend: s.frontend,
          backend: s.backend,
          database: s.database,
          fullAuth: s.fullAuth,
          languages: s.languages,
          runtimes: s.runtimes,
          packageManagers: s.packageManagers,
          fileCount: s.fileCount,
        })),
      });
    }

    case "get_stack_details": {
      const id = typeof args.stack === "string" ? args.stack.trim().toLowerCase() : "";
      const spec = CLI_STACK_MAP[id];
      if (!spec) {
        return textResult(
          { error: `Unknown stack "${id}".`, validStacks: CLI_STACKS.map((s) => s.id) },
          true,
        );
      }
      return textResult({
        ...spec,
        builderUrl: `${SITE_URL}/builder?stack=${spec.id}`,
        defaultCommand: `bunx create-stackit-app@latest create ${spec.defaultFolder} --stack ${spec.id} -y`,
      });
    }

    case "recommend_stack": {
      const q = typeof args.query === "string" ? args.query.toLowerCase() : "";
      const needsAuth = typeof args.needsAuth === "boolean" ? args.needsAuth : undefined;
      const mobile = typeof args.mobile === "boolean" ? args.mobile : undefined;

      const scored = CLI_STACKS.filter((s) => {
        if (needsAuth === true && !s.fullAuth) return false;
        if (mobile === true && s.frontend !== "expo") return false;
        if (mobile === false && s.frontend === "expo") return false;
        return true;
      }).map((s) => {
        const hay = `${s.id} ${s.label} ${s.description} ${s.category} ${s.frontend} ${s.backend} ${s.database} ${s.languages.join(" ")} ${s.highlights.join(" ")}`.toLowerCase();
        let score = 0;
        for (const tok of q.split(/[^a-z0-9.+#]+/).filter(Boolean)) {
          if (hay.includes(tok)) score += 3;
        }
        if (s.fullAuth) score += 0.5;
        return { stack: s, score };
      });

      scored.sort((a, b) => b.score - a.score);
      const top = scored.slice(0, 3).map(({ stack, score }) => ({
        id: stack.id,
        label: stack.label,
        score,
        fullAuth: stack.fullAuth,
        description: stack.description,
        command: `bunx create-stackit-app@latest create ${stack.defaultFolder} --stack ${stack.id} -y`,
        builderUrl: `${SITE_URL}/builder?stack=${stack.id}`,
      }));

      return textResult({ matches: top });
    }

    case "build_scaffold_command": {
      const result = validateAndBuildCommand({
        stack: typeof args.stack === "string" ? args.stack : undefined,
        name: typeof args.name === "string" ? args.name : undefined,
        language: typeof args.language === "string" ? args.language : undefined,
        runtime: typeof args.runtime === "string" ? args.runtime : undefined,
        pm: typeof args.pm === "string" ? args.pm : undefined,
        runner: typeof args.runner === "string" ? args.runner : undefined,
        install: typeof args.install === "boolean" ? args.install : true,
        git: typeof args.git === "boolean" ? args.git : true,
        explicitFlags: typeof args.explicitFlags === "boolean" ? args.explicitFlags : false,
      });

      if (!result.ok) return textResult(result, true);
      return textResult({
        command: result.command,
        shareUrl: result.shareUrl,
        options: result.options,
        fullAuth: result.stack.fullAuth,
        fileCount: result.stack.fileCount,
        ports: result.stack.ports,
        docsPath: result.stack.docsPath ?? null,
        prerequisites: result.stack.requirements,
        warnings: result.stack.optionalWarnings ?? [],
      });
    }

    default:
      return textResult({ error: `Unknown tool "${name}".` }, true);
  }
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/** Discovery metadata when opened directly in a browser or HTTP GET probe. */
export function GET() {
  return NextResponse.json(
    {
      name: "stackit-mcp",
      version: CLI_VERSION,
      protocolVersion: SUPPORTED_PROTOCOL,
      transport: "streamable-http",
      endpoint: `${SITE_URL}/api/mcp`,
      tools: TOOLS.map((t) => ({ name: t.name, description: t.description })),
      resources: RESOURCES.map((r) => ({ uri: r.uri, name: r.name })),
      prompts: PROMPTS.map((p) => ({ name: p.name, description: p.description })),
      docs: `${SITE_URL}/docs#agents`,
    },
    { headers: CORS_HEADERS },
  );
}

/** Streamable HTTP MCP JSON-RPC 2.0 endpoint. */
export async function POST(request: NextRequest) {
  let body: { jsonrpc?: string; id?: unknown; method?: string; params?: Record<string, unknown> };
  try {
    body = await request.json();
  } catch {
    return jsonRpcErr(null, -32700, "Invalid JSON payload");
  }

  const { id, method, params = {} } = body;
  if (!method || typeof method !== "string") {
    return jsonRpcErr(id, -32600, "Invalid Request: missing method");
  }

  // Notifications have no id and return 202 with empty body per Streamable HTTP spec.
  if (method.startsWith("notifications/")) {
    return new NextResponse(null, { status: 202, headers: CORS_HEADERS });
  }

  switch (method) {
    case "initialize": {
      const requested = typeof params.protocolVersion === "string" ? params.protocolVersion : SUPPORTED_PROTOCOL;
      return jsonRpcOk(id, {
        protocolVersion: requested === "2024-11-05" ? requested : SUPPORTED_PROTOCOL,
        capabilities: {
          tools: { listChanged: false },
          resources: { listChanged: false },
          prompts: { listChanged: false },
        },
        serverInfo: {
          name: "stackit-mcp",
          version: CLI_VERSION,
        },
        instructions:
          "Use list_stacks or recommend_stack to pick a validated stackit preset, then call build_scaffold_command to get the exact non-interactive CLI command to run.",
      });
    }

    case "ping":
      return jsonRpcOk(id, {});

    case "tools/list":
      return jsonRpcOk(id, { tools: TOOLS });

    case "tools/call": {
      const toolName = typeof params.name === "string" ? params.name : "";
      const toolArgs =
        params.arguments && typeof params.arguments === "object"
          ? (params.arguments as Record<string, unknown>)
          : {};
      return jsonRpcOk(id, handleToolCall(toolName, toolArgs));
    }

    case "resources/list":
      return jsonRpcOk(id, { resources: RESOURCES });

    case "resources/read": {
      const uri = typeof params.uri === "string" ? params.uri : "";
      if (uri === "stackit://catalog") {
        return jsonRpcOk(id, {
          contents: [
            {
              uri,
              mimeType: "application/json",
              text: JSON.stringify({ version: CLI_VERSION, stacks: CLI_STACKS }, null, 2),
            },
          ],
        });
      }
      if (uri === "stackit://llms.txt") {
        const text = CLI_STACKS.map(
          (s) => `- ${s.id}: ${s.description} (${s.fullAuth ? "full-auth" : "starter"})`,
        ).join("\n");
        return jsonRpcOk(id, {
          contents: [
            {
              uri,
              mimeType: "text/plain",
              text: `# stackit v${CLI_VERSION}\n\n${text}\n\nBuilder: ${SITE_URL}/builder`,
            },
          ],
        });
      }
      return jsonRpcErr(id, -32002, `Resource not found: ${uri}`);
    }

    case "prompts/list":
      return jsonRpcOk(id, { prompts: PROMPTS });

    case "prompts/get": {
      const promptName = typeof params.name === "string" ? params.name : "";
      if (promptName !== "scaffold_app") {
        return jsonRpcErr(id, -32602, `Unknown prompt: ${promptName}`);
      }
      const pArgs = (params.arguments ?? {}) as Record<string, unknown>;
      const reqs = typeof pArgs.requirements === "string" ? pArgs.requirements : "full-stack app";
      const proj = typeof pArgs.projectName === "string" ? pArgs.projectName : "my-app";
      return jsonRpcOk(id, {
        description: "Pick a validated stackit preset and generate the scaffold command.",
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: `Call recommend_stack for "${reqs}", pick the best preset, then call build_scaffold_command with name="${proj}" and return the exact one-line command plus prerequisites.`,
            },
          },
        ],
      });
    }

    default:
      return jsonRpcErr(id, -32601, `Method not found: ${method}`);
  }
}
