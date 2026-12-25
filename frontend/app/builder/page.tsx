import Link from "next/link";
import { Suspense } from "react";
import { Reveal } from "../../components/Reveal";
import { StackBuilder } from "../../components/StackBuilder";

export const metadata = {
  title: "Stack Builder",
  description:
    "Configure a validated stackit CLI command across 14 production stacks and copy it straight into your terminal — or share the URL.",
};

export default function BuilderPage() {
  return (
    <div className="relative">
      <div
        className="bg-grid mask-fade-y pointer-events-none absolute inset-x-0 top-0 h-[480px]"
        aria-hidden
      />
      <div className="relative mx-auto max-w-6xl px-5 pb-24 pt-28 sm:px-8 sm:pt-32">
        <Reveal>
          <nav
            className="flex items-center gap-2 font-mono text-xs text-zinc-600"
            aria-label="Breadcrumb"
          >
            <Link href="/" className="transition-colors hover:text-volt-300">
              home
            </Link>
            <span>/</span>
            <span className="text-zinc-400">builder</span>
          </nav>
          <h1 className="mt-4 font-display text-4xl font-semibold tracking-[-0.02em] text-zinc-50 sm:text-5xl">
            Stack <span className="text-volt-400">Builder</span>
          </h1>
          <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-zinc-400">
            Pick a preset, adjust supported flags, and get a single validated CLI command with zero
            interactive prompts. Every option mirrors the published{" "}
            <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[13px] text-volt-300">
              create-stackit-app
            </code>{" "}
            CLI.
          </p>
        </Reveal>

        <div className="mt-10">
          <Suspense
            fallback={
              <div className="h-[520px] animate-pulse rounded-2xl border border-white/10 bg-white/[0.02]" />
            }
          >
            <StackBuilder />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
