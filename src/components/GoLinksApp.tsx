"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  Globe,
  Command,
  Copy,
  ExternalLink,
  FolderHeart,
  Link2,
  LogOut,
  Pencil,
  Plus,
  Search,
  Share2,
  Shield,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { AuthScreen } from "./AuthScreen";
import { CommandLauncher } from "./CommandLauncher";
import { LinkModal } from "./LinkModal";
import { QuickAccessModal } from "./QuickAccessModal";
import type {
  AuthUser,
  CollectionItem,
  LinkItem,
  NamespaceItem,
  NamespaceMemberItem,
  SearchResultItem,
  ShareItem,
} from "./types";

type TabId = "links" | "namespaces" | "collections";

export function GoLinksApp() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [booting, setBooting] = useState(true);

  const [namespaces, setNamespaces] = useState<NamespaceItem[]>([]);
  const [activeNamespace, setActiveNamespace] = useState<NamespaceItem | null>(
    null
  );
  const [allLinks, setAllLinks] = useState<LinkItem[]>([]);
  const [members, setMembers] = useState<NamespaceMemberItem[]>([]);
  const [collections, setCollections] = useState<CollectionItem[]>([]);
  const [shares, setShares] = useState<ShareItem[]>([]);

  const [activeTab, setActiveTab] = useState<TabId>("links");
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [quickAccessOpen, setQuickAccessOpen] = useState(false);
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<LinkItem | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchMode, setSearchMode] = useState<"hybrid" | "keyword">("hybrid");
  const [searchScope, setSearchScope] = useState<"all" | "active">("all");
  const [searchResults, setSearchResults] = useState<SearchResultItem[] | null>(
    null
  );
  const [searching, setSearching] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [newNsName, setNewNsName] = useState("");
  const [newNsSlug, setNewNsSlug] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"viewer" | "editor">("viewer");
  const [nsFormMessage, setNsFormMessage] = useState<string | null>(null);

  const [newColName, setNewColName] = useState("");
  const [newColDesc, setNewColDesc] = useState("");
  const [collectionTags, setCollectionTags] = useState<Record<string, string[]>>(
    {}
  );

  function notify(message: string) {
    setToast(message);
    setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 3200);
  }

  const loadWorkspaceData = useCallback(async () => {
    const [nsRes, activeRes, linksRes, colRes, shareRes] = await Promise.all([
      fetch("/api/namespaces"),
      fetch("/api/namespaces/active"),
      fetch("/api/links"),
      fetch("/api/collections"),
      fetch("/api/shares"),
    ]);

    if (nsRes.ok) {
      const nsData = (await nsRes.json()) as { namespaces?: NamespaceItem[] };
      setNamespaces(nsData.namespaces ?? []);
    }
    if (activeRes.ok) {
      const activeData = (await activeRes.json()) as {
        activeNamespace?: NamespaceItem | null;
      };
      setActiveNamespace(activeData.activeNamespace ?? null);
    }
    if (linksRes.ok) {
      const linksData = (await linksRes.json()) as { links?: LinkItem[] };
      setAllLinks(linksData.links ?? []);
    }
    if (colRes.ok) {
      const colData = (await colRes.json()) as {
        collections?: CollectionItem[];
      };
      setCollections(colData.collections ?? []);
    }
    if (shareRes.ok) {
      const shareData = (await shareRes.json()) as { shares?: ShareItem[] };
      setShares(shareData.shares ?? []);
    }
  }, []);

  useEffect(() => {
    fetch("/api/auth/me")
      .then(async (res) => {
        if (!res.ok) return null;
        const data = (await res.json()) as { user?: AuthUser };
        return data.user ?? null;
      })
      .then(async (authUser) => {
        setUser(authUser);
        if (authUser) await loadWorkspaceData();
      })
      .finally(() => setBooting(false));
  }, [loadWorkspaceData]);

  useEffect(() => {
    if (!activeNamespace) return;
    let cancelled = false;
    fetch(`/api/namespaces/${activeNamespace.id}/members`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { members?: NamespaceMemberItem[] } | null) => {
        if (!cancelled) setMembers(data?.members ?? []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeNamespace]);

  useEffect(() => {
    if (!user) return;
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setLauncherOpen((prev) => !prev);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [user]);

  const trimmedSearch = searchQuery.trim();

  useEffect(() => {
    if (!trimmedSearch) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const params = new URLSearchParams({
          q: trimmedSearch,
          mode: searchMode,
          limit: "20",
        });
        if (searchScope === "active" && activeNamespace) {
          params.set("namespaceId", activeNamespace.id);
        }
        const res = await fetch(`/api/search?${params.toString()}`);
        if (!cancelled && res.ok) {
          const data = (await res.json()) as { results?: SearchResultItem[] };
          setSearchResults(data.results ?? []);
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 260);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [trimmedSearch, searchMode, searchScope, activeNamespace]);

  const activeNamespaceLinks = useMemo(() => {
    if (!activeNamespace) return allLinks;
    return allLinks.filter((l) => l.namespaceId === activeNamespace.id);
  }, [allLinks, activeNamespace]);

  const canEditActive =
    activeNamespace?.role === "owner" || activeNamespace?.role === "editor";

  async function switchNamespace(namespaceId: string) {
    const res = await fetch("/api/namespaces/active", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ namespaceId }),
    });
    if (res.ok) {
      const data = (await res.json()) as { activeNamespace: NamespaceItem };
      setActiveNamespace(data.activeNamespace);
      notify(`Switched namespace to ${data.activeNamespace.name}`);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setNamespaces([]);
    setActiveNamespace(null);
    setAllLinks([]);
    setCollections([]);
    setShares([]);
    setSearchQuery("");
    setSearchResults(null);
  }

  async function handleDeleteLink(link: LinkItem) {
    const res = await fetch(`/api/links/${link.id}`, { method: "DELETE" });
    if (res.ok) {
      notify(`Deleted go/${link.namespaceSlug}/${link.alias}`);
      await loadWorkspaceData();
    } else {
      const data = (await res.json()) as { error?: string };
      notify(data.error ?? "Could not delete link.");
    }
  }

  async function handleAddToCollection(collectionId: string, linkId: string) {
    if (!collectionId) return;
    const res = await fetch(`/api/collections/${collectionId}/links`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ linkId }),
    });
    const data = (await res.json()) as { error?: string };
    if (res.ok) {
      notify("Added link to collection");
      await loadWorkspaceData();
    } else {
      notify(data.error ?? "Could not add link to collection.");
    }
  }

  async function handleCreateShare(payload: {
    linkId?: string;
    collectionId?: string;
  }) {
    const res = await fetch("/api/shares", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      share?: ShareItem;
      error?: string;
    };
    if (res.ok && data.share) {
      const shareUrl = `${window.location.origin}/share/${data.share.token}`;
      await navigator.clipboard.writeText(shareUrl);
      notify("Share link created and copied to clipboard!");
      await loadWorkspaceData();
    } else {
      notify(data.error ?? "Could not create share link.");
    }
  }

  async function handleCreateNamespace(e: React.FormEvent) {
    e.preventDefault();
    setNsFormMessage(null);
    const res = await fetch("/api/namespaces", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newNsName, slug: newNsSlug }),
    });
    const data = (await res.json()) as {
      namespace?: NamespaceItem;
      error?: string;
    };
    if (!res.ok || !data.namespace) {
      setNsFormMessage(data.error ?? "Could not create namespace.");
      return;
    }
    setNewNsName("");
    setNewNsSlug("");
    await loadWorkspaceData();
    await switchNamespace(data.namespace.id);
    setNsFormMessage(`Created "${data.namespace.name}"`);
  }

  async function handleInviteMember(e: React.FormEvent) {
    e.preventDefault();
    if (!activeNamespace) return;
    setNsFormMessage(null);
    const res = await fetch(`/api/namespaces/${activeNamespace.id}/members`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setNsFormMessage(data.error ?? "Could not invite member.");
      return;
    }
    setInviteEmail("");
    setNsFormMessage(`Invited as ${inviteRole}!`);
    const membersRes = await fetch(
      `/api/namespaces/${activeNamespace.id}/members`
    );
    if (membersRes.ok) {
      const mData = (await membersRes.json()) as {
        members?: NamespaceMemberItem[];
      };
      setMembers(mData.members ?? []);
    }
  }

  async function handleCreateCollection(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/collections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newColName, description: newColDesc }),
    });
    if (res.ok) {
      setNewColName("");
      setNewColDesc("");
      notify("Collection created");
      await loadWorkspaceData();
    }
  }

  async function handleRemoveFromCollection(
    collectionId: string,
    linkId: string
  ) {
    const res = await fetch(
      `/api/collections/${collectionId}/links?linkId=${encodeURIComponent(linkId)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      notify("Removed link from collection");
      await loadWorkspaceData();
    }
  }

  async function handleSuggestCollectionTags(collectionId: string) {
    const res = await fetch(
      `/api/tags/suggest?collectionId=${encodeURIComponent(collectionId)}`
    );
    if (res.ok) {
      const data = (await res.json()) as { suggestions?: string[] };
      setCollectionTags((prev) => ({
        ...prev,
        [collectionId]: data.suggestions ?? [],
      }));
    }
  }

  async function handleRevokeShare(token: string) {
    const res = await fetch(`/api/shares/${token}`, { method: "DELETE" });
    if (res.ok) {
      notify("Share link revoked");
      await loadWorkspaceData();
    }
  }

  function copyGoUrl(link: LinkItem) {
    const url = `${window.location.origin}/go/${link.namespaceSlug}/${link.alias}`;
    navigator.clipboard.writeText(url);
    setCopiedId(link.id);
    setTimeout(() => setCopiedId(null), 1600);
  }

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
        Loading Go Links workspace...
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        onSuccess={async (loggedInUser) => {
          setUser(loggedInUser);
          await loadWorkspaceData();
        }}
      />
    );
  }

  const visibleMembers = activeNamespace ? members : [];
  const visibleSearchResults = trimmedSearch ? searchResults : null;

  const displayedLinks: Array<LinkItem | SearchResultItem> =
    visibleSearchResults !== null ? visibleSearchResults : activeNamespaceLinks;

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <Link2 className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold tracking-tight text-slate-900">
                  Go Links
                </span>
                <span className="hidden sm:inline-block rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                  {user.name}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">{user.email}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Active namespace"
              value={activeNamespace?.id ?? ""}
              onChange={(e) => switchNamespace(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-indigo-500"
            >
              {namespaces.map((ns) => (
                <option key={ns.id} value={ns.id}>
                  {ns.name} ({ns.role})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setLauncherOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <Command className="h-3.5 w-3.5 text-indigo-600" />
              Launcher
              <kbd className="rounded bg-white px-1 py-0.5 font-mono text-[10px] border border-slate-200">
                Ctrl+K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setQuickAccessOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Globe className="h-3.5 w-3.5 text-slate-500" />
              Chrome Shortcut
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              Log Out
            </button>
          </div>
        </div>

        <div className="mx-auto flex max-w-6xl items-center gap-1 px-4 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setActiveTab("links")}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold transition ${
              activeTab === "links"
                ? "border-indigo-600 text-indigo-700"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <Link2 className="h-3.5 w-3.5" /> Links & Hybrid Search
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("namespaces")}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold transition ${
              activeTab === "namespaces"
                ? "border-indigo-600 text-indigo-700"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <Users className="h-3.5 w-3.5" /> Namespaces & Roles
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("collections")}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold transition ${
              activeTab === "collections"
                ? "border-indigo-600 text-indigo-700"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <FolderHeart className="h-3.5 w-3.5" /> Collections & Shares
          </button>
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-4 right-4 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg">
          {toast}
        </div>
      )}

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        {activeTab === "links" && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      const next = e.target.value;
                      setSearchQuery(next);
                      if (!next.trim()) {
                        setSearchResults(null);
                        setSearching(false);
                      }
                    }}
                    placeholder="Search by alias, keyword, or meaning (e.g. 'where do i apply for summer jobs?')..."
                    className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center rounded-xl bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => setSearchMode("hybrid")}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${
                        searchMode === "hybrid"
                          ? "bg-white text-indigo-700 shadow-xs"
                          : "text-slate-600"
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" /> Hybrid
                    </button>
                    <button
                      type="button"
                      onClick={() => setSearchMode("keyword")}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                        searchMode === "keyword"
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600"
                      }`}
                    >
                      Keyword-Only
                    </button>
                  </div>

                  {searchQuery.trim().length > 0 && (
                    <select
                      aria-label="Search scope"
                      value={searchScope}
                      onChange={(e) =>
                        setSearchScope(e.target.value as "all" | "active")
                      }
                      className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
                    >
                      <option value="all">All Accessible Namespaces</option>
                      <option value="active">
                        Only {activeNamespace?.name ?? "Active"}
                      </option>
                    </select>
                  )}

                  {canEditActive && activeNamespace && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingLink(null);
                        setLinkModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      <Plus className="h-4 w-4" /> New Link
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>
                  {visibleSearchResults !== null ? (
                    <>
                      Showing{" "}
                      <strong>
                        {searching ? "..." : displayedLinks.length}
                      </strong>{" "}
                      authorized {searchMode} search result(s)
                    </>
                  ) : (
                    <>
                      Active namespace:{" "}
                      <strong className="text-slate-800">
                        {activeNamespace?.name}
                      </strong>{" "}
                      (<code className="font-mono">{activeNamespace?.slug}</code>) • Your
                      role:{" "}
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">
                        {activeNamespace?.role}
                      </span>
                    </>
                  )}
                </span>
                {!canEditActive && activeNamespace && (
                  <span className="inline-flex items-center gap-1 text-amber-700">
                    <Shield className="h-3.5 w-3.5" /> Viewer access — you can
                    open & bookmark links, but cannot edit
                  </span>
                )}
              </div>
            </div>

            {displayedLinks.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                <p className="text-sm font-medium text-slate-700">
                  {visibleSearchResults !== null
                    ? "No authorized matches found for that query."
                    : "No short links in this namespace yet."}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {visibleSearchResults !== null
                    ? "Try switching to Hybrid mode for semantic matching or check your spelling."
                    : canEditActive
                      ? "Click 'New Link' above to create your first go/ alias!"
                      : "Ask an editor or owner in this namespace to add links."}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {displayedLinks.map((link) => {
                  const reasons =
                    "matchReasons" in link ? link.matchReasons : undefined;
                  const nsRole = namespaces.find(
                    (n) => n.id === link.namespaceId
                  )?.role;
                  const canEditThisLink =
                    nsRole === "owner" || nsRole === "editor";

                  return (
                    <div
                      key={link.id}
                      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-slate-300"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <a
                              href={`/go/${encodeURIComponent(link.namespaceSlug)}/${encodeURIComponent(link.alias)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 font-mono text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                            >
                              go/{link.namespaceSlug}/{link.alias}
                              <ExternalLink className="h-3 w-3" />
                            </a>
                            <h3 className="text-sm font-semibold text-slate-900">
                              {link.title}
                            </h3>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                              {link.namespaceName}
                            </span>
                          </div>

                          <p className="text-xs text-slate-500 break-all">
                            {link.destinationUrl}
                          </p>

                          {link.description && (
                            <p className="text-xs text-slate-600">
                              {link.description}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            {link.tags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600"
                              >
                                #{tag}
                              </span>
                            ))}
                            {reasons?.map((reason) => (
                              <span
                                key={reason}
                                className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700"
                              >
                                {reason}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => copyGoUrl(link)}
                            title="Copy Go URL"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            {copiedId === link.id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            Copy
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleCreateShare({ linkId: link.id })
                            }
                            title="Create Share Link"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Share2 className="h-3.5 w-3.5" /> Share
                          </button>

                          {collections.length > 0 && (
                            <select
                              aria-label="Add to collection"
                              defaultValue=""
                              onChange={(e) => {
                                handleAddToCollection(e.target.value, link.id);
                                e.target.value = "";
                              }}
                              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700"
                            >
                              <option value="">+ Collection</option>
                              {collections.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                            </select>
                          )}

                          {canEditThisLink && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingLink(link);
                                  setLinkModalOpen(true);
                                }}
                                title="Edit link"
                                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteLink(link)}
                                title="Delete link"
                                className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === "namespaces" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <h2 className="text-base font-semibold text-slate-900">
                Create Shared Namespace
              </h2>
              <form onSubmit={handleCreateNamespace} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Team / Club Name
                  </label>
                  <input
                    type="text"
                    required
                    value={newNsName}
                    onChange={(e) => setNewNsName(e.target.value)}
                    placeholder="e.g. Robotics Club"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    URL Slug (lowercase, hyphens only)
                  </label>
                  <input
                    type="text"
                    required
                    value={newNsSlug}
                    onChange={(e) => setNewNsSlug(e.target.value)}
                    placeholder="e.g. robotics"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Create Namespace
                </button>
              </form>

              <div className="border-t border-slate-100 pt-4 space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Your Namespaces
                </h3>
                {namespaces.map((ns) => (
                  <button
                    key={ns.id}
                    type="button"
                    onClick={() => switchNamespace(ns.id)}
                    className={`w-full flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs ${
                      activeNamespace?.id === ns.id
                        ? "border-indigo-300 bg-indigo-50/70"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <div>
                      <div className="font-semibold text-slate-900">
                        {ns.name}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        /go/{ns.slug}/...
                      </div>
                    </div>
                    <span className="rounded-full bg-white border border-slate-200 px-2 py-0.5 font-medium text-slate-700">
                      {ns.role}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Members of {activeNamespace?.name ?? "Namespace"}
                </h2>
                <p className="text-xs text-slate-500">
                  Viewers can open links; editors can create & edit; owners can
                  invite members.
                </p>
              </div>

              {activeNamespace?.role === "owner" && (
                <form
                  onSubmit={handleInviteMember}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5"
                >
                  <div className="text-xs font-semibold text-slate-800">
                    Invite Member by Email
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="email"
                      required
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="teammate@college.edu"
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                    <select
                      value={inviteRole}
                      onChange={(e) =>
                        setInviteRole(e.target.value as "viewer" | "editor")
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="viewer">viewer</option>
                      <option value="editor">editor</option>
                    </select>
                    <button
                      type="submit"
                      className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      Invite
                    </button>
                  </div>
                </form>
              )}

              {nsFormMessage && (
                <div className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-800">
                  {nsFormMessage}
                </div>
              )}

              <div className="space-y-2">
                {visibleMembers.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  >
                    <div>
                      <div className="font-medium text-slate-900">{m.name}</div>
                      <div className="text-slate-500">{m.email}</div>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700">
                      {m.role}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === "collections" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                <h2 className="text-base font-semibold text-slate-900">
                  New Personal Collection
                </h2>
                <form onSubmit={handleCreateCollection} className="space-y-3">
                  <input
                    type="text"
                    required
                    value={newColName}
                    onChange={(e) => setNewColName(e.target.value)}
                    placeholder="e.g. Sem 2 Resources"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <textarea
                    rows={2}
                    value={newColDesc}
                    onChange={(e) => setNewColDesc(e.target.value)}
                    placeholder="Short description..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    Create Collection
                  </button>
                </form>

                {shares.length > 0 && (
                  <div className="border-t border-slate-100 pt-4 space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Active Share Links
                    </h3>
                    {shares.map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                      >
                        <a
                          href={`/share/${s.token}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-mono text-indigo-600 hover:underline truncate"
                        >
                          /share/{s.token.slice(0, 10)}...
                        </a>
                        <button
                          type="button"
                          onClick={() => handleRevokeShare(s.token)}
                          className="text-rose-600 hover:underline shrink-0"
                        >
                          Revoke
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="md:col-span-2 space-y-4">
                {collections.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                    No collections yet. Create one on the left, then use the{" "}
                    <strong>+ Collection</strong> dropdown on any link!
                  </div>
                ) : (
                  collections.map((col) => (
                    <div
                      key={col.id}
                      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-semibold text-slate-900">
                            {col.name}
                          </h3>
                          {col.description && (
                            <p className="text-xs text-slate-500">
                              {col.description}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleSuggestCollectionTags(col.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                            Suggest Tags
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleCreateShare({ collectionId: col.id })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Share2 className="h-3.5 w-3.5" /> Share Collection
                          </button>
                        </div>
                      </div>

                      {collectionTags[col.id] &&
                        collectionTags[col.id].length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-indigo-50/70 px-3 py-2">
                            <span className="text-[11px] font-medium text-indigo-900">
                              Suggested tags from accessible links:
                            </span>
                            {collectionTags[col.id].map((t) => (
                              <span
                                key={t}
                                className="rounded-full bg-white border border-indigo-200 px-2 py-0.5 text-[11px] text-indigo-700"
                              >
                                #{t}
                              </span>
                            ))}
                          </div>
                        )}

                      {col.links.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          No links in this collection yet.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {col.links.map((item) => (
                            <div
                              key={item.linkId}
                              className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <a
                                  href={`/go/${encodeURIComponent(item.namespaceSlug)}/${encodeURIComponent(item.alias)}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-mono font-semibold text-indigo-700 hover:underline"
                                >
                                  go/{item.namespaceSlug}/{item.alias}
                                </a>{" "}
                                <span className="font-medium text-slate-800">
                                  {item.title}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  handleRemoveFromCollection(
                                    col.id,
                                    item.linkId
                                  )
                                }
                                className="text-rose-600 hover:underline shrink-0"
                              >
                                Remove
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      <CommandLauncher
        open={launcherOpen}
        onClose={() => setLauncherOpen(false)}
        fallbackLinks={allLinks}
      />

      <QuickAccessModal
        open={quickAccessOpen}
        onClose={() => setQuickAccessOpen(false)}
        activeSlug={activeNamespace?.slug}
      />

      {activeNamespace && (
        <LinkModal
          open={linkModalOpen}
          onClose={() => setLinkModalOpen(false)}
          namespaceId={activeNamespace.id}
          namespaceName={activeNamespace.name}
          editingLink={editingLink}
          onSaved={loadWorkspaceData}
        />
      )}
    </div>
  );
}
