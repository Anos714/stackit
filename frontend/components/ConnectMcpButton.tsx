"use client";

import { Check, ChevronDown, Copy, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { SITE_URL } from "../lib/cli-catalog";
import {
  AntigravityMark,
  ClaudeMark,
  CodexMark,
  CursorMark,
  OpenCodeMark,
} from "./AgentIcons";

const MCP_URL = `${SITE_URL}/api/mcp`;

type ClientId = "claude" | "antigravity" | "codex" | "opencode" | "cursor";

const CLIENTS: {
  id: ClientId;
  name: string;
  hint: string;
  snippet: string;
  renderIcon: (cls?: string) => React.ReactNode;
}[] = [
  {
    id: "claude",
    name: "Claude",
    hint: "Claude Code CLI",
    snippet: `claude mcp add --transport http stackit ${MCP_URL}`,
    renderIcon: (cls) => <ClaudeMark className={cls} />,
  },
  {
    id: "antigravity",
    name: "Antigravity",
    hint: "mcp_config.json",
    snippet: JSON.stringify(
      { mcpServers: { stackit: { serverUrl: MCP_URL } } },
      null,
      2,
    ),
    renderIcon: (cls) => <AntigravityMark className={cls} />,
  },
  {
    id: "codex",
    name: "Codex",
    hint: "Codex CLI (~/.codex/config.toml)",
    snippet: `[mcp_servers.stackit]\nurl = "${MCP_URL}"`,
    renderIcon: (cls) => <CodexMark className={cls} />,
  },
  {
    id: "opencode",
    name: "OpenCode",
    hint: "opencode.json",
    snippet: JSON.stringify(
      { mcp: { stackit: { type: "remote", url: MCP_URL } } },
      null,
      2,
    ),
    renderIcon: (cls) => <OpenCodeMark className={cls} />,
  },
  {
    id: "cursor",
    name: "Cursor",
    hint: ".cursor/mcp.json",
    snippet: JSON.stringify(
      { mcpServers: { stackit: { url: MCP_URL } } },
      null,
      2,
    ),
    renderIcon: (cls) => <CursorMark className={cls} />,
  },
];

export function ConnectMcpButton({
  label = "Connect stackit MCP",
  align = "center",
}: {
  label?: string;
  align?: "left" | "center" | "right";
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<ClientId>("claude");
  const [copied, setCopied] = useState<"snippet" | "url" | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const current = CLIENTS.find((c) => c.id === active) ?? CLIENTS[0];

  async function copy(text: string, kind: "snippet" | "url") {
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
    setCopied(kind);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopied(null), 1600);
  }

  const alignCls =
    align === "left"
      ? "left-0"
      : align === "right"
        ? "right-0"
        : "left-1/2 -translate-x-1/2";

  return (
    <div ref={rootRef} className="relative inline-block">
      {/* Overlapping-logo pill matching reference screenshot */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="group inline-flex h-11 items-center gap-2.5 rounded-full border border-blue-400/50 bg-[#0b0d14]/95 pl-2 pr-3.5 text-sm font-medium text-blue-300 shadow-[0_0_24px_rgba(96,165,250,0.14)] backdrop-blur transition-all hover:border-blue-300/80 hover:bg-[#101420] hover:text-blue-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
      >
        <span className="flex items-center -space-x-2" aria-hidden="true">
          <span className="rounded-full ring-2 ring-[#0b0d14]">
            <ClaudeMark className="h-6 w-6" />
          </span>
          <span className="rounded-full ring-2 ring-[#0b0d14]">
            <AntigravityMark className="h-6 w-6" />
          </span>
          <span className="rounded-full ring-2 ring-[#0b0d14]">
            <CodexMark className="h-6 w-6" />
          </span>
          <span className="rounded-full ring-2 ring-[#0b0d14]">
            <OpenCodeMark className="h-6 w-6" />
          </span>
        </span>
        <span className="whitespace-nowrap">{label}</span>
        <ChevronDown
          className={`h-4 w-4 text-blue-300/80 transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Connect stackit MCP server"
          className={`absolute top-full z-50 mt-2.5 w-[min(92vw,420px)] rounded-2xl border border-white/15 bg-[#0c0d12]/98 p-4 text-left shadow-[0_28px_80px_rgba(0,0,0,0.75)] backdrop-blur-xl ${alignCls}`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div>
              <p className="text-sm font-semibold text-zinc-100">Connect stackit MCP</p>
              <p className="font-mono text-[11px] text-zinc-500">
                4 tools · 2 resources · 1 prompt
              </p>
            </div>
            <button
              type="button"
              onClick={() => copy(MCP_URL, "url")}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono text-[11px] text-zinc-300 transition-colors hover:border-volt-400/40 hover:text-volt-300"
            >
              {copied === "url" ? (
                <Check className="h-3 w-3 text-volt-400" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              {copied === "url" ? "Copied URL" : "Copy URL"}
            </button>
          </div>

          {/* Client selector tabs */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {CLIENTS.map((c) => {
              const selected = c.id === active;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActive(c.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-all ${
                    selected
                      ? "border-volt-400/60 bg-volt-400/15 text-volt-300"
                      : "border-white/10 bg-white/[0.02] text-zinc-400 hover:border-white/25 hover:text-zinc-200"
                  }`}
                >
                  {c.renderIcon("h-4 w-4 shrink-0")}
                  <span>{c.name}</span>
                </button>
              );
            })}
          </div>

          {/* Snippet box */}
          <div className="mt-3 overflow-hidden rounded-xl border border-white/10 bg-black/70">
            <div className="flex items-center justify-between border-b border-white/10 px-3 py-1.5">
              <span className="font-mono text-[11px] text-zinc-500">{current.hint}</span>
              <button
                type="button"
                onClick={() => copy(current.snippet, "snippet")}
                className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-400 transition-colors hover:text-volt-300"
              >
                {copied === "snippet" ? (
                  <>
                    <Check className="h-3 w-3 text-volt-400" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" /> Copy
                  </>
                )}
              </button>
            </div>
            <pre className="overflow-x-auto whitespace-pre-wrap break-all px-3 py-2.5 font-mono text-[11.5px] leading-relaxed text-volt-300">
              <code>{current.snippet}</code>
            </pre>
          </div>

          <div className="mt-3 flex items-center justify-between text-[11px] text-zinc-500">
            <span className="font-mono">{MCP_URL.replace("https://", "")}</span>
            <Link
              href="/docs#agents"
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1 text-zinc-400 transition-colors hover:text-volt-300"
            >
              Docs <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
