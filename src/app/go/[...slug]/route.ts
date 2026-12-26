import { resolveGoRedirect } from "@/lib/redirect";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string[] }> }
) {
  const { slug } = await params;

  if (slug.length === 1) {
    const ns = new URL(request.url).searchParams.get("ns") ?? undefined;
    return resolveGoRedirect(slug[0], ns);
  }

  if (slug.length === 2) {
    return resolveGoRedirect(slug[1], slug[0]);
  }

  return Response.json({ error: "Invalid go link path." }, { status: 404 });
}
