import { anonymous } from "@/reports/feed";
import { readPhoto } from "@/server/photos";

// Only photos of published reports are public. Cached briefly so that takedowns act fast.
export async function GET(_request: Request, { params }: RouteContext<"/media/[file]">) {
  const id = /^(\d{1,15})\.jpg$/.exec((await params).file)?.[1];
  if (!id) return new Response(null, { status: 404 });

  const { data } = await anonymous().from("reports").select("photo").eq("id", Number(id)).eq("status", "published");
  const key = (data as { photo: string | null }[] | null)?.[0]?.photo;
  if (!key) return new Response(null, { status: 404 });

  return new Response(Buffer.from(await readPhoto(key)), {
    headers: {
      "content-type": "image/jpeg",
      "cache-control": "public, max-age=60, s-maxage=60",
      "x-content-type-options": "nosniff",
    },
  });
}
