import type { Metadata } from "next";
import { pageDictionary } from "@/i18n/page-dictionary";
import { when } from "@/lib/format";
import { title } from "@/lib/ui";
import { provinces, type Province } from "@/reports/catalog";
import { anonymous } from "@/reports/feed";

// Private link: never indexed, never cached, and the address is not sent onwards.
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

type CheckIn = { state: "safe" | "help"; province: Province; updated_at: string };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function SafePage({ params }: PageProps<"/[lang]/safe/[token]">) {
  const { lang, dict } = await pageDictionary(params);
  const { token } = await params;
  const text = dict.safePage;
  const found = uuid.test(token)
    ? ((await anonymous().rpc("read_check_in", { link: token })).data as CheckIn[] | null)?.[0]
    : undefined;

  return (
    <>
      <p className="text-sm text-muted">{text.title}</p>
      {!found ? (
        <p className="mt-2">{text.missing}</p>
      ) : (
        <>
          <h1 className={`${title} ${found.state === "help" ? "text-accent" : ""}`}>{text[found.state]}</h1>
          <p>{provinces[found.province]}</p>
          <p className="text-muted">
            {text.updated}: {when(lang, found.updated_at)}
          </p>
        </>
      )}
    </>
  );
}
