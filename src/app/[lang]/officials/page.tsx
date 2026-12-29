import { pageDictionary } from "@/i18n/page-dictionary";
import { kicker, title } from "@/lib/ui";
import { anonymous } from "@/reports/feed";
import { Submit } from "./submit";

// Read on every request: a correction or removal must show at once.
export const dynamic = "force-dynamic";

type Official = { id: number; full_name: string; role: string; institution: string; allegation: string; alleged_by: string; source_url: string };

export default async function OfficialsPage({ params }: PageProps<"/[lang]/officials">) {
  const { lang, dict } = await pageDictionary(params);
  const text = dict.officials;
  const { data, error } = await anonymous()
    .from("officials")
    .select("id, full_name, role, institution, allegation, alleged_by, source_url")
    .order("full_name")
    .limit(100);
  const officials = (data ?? []) as Official[];

  return (
    <>
      <h1 className={title}>{text.title}</h1>
      <p className="mt-2 text-muted">{text.intro}</p>
      {error && <p role="alert" className="mt-4">{dict.common.error}</p>}
      {!error && officials.length === 0 && <p className="mt-4">{text.empty}</p>}
      <ul className="mt-4 divide-y divide-rule">
        {officials.map((official) => (
          <li key={official.id} className="py-4">
            <p className={kicker}>{official.institution}</p>
            <h2 className="text-lg font-bold">{official.full_name}</h2>
            <p className="text-muted">{official.role}</p>
            <p className="mt-2 break-words">{official.allegation}</p>
            <p className="mt-1 text-sm text-muted">
              {text.allegedBy}: {official.alleged_by} ·{" "}
              <a href={official.source_url} rel="noreferrer nofollow" className="underline underline-offset-4">{dict.common.source}</a>
            </p>
          </li>
        ))}
      </ul>
      <Submit lang={lang} dict={dict} />
    </>
  );
}
