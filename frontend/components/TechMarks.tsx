import type { ReactNode } from "react";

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
  | "postgres"
  | "typescript"
  | "javascript"
  | "bun"
  | "node"
  | "go"
  | "rust"
  | "python"
  | "java"
  | "php"
  | "csharp"
  | "ruby";

function Svg({ children, viewBox = "0 0 24 24", className = "h-4 w-4 shrink-0" }: {
  children: ReactNode;
  viewBox?: string;
  className?: string;
}) {
  return (
    <svg viewBox={viewBox} className={className} fill="none" aria-hidden="true">
      {children}
    </svg>
  );
}

const LOGOS: Record<TechKey, { label: string; icon: (cls: string) => ReactNode }> = {
  "vite-react": {
    label: "Vite + React",
    icon: (cls) => (
      <Svg className={cls}>
        <path d="M12 2L2 19.5h20L12 2Z" fill="#646CFF" fillOpacity="0.2" stroke="#646CFF" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M13.2 7.5 9.5 13h3l-1 4.2 3.8-5.5h-3l.9-4.2Z" fill="#FFD62E" />
      </Svg>
    ),
  },
  nextjs: {
    label: "Next.js",
    icon: (cls) => (
      <Svg className={cls}>
        <circle cx="12" cy="12" r="10" fill="#18181b" stroke="#fff" strokeWidth="1.4" />
        <path d="M8.5 16.5V7.8l8.8 10.6" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M15.6 7.8v5.6" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" />
      </Svg>
    ),
  },
  expo: {
    label: "Expo",
    icon: (cls) => (
      <Svg className={cls}>
        <path d="M12 4.5 3.8 18.8c-.4.7.3 1.4 1 1l6.4-9.8a1 1 0 0 1 1.6 0l6.4 9.8c.7.4 1.4-.3 1-1L12 4.5Z" fill="#e4e4e7" />
      </Svg>
    ),
  },
  express: {
    label: "Express",
    icon: (cls) => (
      <Svg className={cls}>
        <rect x="2.5" y="4" width="19" height="16" rx="4" fill="#27272a" stroke="#a1a1aa" strokeWidth="1.2" />
        <text x="12" y="15.8" textAnchor="middle" fill="#f4f4f5" fontSize="10.5" fontFamily="ui-monospace, monospace" fontWeight="700">ex</text>
      </Svg>
    ),
  },
  hono: {
    label: "Hono",
    icon: (cls) => (
      <Svg className={cls}>
        <path d="M12 2.2c2.5 3.4 6.2 6.8 6.2 11.4a6.2 6.2 0 1 1-12.4 0c0-2.6 1.2-5 2.7-6.8-.2 2.1.6 3.5 1.9 4.2-.2-3 0-5.8 1.6-8.8Z" fill="#E36002" />
        <path d="M12 12.2c1.2 1.4 2.2 2.8 2.2 4.4a2.2 2.2 0 1 1-4.4 0c0-1.6 1-3 2.2-4.4Z" fill="#FFD166" />
      </Svg>
    ),
  },
  elysia: {
    label: "Elysia",
    icon: (cls) => (
      <Svg className={cls}>
        <path d="M12 2.5C7 5 4.2 9.4 4.2 14c0 4 3.4 7.5 7.8 7.5s7.8-3.5 7.8-7.5c0-4.6-2.8-9-7.8-11.5Z" fill="#bef264" fillOpacity="0.22" stroke="#bef264" strokeWidth="1.6" />
        <path d="M12 6.5c2 3.2 3.5 5.4 3.5 8 0 2-1.6 3.5-3.5 3.5s-3.5-1.5-3.5-3.5c0-2.6 1.5-4.8 3.5-8Z" fill="#bef264" />
      </Svg>
    ),
  },
  nestjs: {
    label: "NestJS",
    icon: (cls) => (
      <Svg className={cls}>
        <path d="M16.5 4.2c1.8 1.6 3 4 3 6.8 0 4.9-3.6 8.8-8.3 8.8-3.8 0-6.8-2.4-7.2-5.6 1.3 1.4 3.2 2 5 1.4 2.1-.7 3.1-2.8 2.6-4.8-1.1.4-2.2.2-3-.5 1.2-2.6 3.6-4.4 6.2-4.6-.5-.7-1.1-1.3-1.8-1.8 1.2-.2 2.5 0 3.5.3Z" fill="#E0234E" />
      </Svg>
    ),
  },
  fiber: {
    label: "Go Fiber",
    icon: (cls) => (
      <Svg className={cls}>
        <circle cx="12" cy="12" r="9.5" fill="#00ADD8" fillOpacity="0.18" stroke="#00ADD8" strokeWidth="1.5" />
        <text x="12" y="15.2" textAnchor="middle" fill="#67e8f9" fontSize="8.8" fontFamily="ui-sans-serif, sans-serif" fontWeight="800">GO</text>
      </Svg>
    ),
  },
  chi: {
    label: "Go chi",
    icon: (cls) => (
      <Svg className={cls}>
        <circle cx="12" cy="12" r="9.5" fill="#00ADD8" fillOpacity="0.18" stroke="#00ADD8" strokeWidth="1.5" />
        <text x="12" y="15.2" textAnchor="middle" fill="#67e8f9" fontSize="8.8" fontFamily="ui-sans-serif, sans-serif" fontWeight="800">GO</text>
      </Svg>
    ),
  },
  go: {
    label: "Go",
    icon: (cls) => (
      <Svg className={cls}>
        <circle cx="12" cy="12" r="9.5" fill="#00ADD8" fillOpacity="0.18" stroke="#00ADD8" strokeWidth="1.5" />
        <text x="12" y="15.2" textAnchor="middle" fill="#67e8f9" fontSize="8.8" fontFamily="ui-sans-serif, sans-serif" fontWeight="800">GO</text>
      </Svg>
    ),
  },
  axum: {
    label: "Rust Axum",
    icon: (cls) => (
      <Svg className={cls}>
        <circle cx="12" cy="12" r="8.2" stroke="#f97316" strokeWidth="2.2" strokeDasharray="3.2 2" />
        <circle cx="12" cy="12" r="5.6" fill="#27272a" stroke="#fbbf24" strokeWidth="1.2" />
        <text x="12" y="15.3" textAnchor="middle" fill="#fde68a" fontSize="8.5" fontFamily="ui-sans-serif, sans-serif" fontWeight="800">R</text>
      </Svg>
    ),
  },
  rust: {
    label: "Rust",
    icon: (cls) => (
      <Svg className={cls}>
        <circle cx="12" cy="12" r="8.2" stroke="#f97316" strokeWidth="2.2" strokeDasharray="3.2 2" />
        <circle cx="12" cy="12" r="5.6" fill="#27272a" stroke="#fbbf24" strokeWidth="1.2" />
        <text x="12" y="15.3" textAnchor="middle" fill="#fde68a" fontSize="8.5" fontFamily="ui-sans-serif, sans-serif" fontWeight="800">R</text>
      </Svg>
    ),
  },
  fastapi: {
    label: "FastAPI",
    icon: (cls) => (
      <Svg className={cls}>
        <circle cx="12" cy="12" r="10" fill="#009688" />
        <path d="M13 5.2 7.6 13.1h4.1L11 18.8l5.5-8h-4.1l.6-5.6Z" fill="#fff" />
      </Svg>
    ),
  },
  python: {
    label: "Python",
    icon: (cls) => (
      <Svg className={cls}>
        <path d="M11.9 3.2c-4 0-3.8 1.7-3.8 1.7v2h3.9v.7H6.6S4 7.3 4 11.4s2.3 3.9 2.3 3.9h1.4v-1.9s-.1-2.3 2.2-2.3h3.9s2.1 0 2.1-2V5.3s.3-2.1-4-2.1Z" fill="#3776AB" />
        <circle cx="9.8" cy="5.5" r="0.85" fill="#fff" />
        <path d="M12.1 20.8c4 0 3.8-1.7 3.8-1.7v-2H12v-.7h5.4s2.6.3 2.6-3.8-2.3-3.9-2.3-3.9h-1.4v1.9s.1 2.3-2.2 2.3h-3.9s-2.1 0-2.1 2v3.8s-.3 2.1 4 2.1Z" fill="#FFD43B" />
        <circle cx="14.2" cy="18.5" r="0.85" fill="#18181b" />
      </Svg>
    ),
  },
  spring: {
    label: "Spring Boot",
    icon: (cls) => (
      <Svg className={cls}>
        <path d="M12 2.5 20 7v10l-8 4.5L4 17V7l8-4.5Z" fill="#6DB33F" fillOpacity="0.2" stroke="#6DB33F" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M12 7.2v5.4" stroke="#86efac" strokeWidth="2.1" strokeLinecap="round" />
        <circle cx="12" cy="12.6" r="4.1" stroke="#86efac" strokeWidth="1.6" strokeDasharray="19 6" transform="rotate(-55 12 12.6)" />
      </Svg>
    ),
  },
  java: {
    label: "Java",
    icon: (cls) => (
      <Svg className={cls}>
        <path d="M8 14.5h8.2c0 2.5-1.8 4.3-4.1 4.3S8 17 8 14.5Z" fill="#EA2D2E" fillOpacity="0.25" stroke="#F89820" strokeWidth="1.4" />
        <path d="M16.2 15h1.2a1.7 1.7 0 0 1 0 3.4h-1.5" stroke="#F89820" strokeWidth="1.3" strokeLinecap="round" />
        <path d="M10.5 11.8c-1.4-1.5 1.4-2.5 0-4.2M13.5 11.8c-1.4-1.5 1.4-2.5 0-4.2" stroke="#60a5fa" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M6.8 20.5h10.4" stroke="#F89820" strokeWidth="1.4" strokeLinecap="round" />
      </Svg>
    ),
  },
  laravel: {
    label: "Laravel",
    icon: (cls) => (
      <Svg className={cls}>
        <path d="M4.5 6.8 8 4.8l3.5 2v6.6l4-2.3V6.8l3.5 2v4l-7.5 4.4v4L4.5 17V6.8Z" stroke="#FF2D20" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M11.5 17.2v-3.8" stroke="#FF2D20" strokeWidth="1.5" />
      </Svg>
    ),
  },
  php: {
    label: "PHP",
    icon: (cls) => (
      <Svg className={cls}>
        <ellipse cx="12" cy="12" rx="10.2" ry="6.2" fill="#777BB4" fillOpacity="0.25" stroke="#8892BF" strokeWidth="1.4" />
        <text x="12" y="14.7" textAnchor="middle" fill="#c7d2fe" fontSize="7.4" fontFamily="ui-sans-serif, sans-serif" fontWeight="800" fontStyle="italic">php</text>
      </Svg>
    ),
  },
  dotnet: {
    label: ".NET 9",
    icon: (cls) => (
      <Svg className={cls}>
        <rect x="2.2" y="4.5" width="19.6" height="15" rx="4.5" fill="#512BD4" />
        <text x="12" y="14.8" textAnchor="middle" fill="#fff" fontSize="7.6" fontFamily="ui-sans-serif, sans-serif" fontWeight="800">.NET</text>
      </Svg>
    ),
  },
  csharp: {
    label: "C#",
    icon: (cls) => (
      <Svg className={cls}>
        <path d="M12 2.5 20 7v10l-8 4.5L4 17V7l8-4.5Z" fill="#68217A" stroke="#c084fc" strokeWidth="1.3" />
        <text x="12" y="15.2" textAnchor="middle" fill="#fff" fontSize="8.8" fontFamily="ui-sans-serif, sans-serif" fontWeight="800">C#</text>
      </Svg>
    ),
  },
  rails: {
    label: "Rails 8",
    icon: (cls) => (
      <Svg className={cls}>
        <path d="M4.5 18.5c1.2-6 5.8-11 13.5-11.5l1.5 2c-5.8.6-9.5 4.2-10.7 9.5H4.5Z" fill="#CC0000" />
        <circle cx="8" cy="10.2" r="1.2" fill="#fca5a5" />
        <circle cx="11.8" cy="6.6" r="1.1" fill="#fca5a5" />
        <circle cx="16.2" cy="5.2" r="1" fill="#fca5a5" />
      </Svg>
    ),
  },
  ruby: {
    label: "Ruby",
    icon: (cls) => (
      <Svg className={cls}>
        <path d="M6.5 4.8h11l4 4.7-9.5 10.7L2.5 9.5l4-4.7Z" fill="#CC342D" fillOpacity="0.28" stroke="#f87171" strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M2.5 9.5h19M6.5 4.8 12 20.2 17.5 4.8" stroke="#f87171" strokeWidth="1.1" strokeLinejoin="round" />
      </Svg>
    ),
  },
  typescript: {
    label: "TypeScript",
    icon: (cls) => (
      <Svg className={cls}>
        <rect x="2.5" y="2.5" width="19" height="19" rx="3.5" fill="#3178C6" />
        <text x="13" y="17.2" textAnchor="middle" fill="#fff" fontSize="10.2" fontFamily="ui-sans-serif, sans-serif" fontWeight="800">TS</text>
      </Svg>
    ),
  },
  javascript: {
    label: "JavaScript",
    icon: (cls) => (
      <Svg className={cls}>
        <rect x="2.5" y="2.5" width="19" height="19" rx="3.5" fill="#F7DF1E" />
        <text x="13.2" y="17.2" textAnchor="middle" fill="#18181b" fontSize="10.2" fontFamily="ui-sans-serif, sans-serif" fontWeight="800">JS</text>
      </Svg>
    ),
  },
  bun: {
    label: "Bun",
    icon: (cls) => (
      <Svg className={cls}>
        <ellipse cx="12" cy="13.5" rx="9" ry="7.2" fill="#fbf0df" />
        <path d="M8.5 8.5c1-1.6 2.2-2.5 3.5-2.5s2.5.9 3.5 2.5" stroke="#d4a373" strokeWidth="1.2" strokeLinecap="round" />
        <circle cx="9.2" cy="13.5" r="1.2" fill="#18181b" />
        <circle cx="14.8" cy="13.5" r="1.2" fill="#18181b" />
        <ellipse cx="12" cy="15.4" rx="1.6" ry="0.9" fill="#f472b6" />
      </Svg>
    ),
  },
  node: {
    label: "Node.js",
    icon: (cls) => (
      <Svg className={cls}>
        <path d="M12 2.4 20.5 7.3v9.4L12 21.6l-8.5-4.9V7.3L12 2.4Z" fill="#5FA04E" fillOpacity="0.24" stroke="#68A063" strokeWidth="1.6" strokeLinejoin="round" />
        <text x="12" y="15.2" textAnchor="middle" fill="#86efac" fontSize="8" fontFamily="ui-sans-serif, sans-serif" fontWeight="800">JS</text>
      </Svg>
    ),
  },
  mongodb: {
    label: "MongoDB",
    icon: (cls) => (
      <Svg className={cls}>
        <path d="M12 2.4c1.6 2.3 5.2 6.2 5.2 10.6 0 4-2.4 6.7-4.5 7.8l-.7 1-.7-1c-2.1-1.1-4.5-3.8-4.5-7.8 0-4.4 3.6-8.3 5.2-10.6Z" fill="#00ED64" fillOpacity="0.22" stroke="#00ED64" strokeWidth="1.5" />
        <path d="M12 7v13" stroke="#4ade80" strokeWidth="1.4" strokeLinecap="round" />
      </Svg>
    ),
  },
  postgres: {
    label: "Postgres",
    icon: (cls) => (
      <Svg className={cls}>
        <path d="M12 3.5c-4.7 0-8.5 1.7-8.5 3.8v9.4c0 2.1 3.8 3.8 8.5 3.8s8.5-1.7 8.5-3.8V7.3c0-2.1-3.8-3.8-8.5-3.8Z" fill="#336791" fillOpacity="0.3" stroke="#60a5fa" strokeWidth="1.4" />
        <ellipse cx="12" cy="7.3" rx="8.5" ry="3.2" fill="#336791" fillOpacity="0.5" stroke="#60a5fa" strokeWidth="1.2" />
        <path d="M3.5 12c0 1.8 3.8 3.2 8.5 3.2s8.5-1.4 8.5-3.2" stroke="#93c5fd" strokeWidth="1.1" />
      </Svg>
    ),
  },
};

export function TechLogo({ tech, className = "h-4 w-4 shrink-0" }: { tech: string; className?: string }) {
  const entry = LOGOS[tech as TechKey];
  if (entry) return <>{entry.icon(className)}</>;
  return (
    <span
      aria-hidden
      className={`inline-flex items-center justify-center rounded bg-white/10 font-mono text-[9px] font-bold text-zinc-200 ${className}`}
    >
      {tech.slice(0, 2).toUpperCase()}
    </span>
  );
}

export function TechBadge({ tech, compact = false }: { tech: string; compact?: boolean }) {
  const entry = LOGOS[tech as TechKey];
  const label = entry?.label ?? tech;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] font-mono ${
        compact ? "px-2.5 py-1 text-[11px]" : "px-2.5 py-1.5 text-xs"
      }`}
    >
      <TechLogo tech={tech} className={compact ? "h-4 w-4 shrink-0" : "h-[18px] w-[18px] shrink-0"} />
      <span className="whitespace-nowrap text-zinc-200">{label}</span>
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
    <div className="flex flex-wrap items-center gap-1.5">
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
