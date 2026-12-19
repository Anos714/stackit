import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getStack } from "../config/stacks.ts";
import { toolBinary } from "../utils/exec.ts";
import type { ProjectOptions } from "../types/index.ts";

const execFileAsync = promisify(execFile);

interface Version {
  major: number;
  minor: number;
  patch: number;
}

function parseVersion(raw: string): Version {
  const m = raw.match(/(\d+)\.(\d+)\.(\d+)/);
  if (!m) throw new Error(`Unable to determine version from: "${raw}"`);
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]) };
}

/** Correct semver tuple comparison: a >= b ? */
function isAtLeast(installed: Version, required: Version): boolean {
  if (installed.major !== required.major) return installed.major > required.major;
  if (installed.minor !== required.minor) return installed.minor > required.minor;
  return installed.patch >= required.patch;
}

function fmt(v: Version): string {
  return `${v.major}.${v.minor}.${v.patch}`;
}

/**
 * The `python` runtime tool is spelled differently per platform: most Linux distros
 * only ship `python3`, while Windows installers create `python`. The mapping lives
 * in utils/exec so generators and validators agree on it.
 */
export { toolBinary } from "../utils/exec.ts";

async function commandExists(cmd: string): Promise<boolean> {
  try {
    await execFileAsync(process.platform === "win32" ? "where" : "which", [cmd]);
    return true;
  } catch {
    return false;
  }
}

async function rawVersion(cmd: string): Promise<string> {
  const args = cmd === "go" ? ["version"] : cmd === "java" ? ["-version"] : ["--version"];
  const { stdout, stderr } = await execFileAsync(cmd, args);
  return (stdout || stderr).trim();
}

async function requireTool(tool: string, min: string, hint: string): Promise<void> {
  const cmd = toolBinary(tool);
  if (!(await commandExists(cmd))) {
    throw new Error(`"${cmd}" is not installed. ${hint}`);
  }
  let installed: Version;
  try {
    installed = parseVersion(await rawVersion(cmd));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Could not determine "${cmd}" version (${msg}). ${hint}`);
  }
  const required = parseVersion(min);
  if (!isAtLeast(installed, required)) {
    throw new Error(`"${cmd}" ${fmt(installed)} is too old (need >= ${min}). ${hint}`);
  }
}

async function warnTool(tool: string, min: string): Promise<string | null> {
  const cmd = toolBinary(tool);
  if (!(await commandExists(cmd))) return `"${cmd}" not found — install it before running install/dev.`;
  try {
    const installed = parseVersion(await rawVersion(cmd));
    if (!isAtLeast(installed, parseVersion(min))) {
      return `"${cmd}" ${fmt(installed)} is older than recommended >= ${min}.`;
    }
  } catch {
    return `Could not determine "${cmd}" version.`;
  }
  return null;
}

/**
 * Validate the host environment for the chosen stack.
 * Throws on fatal problems (missing runtime), returns warnings otherwise.
 */
export async function validateEnvironment(options: ProjectOptions): Promise<string[]> {
  const warnings: string[] = [];
  const stack = getStack(options.stack);

  // 1. Runtime is fatal — scaffolding targets it directly.
  const runtimeTool = options.runtime; // "node" | "bun" | "go" | "python" | "rust"
  const req = stack.requirements.find((r) => r.tool === runtimeTool || r.tool === toolBinary(runtimeTool));
  await requireTool(runtimeTool, req?.minVersion ?? "0.0.0", req?.hint ?? "");

  // 2. Package manager — warning only (user can pass --no-install).
  if (options.install && stack.packageManagers.length > 0) {
    const pm = options.packageManager;
    if (pm !== runtimeTool) {
      const w = await warnTool(pm, "0.0.0");
      if (w) warnings.push(w);
    }
  }

  // 3. Go/Rust/FastAPI frontends still need node (and go-fiber installs client via npm).
  if (
    options.stack === "go-fiber" ||
    options.stack === "go-chi-sqlc" ||
    options.stack === "axum-sqlx" ||
    options.stack === "fastapi"
  ) {
    const w = await warnTool("node", "20.0.0");
    if (w) warnings.push(`Frontend needs Node LTS: ${w}`);
  }
  if (options.stack === "go-fiber" && options.install) {
    const w = await warnTool("npm", "0.0.0");
    if (w) warnings.push(`Frontend install needs npm: ${w}`);
  }
  if (options.stack === "spring-boot") {
    const w = await warnTool("mvn", "0.0.0");
    if (w) warnings.push(`Backend build/dev needs Maven: ${w}`);
  }
  if (options.stack === "laravel") {
    const w = await warnTool("composer", "0.0.0");
    if (w) warnings.push(`Backend install needs Composer: ${w}`);
  }
  if (options.stack === "rails-nextjs") {
    const w = await warnTool("bundle", "0.0.0");
    if (w) warnings.push(`Backend install needs Bundler: ${w}`);
  }

  // 4. git — warning only.
  if (options.git) {
    const w = await warnTool("git", "0.0.0");
    if (w) warnings.push(`git: ${w} (use --no-git to skip)`);
  }

  return warnings;
}

export const __test__ = { parseVersion, isAtLeast };
