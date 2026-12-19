import { spawn } from "node:child_process";

export interface RunResult {
  code: number;
}

/** Run a command, streaming stdio to the terminal. Resolves with exit code. */
export function run(
  cmd: string,
  args: string[],
  cwd: string,
  extraEnv?: Record<string, string>,
): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd,
      stdio: "inherit",
      shell: process.platform === "win32",
      env: { ...process.env, ...extraEnv },
    });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code: code ?? 1 }));
  });
}

/**
 * True when `cmd` resolves on PATH. Used for optional tooling (uv) where a
 * missing binary is a normal fallback path rather than an error.
 */
export function canRun(cmd: string): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = spawn(process.platform === "win32" ? "where" : "which", [cmd], {
      stdio: "ignore",
      shell: process.platform === "win32",
    });
    probe.on("error", () => resolve(false));
    probe.on("close", (code) => resolve(code === 0));
  });
}

/**
 * Declarative tool names map to platform binaries: most Linux distros only ship
 * `python3` while Windows creates `python`.
 */
export function toolBinary(tool: string): string {
  if (tool === "python") return process.platform === "win32" ? "python" : "python3";
  if (tool === "rust") return "cargo";
  return tool;
}

export function installArgs(pm: string, allowScripts = false): string[] {
  switch (pm) {
    case "npm":
      return ["install", "--no-audit", "--no-fund"];
    case "yarn":
      return ["install"];
    case "pnpm":
      // pnpm v10+ blocks postinstall scripts by default (ERR_PNPM_IGNORED_BUILDS
      // for esbuild). Vite/Express/Hono work without them, whereas stacks with
      // native addons (e.g. NestJS's argon2 / better-sqlite3) must allow scripts.
      return allowScripts ? ["install"] : ["install", "--ignore-scripts"];
    case "bun":
      return ["install"];
    default:
      return ["install"];
  }
}
