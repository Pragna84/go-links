"use client";

import { useEffect, useMemo, useState } from "react";
import { Command, ExternalLink, Search, Sparkles, X } from "lucide-react";
import type { LinkItem, SearchResultItem } from "./types";

interface CommandLauncherProps {
  open: boolean;
  onClose: () => void;
  fallbackLinks: LinkItem[];
}

export function CommandLauncher({
  open,
  onClose,
  fallbackLinks,
}: CommandLauncherProps) {
  if (!open) return null;
  return (
    <CommandLauncherDialog onClose={onClose} fallbackLinks={fallbackLinks} />
  );
}

function CommandLauncherDialog({
  onClose,
  fallbackLinks,
}: {
  onClose: () => void;
  fallbackLinks: LinkItem[];
}) {
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"hybrid" | "keyword">("hybrid");
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const trimmed = query.trim();

  useEffect(() => {
    if (!trimmed) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(trimmed)}&mode=${mode}&limit=10`
        );
        if (!cancelled && res.ok) {
          const data = (await res.json()) as { results?: SearchResultItem[] };
          setResults(data.results ?? []);
          setSelectedIndex(0);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [trimmed, mode]);

  const items: Array<SearchResultItem | LinkItem> = useMemo(() => {
    if (trimmed.length > 0) return results;
    return fallbackLinks.slice(0, 8);
  }, [trimmed, results, fallbackLinks]);

  function openLink(item: LinkItem) {
    window.open(
      `/go/${encodeURIComponent(item.namespaceSlug)}/${encodeURIComponent(item.alias)}`,
      "_blank",
      "noopener,noreferrer"
    );
    onClose();
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) =>
        items.length === 0 ? 0 : (prev + 1) % items.length
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) =>
        items.length === 0 ? 0 : (prev - 1 + items.length) % items.length
      );
    } else if (e.key === "Enter" && items[selectedIndex]) {
      e.preventDefault();
      openLink(items[selectedIndex]);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 pt-20 px-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
          <Search className="h-5 w-5 text-slate-400 shrink-0" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => {
              const next = e.target.value;
              setQuery(next);
              if (!next.trim()) {
                setResults([]);
                setLoading(false);
                setSelectedIndex(0);
              }
            }}
            placeholder="Type an alias (e.g. notes) or ask by meaning..."
            className="w-full text-sm text-slate-900 placeholder:text-slate-400 outline-none"
          />
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setMode("hybrid")}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium ${
                mode === "hybrid"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600"
              }`}
            >
              <Sparkles className="h-3 w-3" /> Hybrid
            </button>
            <button
              type="button"
              onClick={() => setMode("keyword")}
              className={`rounded-md px-2 py-1 text-[11px] font-medium ${
                mode === "keyword"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600"
              }`}
            >
              Keyword
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-2">
          {loading && (
            <div className="px-3 py-6 text-center text-xs text-slate-500">
              Searching authorized namespaces...
            </div>
          )}

          {!loading && items.length === 0 && (
            <div className="px-3 py-8 text-center text-sm text-slate-500">
              {trimmed
                ? "No authorized matches found."
                : "No links yet. Create one in your workspace!"}
            </div>
          )}

          {!loading &&
            items.map((item, idx) => {
              const active = idx === selectedIndex;
              const reasons =
                "matchReasons" in item ? item.matchReasons : undefined;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => openLink(item)}
                  className={`w-full text-left rounded-xl px-3 py-2.5 flex items-start justify-between gap-3 transition ${
                    active ? "bg-indigo-50" : "hover:bg-slate-50"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-indigo-700 bg-indigo-100/80 px-2 py-0.5 rounded">
                        go/{item.namespaceSlug}/{item.alias}
                      </span>
                      <span className="text-sm font-medium text-slate-900 truncate">
                        {item.title}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 truncate">
                      {item.destinationUrl}
                    </p>
                    {reasons && reasons.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {reasons.map((r) => (
                          <span
                            key={r}
                            className="rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700"
                          >
                            {r}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <ExternalLink className="h-4 w-4 text-slate-400 shrink-0 mt-1" />
                </button>
              );
            })}
        </div>

        <div className="border-t border-slate-100 bg-slate-50 px-4 py-2 flex items-center justify-between text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <Command className="h-3.5 w-3.5" /> Press ↑ ↓ to select, Enter to open
            via 302 redirect
          </span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  );
}
