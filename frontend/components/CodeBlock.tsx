"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export function CodeBlock({
  code,
  lang = "bash",
  title,
  compact = false,
}: {
  code: string;
  lang?: string;
  title?: string;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    function clearIfInside() {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && rootRef.current?.contains(sel.anchorNode)) {
        sel.removeAllRanges();
      }
      if (rootRef.current?.contains(document.activeElement)) {
        (document.activeElement as HTMLElement)?.blur();
      }
    }

    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current || rootRef.current.contains(event.target as Node)) return;
      clearIfInside();
      setCopied(false);
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        clearIfInside();
        setCopied(false);
      }
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  async function copy(event: React.MouseEvent<HTMLButtonElement>) {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = code;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopied(true);
    // Avoid leaving a sticky hover/focus state after pointer clicks.
    if (event.detail > 0) event.currentTarget.blur();
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopied(false), 1600);
  }

  return (
    <div
      ref={rootRef}
      className="group relative overflow-hidden rounded-xl border border-white/10 bg-black/60 selection:bg-volt-400/25 selection:text-volt-300"
    >
      {title && (
        <div className="flex select-none items-center gap-2 border-b border-white/10 px-4 py-2.5">
          <span className="flex gap-1.5" aria-hidden>
            <i className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
            <i className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
            <i className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
          </span>
          <span className="ml-1 font-mono text-xs text-zinc-500">{title}</span>
          <span className="ml-auto hidden font-mono text-[10px] uppercase tracking-widest text-zinc-600 sm:block">
            {lang}
          </span>
        </div>
      )}
      <pre
        className={`overflow-x-auto font-mono text-[13px] leading-relaxed text-zinc-200 ${
          compact ? "px-4 py-3 pr-12" : "px-4 py-4 pr-14 sm:px-5"
        }`}
      >
        <code>{code}</code>
      </pre>
      <button
        type="button"
        onClick={copy}
        aria-label={copied ? "Copied to clipboard" : "Copy to clipboard"}
        className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-zinc-400 opacity-100 backdrop-blur transition-all hover:border-volt-400/40 hover:text-volt-300 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-400/60 sm:opacity-0 sm:group-hover:opacity-100"
      >
        {copied ? <Check className="h-4 w-4 text-volt-400" /> : <Copy className="h-4 w-4" />}
      </button>
    </div>
  );
}
