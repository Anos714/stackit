type TechKey =
  | "vite-react"
  | "nextjs"
  | "expo"
  | "express"
  | "hono"
  | "elysia"
  | "nestjs"
  | "fiber"
  | "chi"
  | "axum"
  | "fastapi"
  | "spring"
  | "laravel"
  | "dotnet"
  | "rails"
  | "mongodb"
  | "postgres";

const META: Record<TechKey, { label: string; badge: string; color: string; bg: string }> = {
  "vite-react": { label: "Vite + React", badge: "V", color: "#67e8f9", bg: "rgba(34,211,238,0.12)" },
  nextjs: { label: "Next.js", badge: "N", color: "#f4f4f5", bg: "rgba(255,255,255,0.10)" },
  expo: { label: "Expo", badge: "EX", color: "#6ee7b7", bg: "rgba(52,211,153,0.12)" },
  express: { label: "Express", badge: "Ex", color: "#d4d4d8", bg: "rgba(255,255,255,0.08)" },
  hono: { label: "Hono", badge: "H", color: "#fb923c", bg: "rgba(251,146,60,0.14)" },
  elysia: { label: "Elysia", badge: "El", color: "#bef264", bg: "rgba(190,242,100,0.14)" },
  nestjs: { label: "NestJS", badge: "Ne", color: "#fb7185", bg: "rgba(251,113,133,0.14)" },
  fiber: { label: "Go Fiber", badge: "Go", color: "#22d3ee", bg: "rgba(34,211,238,0.14)" },
  chi: { label: "Go chi", badge: "Go", color: "#22d3ee", bg: "rgba(34,211,238,0.14)" },
  axum: { label: "Rust Axum", badge: "Rs", color: "#fbbf24", bg: "rgba(251,191,36,0.14)" },
  fastapi: { label: "FastAPI", badge: "Py", color: "#2dd4bf", bg: "rgba(45,212,191,0.14)" },
  spring: { label: "Spring Boot", badge: "Jv", color: "#a78bfa", bg: "rgba(167,139,250,0.14)" },
  laravel: { label: "Laravel", badge: "PHP", color: "#f87171", bg: "rgba(248,113,113,0.14)" },
  dotnet: { label: ".NET 9", badge: "C#", color: "#c084fc", bg: "rgba(192,132,252,0.14)" },
  rails: { label: "Rails 8", badge: "Rb", color: "#f43f5e", bg: "rgba(244,63,94,0.14)" },
  mongodb: { label: "MongoDB", badge: "MG", color: "#4ade80", bg: "rgba(74,222,128,0.12)" },
  postgres: { label: "Postgres", badge: "PG", color: "#60a5fa", bg: "rgba(96,165,250,0.12)" },
};

export function TechBadge({ tech, compact = false }: { tech: string; compact?: boolean }) {
  const m = META[tech as TechKey] ?? {
    label: tech,
    badge: tech.slice(0, 2).toUpperCase(),
    color: "#e4e4e7",
    bg: "rgba(255,255,255,0.08)",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] font-mono ${
        compact ? "px-2 py-1 text-[11px]" : "px-2.5 py-1.5 text-xs"
      }`}
    >
      <span
        aria-hidden
        style={{ color: m.color, backgroundColor: m.bg }}
        className={`inline-flex shrink-0 items-center justify-center rounded-md font-semibold tracking-tight ${
          compact ? "h-5 min-w-5 px-1 text-[10px]" : "h-6 min-w-6 px-1.5 text-[10px]"
        }`}
      >
        {m.badge}
      </span>
      <span className="whitespace-nowrap text-zinc-200">{m.label}</span>
    </span>
  );
}

export function TechCombo({
  frontend,
  backend,
  database,
  compact = false,
}: {
  frontend: string;
  backend: string;
  database: string;
  compact?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 sm:flex-nowrap">
      <TechBadge tech={frontend} compact={compact} />
      <span aria-hidden className="font-mono text-xs text-zinc-600">
        +
      </span>
      <TechBadge tech={backend} compact={compact} />
      <span aria-hidden className="font-mono text-xs text-zinc-600">
        +
      </span>
      <TechBadge tech={database} compact={compact} />
    </div>
  );
}
