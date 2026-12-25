import Link from "next/link";
import { TechCombo } from "./TechMarks";

const SHOWCASE_COMBOS = [
  { id: "mern", frontend: "vite-react", backend: "express", database: "mongodb", tag: "starter" },
  { id: "axum-sqlx", frontend: "nextjs", backend: "axum", database: "postgres", tag: "full auth" },
  { id: "elysia-drizzle", frontend: "nextjs", backend: "elysia", database: "postgres", tag: "bun native" },
  { id: "spring-boot", frontend: "nextjs", backend: "spring", database: "postgres", tag: "RBAC" },
  { id: "expo-api", frontend: "expo", backend: "hono", database: "postgres", tag: "mobile" },
  { id: "fastapi", frontend: "nextjs", backend: "fastapi", database: "postgres", tag: "python" },
] as const;

export function HeroStackCombos() {
  return (
    <div className="mx-auto mt-8 max-w-4xl">
      <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">
        Click any combo to customize in the builder
      </p>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {SHOWCASE_COMBOS.map((combo) => (
          <Link
            key={combo.id}
            href={`/builder?stack=${combo.id}`}
            className="group flex flex-col items-start gap-2 rounded-xl border border-white/10 bg-[#0c0c0f]/80 p-3 text-left backdrop-blur transition-all duration-300 hover:-translate-y-0.5 hover:border-volt-400/40 hover:bg-volt-400/[0.04]"
          >
            <div className="flex w-full items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-medium text-zinc-300 transition-colors group-hover:text-volt-300">
                --stack {combo.id}
              </span>
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-zinc-500 group-hover:border-volt-400/30 group-hover:text-volt-300">
                {combo.tag}
              </span>
            </div>
            <TechCombo
              frontend={combo.frontend}
              backend={combo.backend}
              database={combo.database}
              compact
            />
          </Link>
        ))}
      </div>
    </div>
  );
}
