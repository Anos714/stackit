"use client";

import { Check, Cpu, Database, FileCode2, Server } from "lucide-react";
import { useState } from "react";
import { STACKS, STACK_CATEGORIES, type StackCategory } from "../lib/content";
import { CodeBlock } from "./CodeBlock";
import { Reveal, SectionHeading } from "./Reveal";
import { Spotlight } from "./Spotlight";

export function StackTabs() {
  const [category, setCategory] = useState<"all" | StackCategory>("all");
  const visible = category === "all" ? STACKS : STACKS.filter((s) => s.category === category);
  const [active, setActive] = useState(STACKS[0].id);
  const stack = visible.find((s) => s.id === active) ?? visible[0];

  function selectCategory(next: "all" | StackCategory) {
    setCategory(next);
    const list = next === "all" ? STACKS : STACKS.filter((s) => s.category === next);
    if (!list.some((s) => s.id === active)) {
      setActive(list[0].id);
    }
  }

  return (
    <section id="stacks" className="relative scroll-mt-28 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <SectionHeading
          kicker="stacks"
          title={
            <>
              One CLI. <span className="text-volt-400">Fourteen production stacks.</span>
            </>
          }
          body="Vite + React, Next.js or Expo mobile on the front — Node, Bun, Go, Python, Rust, Java, PHP, .NET or Ruby on the back. Filter by ecosystem to inspect what you get."
        />

        {/* category filter */}
        <Reveal delay={90}>
          <div
            role="group"
            aria-label="Filter stacks by ecosystem"
            className="mt-8 flex flex-wrap justify-center gap-2"
          >
            {STACK_CATEGORIES.map((c) => {
              const count =
                c.id === "all" ? STACKS.length : STACKS.filter((s) => s.category === c.id).length;
              const on = category === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => selectCategory(c.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-mono text-xs transition-all ${
                    on
                      ? "border-volt-400/60 bg-volt-400/15 text-volt-300"
                      : "border-white/10 bg-white/[0.02] text-zinc-500 hover:border-white/25 hover:text-zinc-200"
                  }`}
                >
                  {c.label}
                  <span className={on ? "text-volt-400" : "text-zinc-600"}>{count}</span>
                </button>
              );
            })}
          </div>
        </Reveal>

        {/* tabs */}
        <Reveal delay={120}>
          <div
            role="tablist"
            aria-label="Stacks"
            className="mask-fade-x mt-5 flex gap-2 overflow-x-auto pb-2 sm:flex-wrap sm:justify-center"
          >
            {visible.map((s) => {
              const on = s.id === stack.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setActive(s.id)}
                  className={`shrink-0 rounded-xl border px-4 py-2.5 text-sm font-medium transition-all ${
                    on
                      ? "border-volt-400/50 bg-volt-400/10 text-volt-300 shadow-[0_0_24px_rgba(190,242,100,0.15)]"
                      : "border-white/10 bg-white/[0.03] text-zinc-400 hover:border-white/25 hover:text-zinc-200"
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        </Reveal>

        {/* panel */}
        <Reveal delay={180}>
          <Spotlight
            key={stack.id}
            className="mt-6 grid gap-5 rounded-2xl border border-white/10 bg-white/[0.02] p-6 transition-colors duration-300 hover:border-volt-400/20 sm:p-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap gap-2">
                {stack.highlight.map((h) => (
                  <span
                    key={h}
                    className="rounded-full border border-volt-400/30 bg-volt-400/10 px-3 py-1 font-mono text-[11px] text-volt-300"
                  >
                    {h}
                  </span>
                ))}
              </div>
              <h3 className="mt-4 font-display text-2xl font-semibold tracking-[-0.01em] text-zinc-50">
                {stack.label}
              </h3>
              <p className="mt-2 text-[15px] leading-relaxed text-zinc-400">{stack.tagline}</p>

              <div className="mt-6 grid grid-cols-1 gap-3 min-[480px]:grid-cols-3">
                <Meta icon={<Server className="h-4 w-4" />} label="Backend" value={stack.backend} />
                <Meta icon={<Database className="h-4 w-4" />} label="Database" value={stack.database} />
                <Meta icon={<Cpu className="h-4 w-4" />} label="Runtime" value={stack.runtime} />
              </div>

              <ul className="mt-6 space-y-2.5">
                {stack.files.map((f) => (
                  <li key={f.path} className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5 text-sm">
                    <Check className="h-4 w-4 shrink-0 translate-y-[3px] text-volt-400" />
                    <span className="break-all font-mono text-[13px] text-zinc-200">{f.path}</span>
                    <span className="break-words text-zinc-500">— {f.note}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex min-w-0 flex-col gap-4">
              <div>
                <p className="mb-2 flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-zinc-500">
                  <FileCode2 className="h-3.5 w-3.5" /> scaffold it <span className="text-zinc-600">· via bunx, no install</span>
                </p>
                <CodeBlock code={stack.command} title={`terminal — ${stack.id}`} />
              </div>
              <div className="flex-1 rounded-xl border border-white/10 bg-black/40 p-4 font-mono text-xs leading-loose text-zinc-500">
                <p className="text-zinc-600"># then</p>
                <p>
                  <span className="text-volt-400">$</span> cd {stack.folder}
                </p>
                <p>
                  <span className="text-volt-400">$</span> docker compose up -d
                </p>
                <p>
                  <span className="text-volt-400">$</span> {stack.devCmd}
                </p>
                <p className="mt-2 text-zinc-600">{stack.preview}</p>
              </div>
            </div>
          </Spotlight>
        </Reveal>
      </div>
    </section>
  );
}

function Meta({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-black/40 p-3">
      <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-zinc-500">
        {icon}
        {label}
      </p>
      <p className="mt-1.5 text-[13px] font-medium leading-snug text-zinc-200">{value}</p>
    </div>
  );
}
