"use client";

import {
  AlertTriangle,
  Bot,
  Check,
  Copy,
  Link2,
  RotateCcw,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CLI_STACKS,
  CLI_STACK_MAP,
  PROJECT_NAME_RE,
  SITE_URL,
  type CliRunner,
  type StackCategory,
  validateAndBuildCommand,
} from "../lib/cli-catalog";
import { ConnectMcpButton } from "./ConnectMcpButton";
import { TechCombo, TechLogo } from "./TechMarks";

const CATEGORIES: { id: "all" | StackCategory; label: string }[] = [
  { id: "all", label: "All" },
  { id: "js-ts", label: "JS / TS" },
  { id: "systems", label: "Go / Rust" },
  { id: "python", label: "Python" },
  { id: "enterprise", label: "Enterprise" },
  { id: "mobile", label: "Mobile" },
];

const ALL_LANGS = ["typescript", "javascript", "go", "python", "rust", "java", "php", "csharp", "ruby"];
const ALL_RUNTIMES = ["bun", "node", "go", "python", "rust", "java", "php", "dotnet", "ruby"];
const ALL_PMS = ["bun", "npm", "pnpm", "yarn"];

function parseBoolParam(raw: string | null, fallback: boolean): boolean {
  if (raw === null) return fallback;
  return raw !== "false" && raw !== "0";
}

