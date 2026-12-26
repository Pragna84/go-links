"use client";

import { useState } from "react";
import { Check, Globe, Copy, Keyboard, X } from "lucide-react";

interface QuickAccessModalProps {
  open: boolean;
  onClose: () => void;
  activeSlug?: string;
}

export function QuickAccessModal({
  open,
  onClose,
  activeSlug,
}: QuickAccessModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const origin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const siteSearchUrl = `${origin}/go/%s`;

  function copyUrl() {
    navigator.clipboard.writeText(siteSearchUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Globe className="h-5 w-5 text-indigo-600" />
            <h2 className="text-lg font-semibold text-slate-900">
              Quick Access Setup
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 text-sm text-slate-600">
          <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-4">
            <div className="flex items-center gap-2 font-medium text-indigo-950 mb-1">
              <Keyboard className="h-4 w-4 text-indigo-600" />
              Option 1: Built-in Web Launcher (Always Ready)
            </div>
            <p className="text-xs text-indigo-900/80">
              Press <kbd className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] border border-indigo-200">Ctrl + K</kbd> (or{" "}
              <kbd className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] border border-indigo-200">Cmd + K</kbd> on Mac) anywhere on this site to search by alias or meaning and jump straight to any authorized link.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 p-4 space-y-2">
            <div className="font-medium text-slate-900">
              Option 2: Chrome / Edge Address Bar Shortcut
            </div>
            <ol className="list-decimal pl-4 space-y-1.5 text-xs text-slate-600">
              <li>
                Open Chrome Settings → <strong>Search engine</strong> →{" "}
                <strong>Manage search engines and site search</strong>.
              </li>
              <li>
                Under <strong>Site search</strong>, click <strong>Add</strong>:
                <ul className="mt-1 space-y-1 pl-2 font-mono text-[11px] text-slate-800">
                  <li>Name: <strong>Go Links</strong></li>
                  <li>Shortcut: <strong>go</strong></li>
                </ul>
              </li>
              <li>
                Paste this URL with <code className="font-mono">%s</code>:
                <div className="mt-1.5 flex items-center gap-2">
                  <code className="flex-1 rounded-lg bg-slate-100 px-2.5 py-1.5 font-mono text-xs text-slate-900 break-all">
                    {siteSearchUrl}
                  </code>
                  <button
                    type="button"
                    onClick={copyUrl}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" /> Copy
                      </>
                    )}
                  </button>
                </div>
              </li>
              <li>
                Now type <code className="rounded bg-slate-100 px-1 font-mono">go</code> +{" "}
                <kbd className="rounded border px-1 text-[10px]">Space</kbd> +{" "}
                <code className="rounded bg-slate-100 px-1 font-mono">notes</code>{" "}
                {activeSlug ? (
                  <>
                    (uses your active namespace{" "}
                    <code className="font-mono">{activeSlug}</code>, or type{" "}
                    <code className="font-mono">go {activeSlug}/notes</code>).
                  </>
                ) : (
                  <>in your Chrome address bar!</>
                )}
              </li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
