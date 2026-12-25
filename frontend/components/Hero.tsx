import { ArrowRight, BookOpen, Terminal } from "lucide-react";
import Link from "next/link";
import { CodeBlock } from "./CodeBlock";
import { ConnectMcpButton } from "./ConnectMcpButton";
import { CountUp } from "./CountUp";
import { DownloadStats } from "./DownloadStats";
import { HeroCommand } from "./HeroCommand";
import { HeroStackCombos } from "./HeroStackCombos";
import { Reveal } from "./Reveal";

const STATS: { node: React.ReactNode; label: string }[] = [
  { node: <CountUp value={14} />, label: "production stacks" },
  { node: <CountUp value={49} />, label: "files per scaffold" },
  { node: <>30s</>, label: "idea → running app" },
  { node: <CountUp value={0} />, label: "config to write" },
];

export function Hero() {
  return (
    <section className="relative overflow-hidden pt-36 pb-20 sm:pt-44 sm:pb-28">
      {/* backdrop */}
      <div className="bg-grid mask-fade-y absolute inset-0" aria-hidden />
      <div
        className="absolute left-1/2 top-[-320px] h-[560px] w-[820px] -translate-x-1/2 rounded-full bg-volt-400/10 blur-[140px]"
        aria-hidden
      />
      <div
        className="absolute right-[-180px] top-40 h-[380px] w-[380px] rounded-full bg-cyan-400/10 blur-[120px]"
        aria-hidden
      />
      {/* animated orbit rings */}
      <svg
        className="pointer-events-none absolute left-1/2 top-[-140px] h-[560px] w-[900px] -translate-x-1/2 opacity-40"
        viewBox="0 0 900 560"
        fill="none"
        aria-hidden
      >
        <g className="animate-spin-slow">
          <ellipse cx="450" cy="280" rx="380" ry="200" stroke="#bef264" strokeOpacity="0.25" strokeDasharray="6 10" />
          <circle cx="450" cy="80" r="4" fill="#bef264" />
          <circle cx="830" cy="280" r="3" fill="#22d3ee" />
        </g>
        <ellipse cx="450" cy="280" rx="270" ry="140" stroke="white" strokeOpacity="0.08" />
      </svg>

      <div className="relative mx-auto max-w-6xl px-5 sm:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <Reveal delay={90}>
            <h1 className="font-display text-balance text-5xl font-semibold leading-[1.02] tracking-[-0.02em] text-zinc-50 sm:text-7xl">
              Full-stack apps,
              <br />
              <span className="text-glow text-volt-400">scaffolded right.</span>
            </h1>
          </Reveal>

          <Reveal delay={180}>
            <p className="mx-auto mt-6 max-w-xl text-pretty text-base leading-relaxed text-zinc-400 sm:text-lg">
              stackit is the <span className="font-medium text-zinc-200">create-next-app for backends</span> —
              pick from 14 stacks across Node, Bun, Go, Python, Rust, Java, PHP, .NET, Ruby and Expo
              and get a best-practice repo with layered APIs, auth, Docker and docs. In one command.
            </p>
          </Reveal>

          <Reveal delay={300}>
            <HeroCommand />
          </Reveal>

          <Reveal delay={360}>
            <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href="/builder"
                className="btn-shine group flex w-full items-center justify-center gap-2 rounded-xl bg-volt-400 px-6 py-3.5 text-[15px] font-semibold text-zinc-950 transition-all hover:shadow-[0_0_40px_rgba(190,242,100,0.4)] sm:w-auto"
              >
                <Terminal className="h-4 w-4 transition-transform duration-300 group-hover:rotate-[-8deg]" />
                Open Stack Builder
                <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
              </Link>
              <Link
                href="/docs"
                className="group flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-6 py-3.5 text-[15px] font-medium text-zinc-200 backdrop-blur transition-all hover:border-white/30 hover:bg-white/10 active:scale-[0.98] sm:w-auto"
              >
                <BookOpen className="h-4 w-4 transition-transform duration-300 group-hover:-translate-y-0.5" />
                Read the docs
              </Link>
            </div>
          </Reveal>

          <Reveal delay={400} className="relative z-30 mt-7 flex flex-col items-center gap-4">
            <ConnectMcpButton />
            <DownloadStats />
          </Reveal>
        </div>

        <Reveal delay={410} className="relative z-10">
          <HeroStackCombos />
        </Reveal>

        {/* terminal */}
        <Reveal delay={420} className="mx-auto mt-14 max-w-2xl">
          <div className="animate-float">
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0c0c0e]/90 shadow-[0_0_80px_rgba(190,242,100,0.12),0_32px_64px_rgba(0,0,0,0.6)] backdrop-blur transition-colors duration-500 hover:border-volt-400/25">
              <div className="flex select-none items-center gap-2 border-b border-white/10 px-4 py-3">
                <span className="flex gap-1.5" aria-hidden>
                  <i className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
                  <i className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
                  <i className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
                </span>
                <span className="ml-1 font-mono text-xs text-zinc-500">terminal — zsh</span>
              </div>
              <div className="px-5 py-5">
                <CodeBlock
                  compact
                  code={`$ bunx create-stackit-app@latest create nest-api --stack nestjs -y
✔ Environment looks good
✔ Scaffolded 43 files → ./nest-api
✔ Done! nest-api (nestjs, typescript, node)
$ cd nest-api && npm run dev  # → api :5000 + next :3000`}
                />
                <p className="mt-3 select-none font-mono text-xs text-zinc-600">
                  <span className="animate-blink text-volt-400">▊</span> zero config · prompts when
                  you want them · flags when you don&apos;t
                </p>
              </div>
            </div>
          </div>
        </Reveal>

        {/* stats */}
        <Reveal delay={480}>
          <div className="mx-auto mt-14 grid max-w-3xl grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 sm:grid-cols-4">
            {STATS.map((s) => (
              <div
                key={s.label}
                className="group bg-[#0c0c0e] px-6 py-5 text-center transition-colors duration-300 hover:bg-volt-400/[0.05]"
              >
                <p className="font-mono text-2xl font-semibold text-volt-300 transition-transform duration-300 group-hover:scale-110">
                  {s.node}
                </p>
                <p className="mt-1 text-xs text-zinc-500">{s.label}</p>
              </div>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
