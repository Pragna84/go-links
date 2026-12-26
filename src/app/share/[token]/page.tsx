import { Suspense } from "react";
import { Link2 } from "lucide-react";
import { ShareViewer } from "@/components/ShareViewer";

async function ShareContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <ShareViewer token={token} />;
}

export default function SharePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <div className="min-h-screen bg-slate-50 px-4 py-12">
      <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-5">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Link2 className="h-4 w-4" />
            </div>
            <span className="font-semibold text-slate-900">
              Shared Go Link
            </span>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
            Read-only share
          </span>
        </div>

        <Suspense
          fallback={
            <p className="py-8 text-center text-sm text-slate-500">
              Loading shared item...
            </p>
          }
        >
          <ShareContent params={params} />
        </Suspense>
      </div>
    </div>
  );
}
