"use client";

import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";

interface SharedLinkData {
  id: string;
  alias: string;
  title: string;
  destinationUrl: string;
  description: string;
  tags: string[];
  namespaceName: string;
  namespaceSlug: string;
}

type ShareResponse =
  | { type: "link"; token: string; link: SharedLinkData }
  | {
      type: "collection";
      token: string;
      collection: { id: string; name: string; description: string };
      links: SharedLinkData[];
    };

export function ShareViewer({ token }: { token: string }) {
  const [data, setData] = useState<ShareResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/shares/${encodeURIComponent(token)}`)
      .then(async (res) => {
        if (!res.ok) {
          const err = (await res.json()) as { error?: string };
          throw new Error(err.error ?? "Share link not found.");
        }
        return (await res.json()) as ShareResponse;
      })
      .then((payload) => {
        if (!cancelled) setData(payload);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (loading) {
    return (
      <p className="py-8 text-center text-sm text-slate-500">
        Loading shared item...
      </p>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
        {error}
      </div>
    );
  }

  if (data?.type === "link") {
    return (
      <div className="space-y-3">
        <span className="inline-block rounded-lg bg-indigo-50 px-2.5 py-1 font-mono text-xs font-semibold text-indigo-700">
          go/{data.link.namespaceSlug}/{data.link.alias}
        </span>
        <h1 className="text-xl font-bold text-slate-900">{data.link.title}</h1>
        {data.link.description && (
          <p className="text-sm text-slate-600">{data.link.description}</p>
        )}
        <a
          href={data.link.destinationUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Open Destination <ExternalLink className="h-4 w-4" />
        </a>
      </div>
    );
  }

  if (data?.type === "collection") {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {data.collection.name}
          </h1>
          {data.collection.description && (
            <p className="mt-1 text-sm text-slate-600">
              {data.collection.description}
            </p>
          )}
        </div>

        <div className="space-y-2.5">
          {data.links.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-indigo-700">
                    go/{item.namespaceSlug}/{item.alias}
                  </span>
                  <span className="text-sm font-medium text-slate-900 truncate">
                    {item.title}
                  </span>
                </div>
                {item.description && (
                  <p className="mt-0.5 text-xs text-slate-500 truncate">
                    {item.description}
                  </p>
                )}
              </div>
              <a
                href={item.destinationUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 shrink-0"
              >
                Open <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return null;
}
