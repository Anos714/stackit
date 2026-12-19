import { Command } from "commander";
import * as p from "@clack/prompts";
import pc from "picocolors";
import { spinner as yoctoSpinner } from "../../utils/spinner.ts";
import { collectProjectOptions } from "../../prompts/project.ts";
import { validateEnvironment } from "../../validators/environment.ts";
import { generateProject } from "../../generators/index.ts";
import { log, nextSteps } from "../../utils/logger.ts";
import type { ProjectOptions } from "../../types/index.ts";

export const createCommand = new Command("create")
  .argument("[project-name]", "name of the project directory to create")
  .option("--stack <stack>", "stack: mern | pern | hono-pg | go-fiber | fastapi | nestjs | elysia-drizzle | go-chi-sqlc | axum-sqlx | expo-api | spring-boot | laravel | dotnet-nextjs | rails-nextjs")
  .option("--language <lang>", "language: typescript | javascript (auto-set for Go/Python/Rust/Java/PHP/C#/Ruby stacks)")
  .option("--runtime <runtime>", "runtime: node | bun (auto-set for single-runtime stacks)")
  .option("--pm <pm>", "package manager: npm | pnpm | yarn | bun")
  .option("-y, --yes", "skip prompts, use defaults/flags")
  .option("--no-install", "skip dependency installation")
  .option("--no-git", "skip git init")
  .description("scaffold a new full-stack project")
  .action(async (projectName: string | undefined, opts) => {
    p.intro(pc.bold(pc.cyan("stackit — scaffold full-stack apps")));

    let options: ProjectOptions;
    try {
      options = await collectProjectOptions({
        projectName,
        stack: opts.stack,
        language: opts.language,
        runtime: opts.runtime,
        pm: opts.pm,
        yes: Boolean(opts.yes),
        install: opts.install !== false,
        git: opts.git !== false,
      });
    } catch (err) {
      if (err instanceof Error && err.message === "cancelled") {
        p.cancel("Operation cancelled.");
        process.exit(0);
      }
      throw err;
    }

    const envSpinner = yoctoSpinner({ text: "Checking environment…" }).start();
    let warnings: string[];
    try {
      warnings = await validateEnvironment(options);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      envSpinner.error("Environment check failed");
      p.cancel(msg);
      process.exit(1);
    }
    if (warnings.length === 0) envSpinner.success("Environment looks good");
    else {
      envSpinner.warning("Environment has warnings");
      for (const w of warnings) log.warn(w);
    }

    const genSpinner = yoctoSpinner({ text: `Scaffolding ${options.projectName}…` }).start();
    let spinnerStopped = false;
    try {
      const result = await generateProject(options, {
        onFilesWritten: (fileCount) => {
          spinnerStopped = true;
          genSpinner.success(`Wrote ${fileCount} files → ${options.targetDir}`);
        },
      });
      if (!spinnerStopped) {
        genSpinner.success(`Scaffolded ${result.fileCount} files → ${result.targetDir}`);
      }
    } catch (err) {
      if (!spinnerStopped) genSpinner.error("Scaffolding failed");
      throw err;
    }

    log.ok(`Done! ${pc.bold(options.projectName)} (${options.stack}, ${options.language}, ${options.runtime})`);
    nextSteps(options.projectName, options.packageManager, options.install, options.stack);
    p.outro(pc.green("Happy hacking!"));
  });
