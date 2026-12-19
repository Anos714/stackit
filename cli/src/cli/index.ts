import { Command } from "commander";
import { createCommand } from "./commands/create.ts";
import pkg from "../../package.json";

export function buildProgram(): Command {
  const program = new Command();
  program
    .name("stackit")
    .description("Opinionated full-stack scaffolder — 14 stacks across Node, Bun, Go, Python, Rust, Java, PHP, .NET, Ruby & Expo")
    .version(pkg.version);
  program.addCommand(createCommand);
  return program;
}
