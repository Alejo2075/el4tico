import Link from "next/link";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/locales";
import { when } from "@/lib/format";
import { kicker } from "@/lib/ui";
import { provinces, type Report } from "@/reports/catalog";

type Props = { report: Report; lang: Locale; dict: Dictionary; linked?: boolean };

export function headline(dict: Dictionary, report: Pick<Report, "category" | "condition">) {
  const category = dict.categories[report.category];
  return report.condition ? `${category} · ${dict.conditions[report.condition]}` : category;
}

export function ReportCard({ report, lang, dict, linked = true }: Props) {
  const alarming = report.trust === "disputed";
  return (
    <article className="py-4">
      <p className={kicker}>
        {provinces[report.province]} ·{" "}
        {/* Time zone data differs between server and browsers: the server's text wins. */}
        <time dateTime={report.created_at} suppressHydrationWarning>
          {when(lang, report.created_at)}
        </time>
      </p>
      <h2 className="mt-1 text-lg font-bold">
        {linked ? <Link href={`/${lang}/r/${report.id}`}>{headline(dict, report)}</Link> : headline(dict, report)}
      </h2>
      {report.body && <p className="mt-1 whitespace-pre-line break-words">{report.body}</p>}
      <p className="mt-2 flex flex-wrap gap-x-3 text-sm text-muted">
        <span className={alarming || report.trust === "high" ? "text-accent" : ""}>{dict.trust[report.trust]}</span>
        {report.confirmations > 0 && (
          <span>
            {dict.report.confirm}: {report.confirmations}
          </span>
        )}
        {report.replies > 0 && (
          <span>
            {dict.report.replies}: {report.replies}
          </span>
        )}
        {report.signature && <Link href={`/${lang}/u/${report.signature}`}>@{report.signature}</Link>}
      </p>
    </article>
  );
}
