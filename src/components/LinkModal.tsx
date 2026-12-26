"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, ExternalLink, Sparkles, X } from "lucide-react";
import type { DuplicateSuggestion, LinkItem } from "./types";

interface LinkModalProps {
  open: boolean;
  onClose: () => void;
  namespaceId: string;
  namespaceName: string;
  editingLink: LinkItem | null;
  onSaved: () => void;
}

export function LinkModal(props: LinkModalProps) {
  if (!props.open) return null;
  return (
    <LinkModalDialog
      key={props.editingLink?.id ?? "new"}
      onClose={props.onClose}
      namespaceId={props.namespaceId}
      namespaceName={props.namespaceName}
      editingLink={props.editingLink}
      onSaved={props.onSaved}
    />
  );
}

function LinkModalDialog({
  onClose,
  namespaceId,
  namespaceName,
  editingLink,
  onSaved,
}: Omit<LinkModalProps, "open">) {
  const [alias, setAlias] = useState(editingLink?.alias ?? "");
  const [title, setTitle] = useState(editingLink?.title ?? "");
  const [destinationUrl, setDestinationUrl] = useState(
    editingLink?.destinationUrl ?? ""
  );
  const [description, setDescription] = useState(
    editingLink?.description ?? ""
  );
  const [tagsText, setTagsText] = useState(
    editingLink ? editingLink.tags.join(", ") : ""
  );
  const [suggestedTags, setSuggestedTags] = useState<string[]>([]);
  const [duplicates, setDuplicates] = useState<DuplicateSuggestion[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/tags/suggest")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { suggestions?: string[] } | null) => {
        if (!cancelled && data?.suggestions) setSuggestedTags(data.suggestions);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const cleanUrl = destinationUrl.trim();
  const cleanTitle = title.trim();
  const shouldCheckDuplicates =
    !editingLink && (cleanUrl.length > 0 || cleanTitle.length >= 3);

  useEffect(() => {
    if (!shouldCheckDuplicates) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/links/suggest-duplicates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            destinationUrl: cleanUrl,
            title: cleanTitle,
            description: description.trim(),
          }),
        });
        if (!cancelled && res.ok) {
          const data = (await res.json()) as {
            suggestions?: DuplicateSuggestion[];
          };
          setDuplicates(data.suggestions ?? []);
        }
      } catch {
        // Ignore transient suggestion error
      }
    }, 450);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [shouldCheckDuplicates, cleanUrl, cleanTitle, description]);

  const visibleDuplicates = shouldCheckDuplicates ? duplicates : [];

  function addSuggestedTag(tag: string) {
    const existing = tagsText
      .split(",")
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    if (!existing.includes(tag.toLowerCase())) {
      setTagsText([...existing, tag].join(", "));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);

    const tags = tagsText
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    try {
      const res = await fetch(
        editingLink ? `/api/links/${editingLink.id}` : "/api/links",
        {
          method: editingLink ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            editingLink
              ? { alias, title, destinationUrl, description, tags }
              : { namespaceId, alias, title, destinationUrl, description, tags }
          ),
        }
      );

      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Could not save short link.");
        return;
      }

      onSaved();
      onClose();
    } catch {
      setError("Network error while saving link.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {editingLink ? "Edit Short Link" : "Create Short Link"}
            </h2>
            <p className="text-xs text-slate-500">
              Namespace: <strong>{namespaceName}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Alias
              </label>
              <div className="flex items-center rounded-lg border border-slate-300 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20">
                <span className="pl-3 pr-1 font-mono text-xs text-slate-400">
                  go/
                </span>
                <input
                  type="text"
                  required
                  value={alias}
                  onChange={(e) => setAlias(e.target.value)}
                  placeholder="github"
                  className="w-full py-2 pr-3 font-mono text-sm text-slate-900 outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Coding Club Repo"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Destination URL (http:// or https:// only)
            </label>
            <input
              type="url"
              required
              value={destinationUrl}
              onChange={(e) => setDestinationUrl(e.target.value)}
              placeholder="https://github.com/my-club"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          {visibleDuplicates.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                Possible existing matches found — avoid creating a duplicate?
              </div>
              <div className="space-y-1.5">
                {visibleDuplicates.slice(0, 3).map((dup) => (
                  <div
                    key={dup.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-white/90 px-2.5 py-1.5 text-xs border border-amber-200/70"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-indigo-700">
                        go/{dup.namespaceSlug}/{dup.alias}
                      </span>{" "}
                      <span className="text-slate-700">{dup.title}</span>
                      <div className="text-[10px] text-amber-800 truncate">
                        {dup.matchReasons.join(" • ")}
                      </div>
                    </div>
                    <a
                      href={`/go/${encodeURIComponent(dup.namespaceSlug)}/${encodeURIComponent(dup.alias)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-indigo-600 hover:underline shrink-0"
                    >
                      Open <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Description (helps AI semantic search)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Where students find onboarding guides and club repositories"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Tags (comma-separated)
            </label>
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="onboarding, docs, club"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
            {suggestedTags.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                  <Sparkles className="h-3 w-3 text-indigo-500" /> Suggested:
                </span>
                {suggestedTags.slice(0, 8).map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => addSuggestedTag(tag)}
                    className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                  >
                    + {tag}
                  </button>
                ))}
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {saving ? "Saving..." : editingLink ? "Save Changes" : "Create Link"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