export function StackBuilder() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const initialStackId = (() => {
    const req = searchParams.get("stack");
    return req && CLI_STACK_MAP[req] ? req : "mern";
  })();
  const initialSpec = CLI_STACK_MAP[initialStackId];

  const [category, setCategory] = useState<"all" | StackCategory>("all");
  const [stackId, setStackId] = useState(initialStackId);
  const [projectName, setProjectName] = useState(
    searchParams.get("name") || initialSpec.defaultFolder,
  );
  const [runner, setRunner] = useState<CliRunner>(
    searchParams.get("runner") === "npx" ? "npx" : "bunx",
  );
  const [language, setLanguage] = useState(() => {
    const req = searchParams.get("language");
    return req && initialSpec.languages.includes(req) ? req : initialSpec.languages[0];
  });
  const [runtime, setRuntime] = useState(() => {
    const req = searchParams.get("runtime");
    return req && initialSpec.runtimes.includes(req) ? req : initialSpec.defaultRuntime;
  });
  const [pm, setPm] = useState(() => {
    const req = searchParams.get("pm");
    if (initialSpec.packageManagers.length === 0) return "";
    if (req && initialSpec.packageManagers.includes(req)) return req;
    return initialSpec.packageManagers.includes("bun") && initialSpec.defaultRuntime === "bun"
      ? "bun"
      : initialSpec.packageManagers[0];
  });
  const [install, setInstall] = useState(parseBoolParam(searchParams.get("install"), true));
  const [git, setGit] = useState(parseBoolParam(searchParams.get("git"), true));
  const [explicitFlags, setExplicitFlags] = useState(false);

  const [copiedCmd, setCopiedCmd] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedAgent, setCopiedAgent] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const spec = CLI_STACK_MAP[stackId] ?? CLI_STACKS[0];

  function selectStack(nextId: string) {
    const next = CLI_STACK_MAP[nextId];
    if (!next) return;
    setStackId(next.id);
    if (
      projectName === spec.defaultFolder ||
      CLI_STACKS.some((s) => s.defaultFolder === projectName)
    ) {
      setProjectName(next.defaultFolder);
    }
    setLanguage(next.languages[0]);
    setRuntime(next.defaultRuntime);
    if (next.packageManagers.length === 0) {
      setPm("");
    } else if (next.packageManagers.includes("bun") && next.defaultRuntime === "bun") {
      setPm("bun");
    } else {
      setPm(next.packageManagers[0]);
    }
  }

  function resetAll() {
    setCategory("all");
    selectStack("mern");
    setProjectName("my-app");
    setRunner("bunx");
    setInstall(true);
    setGit(true);
    setExplicitFlags(false);
  }

  const nameValid = PROJECT_NAME_RE.test(projectName.trim());

  const result = useMemo(
    () =>
      validateAndBuildCommand({
        stack: spec.id,
        name: nameValid ? projectName.trim() : spec.defaultFolder,
        language,
        runtime,
        pm: spec.packageManagers.length > 0 ? pm : undefined,
        runner,
        install,
        git,
        explicitFlags,
      }),
    [spec, nameValid, projectName, language, runtime, pm, runner, install, git, explicitFlags],
  );

  // Keep URL query params in sync without spamming browser history.
  useEffect(() => {
    if (!result.ok) return;
    const url = new URL(result.shareUrl);
    router.replace(`/builder${url.search}`, { scroll: false });
  }, [result, router]);

  const filteredStacks = useMemo(
    () => (category === "all" ? CLI_STACKS : CLI_STACKS.filter((s) => s.category === category)),
    [category],
  );

  async function copyText(
    text: string,
    setter: (v: boolean) => void,
    btn?: HTMLButtonElement | null,
  ) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setter(true);
    btn?.blur();
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setCopiedCmd(false);
      setCopiedUrl(false);
      setCopiedAgent(false);
    }, 1600);
  }

  const shareUrl = result.ok ? result.shareUrl : `${SITE_URL}/builder?stack=${spec.id}`;
  const agentApiUrl = `${SITE_URL}/api/command?stack=${spec.id}&name=${
    nameValid ? projectName.trim() : spec.defaultFolder
  }${spec.packageManagers.length > 0 && pm ? `&pm=${pm}` : ""}${
    spec.languages.length > 1 ? `&language=${language}` : ""
  }${spec.runtimes.length > 1 ? `&runtime=${runtime}` : ""}${!install ? "&install=false" : ""}${
    !git ? "&git=false" : ""
  }`;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:items-start">
      {/* Left: Configurator */}
      <div className="min-w-0 space-y-7">
        {/* Preset Selector */}
        <section className="rounded-2xl border border-white/10 bg-[#0c0c0f]/90 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-volt-400">
                01 / Choose stack preset
              </p>
              <p className="mt-1 text-sm text-zinc-400">
                All 14 presets match the published CLI 1:1 — no broken combos.
              </p>
            </div>
            <button
              type="button"
              onClick={resetAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 font-mono text-xs text-zinc-400 transition-colors hover:border-white/25 hover:text-zinc-200"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
          </div>

          <div className="mt-4 flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => {
              const count =
                cat.id === "all"
                  ? CLI_STACKS.length
                  : CLI_STACKS.filter((s) => s.category === cat.id).length;
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`rounded-full border px-3 py-1 font-mono text-xs transition-all ${
                    active
                      ? "border-volt-400/60 bg-volt-400/15 text-volt-300"
                      : "border-white/10 bg-white/[0.02] text-zinc-500 hover:border-white/25 hover:text-zinc-300"
                  }`}
                >
                  {cat.label} <span className="opacity-60">{count}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {filteredStacks.map((s) => {
              const selected = s.id === spec.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => selectStack(s.id)}
                  className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition-all ${
                    selected
                      ? "border-volt-400/60 bg-volt-400/[0.08] shadow-[0_0_24px_rgba(190,242,100,0.08)]"
                      : "border-white/10 bg-white/[0.02] hover:border-white/25 hover:bg-white/[0.04]"
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-2 font-display text-sm font-semibold ${
                        selected ? "text-volt-300" : "text-zinc-100"
                      }`}
                    >
                      <TechLogo tech={s.backend} className="h-4 w-4 shrink-0" />
                      {s.label}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
                        s.fullAuth
                          ? "border border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
                          : "border border-white/10 bg-white/[0.04] text-zinc-500"
                      }`}
                    >
                      {s.fullAuth ? "auth" : "starter"}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-zinc-500">{s.id}</p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Project Name & Runner */}
        <section className="rounded-2xl border border-white/10 bg-[#0c0c0f]/90 p-5 sm:p-6">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-volt-400">
            02 / Project &amp; runner
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_auto]">
            <div>
              <label
                htmlFor="builder-project-name"
                className="block font-mono text-xs text-zinc-400"
              >
                Project directory name
              </label>
              <input
                id="builder-project-name"
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value.toLowerCase())}
                placeholder={spec.defaultFolder}
                spellCheck={false}
                className={`mt-1.5 w-full rounded-xl border bg-black/60 px-3.5 py-2.5 font-mono text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:ring-2 ${
                  nameValid
                    ? "border-white/10 focus:border-volt-400/50 focus:ring-volt-400/20"
                    : "border-rose-400/60 focus:border-rose-400 focus:ring-rose-400/20"
                }`}
              />
              {!nameValid && (
                <p className="mt-1.5 font-mono text-[11px] text-rose-300">
                  Use lowercase letters, numbers, hyphens, or underscores (preview falls back to{" "}
                  <code>{spec.defaultFolder}</code>).
                </p>
              )}
            </div>

            <div>
              <span className="block font-mono text-xs text-zinc-400">Runner</span>
              <div className="mt-1.5 inline-flex rounded-xl border border-white/10 bg-black/60 p-1">
                {(["bunx", "npx"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRunner(r)}
                    className={`rounded-lg px-4 py-1.5 font-mono text-xs transition-all ${
                      runner === r
                        ? "bg-volt-400 font-semibold text-zinc-950"
                        : "text-zinc-400 hover:text-zinc-100"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 font-mono text-[10px] text-zinc-600">
                {runner === "bunx" ? "Bun >= 1.2" : "Node >= 22.12"}
              </p>
            </div>
          </div>
        </section>

        {/* Language, Runtime, Package Manager */}
        <section className="rounded-2xl border border-white/10 bg-[#0c0c0f]/90 p-5 sm:p-6">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-volt-400">
            03 / Options &amp; flags
          </p>

          <div className="mt-5 space-y-5">
            {/* Language */}
            <div>
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs text-zinc-400">Language (--language)</span>
                {spec.languages.length === 1 && (
                  <span className="font-mono text-[11px] text-zinc-600">
                    auto-set for {spec.id}
                  </span>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {ALL_LANGS.filter((l) => spec.languages.includes(l) || ["typescript", "javascript"].includes(l)).map(
                  (l) => {
                    const supported = spec.languages.includes(l);
                    const active = language === l;
                    return (
                      <button
                        key={l}
                        type="button"
                        disabled={!supported}
                        onClick={() => setLanguage(l)}
                        title={
                          supported
                            ? `Use ${l}`
                            : `${spec.id} only supports ${spec.languages.join(", ")}`
                        }
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-xs transition-all ${
                          active
                            ? "border-volt-400/60 bg-volt-400/15 text-volt-300"
                            : supported
                              ? "border-white/10 bg-white/[0.02] text-zinc-300 hover:border-white/25"
                              : "cursor-not-allowed border-white/5 bg-white/[0.01] text-zinc-700 line-through"
                        }`}
                      >
                        <TechLogo tech={l} className="h-3.5 w-3.5 shrink-0" />
                        <span>{l}</span>
                      </button>
                    );
                  },
                )}
              </div>
            </div>

            {/* Runtime */}
            <div>
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs text-zinc-400">Runtime (--runtime)</span>
                {spec.runtimes.length === 1 && (
                  <span className="font-mono text-[11px] text-zinc-600">
                    auto-set for {spec.id}
                  </span>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {ALL_RUNTIMES.filter((r) => spec.runtimes.includes(r) || ["bun", "node"].includes(r)).map(
                  (r) => {
                    const supported = spec.runtimes.includes(r);
                    const active = runtime === r;
                    return (
                      <button
                        key={r}
                        type="button"
                        disabled={!supported}
                        onClick={() => {
                          setRuntime(r);
                          if (r === "bun" && spec.packageManagers.includes("bun")) setPm("bun");
                        }}
                        title={
                          supported
                            ? `Use ${r} runtime`
                            : `${spec.id} only supports ${spec.runtimes.join(", ")}`
                        }
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-xs transition-all ${
                          active
                            ? "border-volt-400/60 bg-volt-400/15 text-volt-300"
                            : supported
                              ? "border-white/10 bg-white/[0.02] text-zinc-300 hover:border-white/25"
                              : "cursor-not-allowed border-white/5 bg-white/[0.01] text-zinc-700 line-through"
                        }`}
                      >
                        <TechLogo tech={r} className="h-3.5 w-3.5 shrink-0" />
                        <span>{r}</span>
                      </button>
                    );
                  },
                )}
              </div>
            </div>

            {/* Package manager */}
            <div>
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs text-zinc-400">Package manager (--pm)</span>
                {spec.packageManagers.length === 0 && (
                  <span className="font-mono text-[11px] text-zinc-600">
                    not applicable (uses go mod + npm client)
                  </span>
                )}
                {spec.packageManagers.length === 1 && (
                  <span className="font-mono text-[11px] text-zinc-600">
                    {spec.packageManagers[0]}-only stack
                  </span>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {ALL_PMS.map((p) => {
                  const supported = spec.packageManagers.includes(p);
                  const active = supported && pm === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      disabled={!supported}
                      onClick={() => setPm(p)}
                      title={
                        supported
                          ? `Use ${p}`
                          : spec.packageManagers.length === 0
                            ? `${spec.id} does not accept --pm`
                            : `${spec.id} only supports ${spec.packageManagers.join(", ")}`
                      }
                      className={`rounded-lg border px-3 py-1.5 font-mono text-xs transition-all ${
                        active
                          ? "border-volt-400/60 bg-volt-400/15 text-volt-300"
                          : supported
                            ? "border-white/10 bg-white/[0.02] text-zinc-300 hover:border-white/25"
                            : "cursor-not-allowed border-white/5 bg-white/[0.01] text-zinc-700 line-through"
                      }`}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Boolean flags */}
            <div className="grid gap-2.5 border-t border-white/10 pt-4 sm:grid-cols-3">
              <ToggleTile
                checked={install}
                onChange={setInstall}
                title="Install deps"
                subtitle={install ? "runs install" : "adds --no-install"}
              />
              <ToggleTile
                checked={git}
                onChange={setGit}
                title="Init git repo"
                subtitle={git ? "runs git init" : "adds --no-git"}
              />
              <ToggleTile
                checked={explicitFlags}
                onChange={setExplicitFlags}
                title="Explicit flags"
                subtitle={explicitFlags ? "prints all flags" : "minimal command"}
              />
            </div>
          </div>
        </section>
      </div>

      {/* Right: Sticky Live Output */}
      <aside className="min-w-0 space-y-5 lg:sticky lg:top-24">
        <div className="rounded-2xl border border-volt-400/25 bg-[#0c0c0f] p-5 shadow-[0_0_60px_rgba(190,242,100,0.08)] sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-volt-400">
                Your stack
              </p>
              <h2 className="mt-1 font-display text-2xl font-semibold text-zinc-50">
                {spec.label}
              </h2>
            </div>
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono text-[11px] text-zinc-400">
              {spec.fileCount} files
            </span>
          </div>

          <p className="mt-2 text-sm leading-relaxed text-zinc-400">{spec.description}</p>

          <div className="mt-4">
            <TechCombo
              frontend={spec.frontend}
              backend={spec.backend}
              database={spec.database}
            />
          </div>

          {/* Generated CLI Command */}
          <div className="mt-5 overflow-hidden rounded-xl border border-white/10 bg-black/70">
            <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2">
              <span className="flex items-center gap-1.5 font-mono text-[11px] text-zinc-500">
                <Terminal className="h-3.5 w-3.5 text-volt-400" /> one-line command
              </span>
              <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-600">
                zero prompts
              </span>
            </div>
            <pre className="whitespace-pre-wrap break-words px-4 py-3.5 font-mono text-[13px] leading-relaxed text-volt-300 selection:bg-volt-400/25 selection:text-volt-300">
              <code>{result.ok ? result.command : ""}</code>
            </pre>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={(e) => result.ok && copyText(result.command, setCopiedCmd, e.currentTarget)}
              className="btn-shine inline-flex items-center justify-center gap-2 rounded-xl bg-volt-400 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-all hover:shadow-[0_0_24px_rgba(190,242,100,0.35)]"
            >
              {copiedCmd ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copiedCmd ? "Copied!" : "Copy command"}
            </button>
            <button
              type="button"
              onClick={(e) => copyText(shareUrl, setCopiedUrl, e.currentTarget)}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-sm font-medium text-zinc-200 transition-colors hover:border-volt-400/40 hover:text-volt-300"
            >
              {copiedUrl ? <Check className="h-4 w-4 text-volt-400" /> : <Link2 className="h-4 w-4" />}
              {copiedUrl ? "Link copied!" : "Share URL"}
            </button>
          </div>

          {/* Auth & Highlights */}
          <div className="mt-5 flex flex-wrap gap-1.5">
            {spec.highlights.map((h) => (
              <span
                key={h}
                className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-0.5 font-mono text-[11px] text-zinc-400"
              >
                {h}
              </span>
            ))}
          </div>

          {/* Ports & Prerequisites */}
          <div className="mt-5 space-y-3 border-t border-white/10 pt-4 text-xs">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                Ports &amp; docs
              </p>
              <p className="mt-1 font-mono text-zinc-300">
                {spec.ports.join(" · ")}
                {spec.docsPath ? ` · docs ${spec.docsPath}` : ""}
              </p>
            </div>
            <div>
              <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" /> Prerequisites
              </p>
              <ul className="mt-1.5 space-y-1 font-mono text-zinc-400">
                {spec.requirements.map((req) => (
                  <li key={req.tool}>
                    <span className="text-zinc-200">{req.tool}</span> &gt;= {req.minVersion}
                  </li>
                ))}
              </ul>
            </div>
            {spec.optionalWarnings && spec.optionalWarnings.length > 0 && (
              <div className="flex gap-2 rounded-lg border border-amber-400/20 bg-amber-400/[0.05] p-2.5 text-amber-200/90">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                <span>{spec.optionalWarnings[0]}</span>
              </div>
            )}
          </div>
        </div>

        {/* AI Agent card */}
        <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-cyan-300">
              <Bot className="h-4 w-4" /> For AI Agents
            </span>
            <Link
              href="/docs#agents"
              className="font-mono text-[11px] text-zinc-500 hover:text-volt-300"
            >
              API docs →
            </Link>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            Connect via remote MCP (Claude, Antigravity, Codex, OpenCode, Cursor) or fetch JSON directly:
          </p>
          <div className="mt-3">
            <ConnectMcpButton label="Connect MCP" align="right" />
          </div>
          <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-white/10 bg-black/60 px-3 py-2">
            <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-zinc-300">
              {agentApiUrl}
            </code>
            <button
              type="button"
              onClick={(e) => copyText(agentApiUrl, setCopiedAgent, e.currentTarget)}
              aria-label="Copy agent API URL"
              className="shrink-0 text-zinc-400 transition-colors hover:text-volt-300"
            >
              {copiedAgent ? (
                <Check className="h-3.5 w-3.5 text-volt-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}

function ToggleTile({
  checked,
  onChange,
  title,
  subtitle,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  title: string;
  subtitle: string;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      aria-pressed={checked}
      className={`flex flex-col items-start rounded-xl border px-3.5 py-2.5 text-left transition-all ${
        checked
          ? "border-volt-400/40 bg-volt-400/[0.06]"
          : "border-white/10 bg-white/[0.02] hover:border-white/20"
      }`}
    >
      <span className="flex w-full items-center justify-between text-xs font-medium text-zinc-100">
        {title}
        <span
          className={`h-2 w-2 rounded-full ${checked ? "bg-volt-400" : "bg-zinc-600"}`}
          aria-hidden
        />
      </span>
      <span className="mt-0.5 font-mono text-[11px] text-zinc-500">{subtitle}</span>
    </button>
  );
}
