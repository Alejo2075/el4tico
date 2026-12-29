import type { Metadata } from "next";
import Link from "next/link";
import { ReportCard } from "@/components/report-card";
import { pageDictionary } from "@/i18n/page-dictionary";
import { field, primary, title } from "@/lib/ui";
import { reportColumns, type Report } from "@/reports/catalog";
import { anonymous } from "@/reports/feed";

export const metadata: Metadata = { robots: { index: false } };

async function search(term: string) {
  const client = anonymous();
  // Wildcards typed by the person are searched as plain characters.
  const pattern = `%${term.replace(/[\\%_]/g, "\\$&")}%`;
  const [reports, profiles] = await Promise.all([
    client.from("report_feed").select(reportColumns).eq("status", "published").ilike("body", pattern)
      .order("created_at", { ascending: false }).limit(20),
    client.from("profiles").select("username").ilike("username", pattern).limit(10),
  ]);
  return {
    reports: (reports.data ?? []) as unknown as Report[],
    profiles: (profiles.data ?? []) as { username: string }[],
  };
}

export default async function SearchPage({ params, searchParams }: PageProps<"/[lang]/search">) {
  const { lang, dict } = await pageDictionary(params);
  const { q } = await searchParams;
  const term = (typeof q === "string" ? q : "").trim().replace(/^@/, "").slice(0, 60);
  const found = term.length >= 2 ? await search(term) : null;

  return (
    <>
      <h1 className={title}>{dict.search.title}</h1>
      <form role="search" className="mt-3 flex items-end gap-2">
        <label className="flex-1 text-sm">
          {dict.search.placeholder}
          <input name="q" type="search" required minLength={2} maxLength={60} defaultValue={term} className={`${field} text-base`} />
        </label>
        <button type="submit" className={primary}>{dict.search.go}</button>
      </form>
      {found && found.reports.length + found.profiles.length === 0 && <p className="mt-4 text-muted">{dict.search.empty}</p>}
      {found && (
        <>
          <ul className="mt-4 flex flex-wrap gap-3">
            {found.profiles.map((profile) => (
              <li key={profile.username}>
                <Link href={`/${lang}/u/${profile.username}`} className="underline underline-offset-4">@{profile.username}</Link>
              </li>
            ))}
          </ul>
          <ul className="mt-2 divide-y divide-rule">
            {found.reports.map((report) => (
              <li key={report.id}>
                <ReportCard report={report} lang={lang} dict={dict} />
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
