import Link from "next/link";
import type { ReactNode } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/locales";
import { when } from "@/lib/format";
import { kicker } from "@/lib/ui";
import { provinces, type Report } from "@/reports/catalog";

type Props = { report: Report; lang: Locale; dict: Dictionary; linked?: boolean; actions?: ReactNode };

export function headline(dict: Dictionary, report: Pick<Report, "category" | "condition">) {
  const category = dict.categories[report.category];
  return report.condition ? `${category} · ${dict.conditions[report.condition]}` : category;
}

export function Avatar({ name }: { name: string | null }) {
  return (
    <span aria-hidden="true" className={`grid size-10 shrink-0 place-items-center border text-lg font-bold uppercase ${name ? "border-accent text-accent" : "border-rule text-muted"}`}>
      {name?.[0] ?? "·"}
    </span>
  );
}

export function ReportCard({ report, lang, dict, linked = true, actions }: Props) {
  // A free post is not a claim about a fact: there is nothing to verify.
  const claim = report.category !== "general";
  const title = headline(dict, report);
  return (
    <article className="flex gap-3 py-4">
      <Avatar name={report.signature} />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap gap-x-2 text-sm text-muted">
          {report.signature ? (
            <Link href={`/${lang}/u/${report.signature}`} className="font-bold text-paper">@{report.signature}</Link>
          ) : (
            <span className="font-bold text-paper">{dict.feed.anonymous}</span>
          )}
          <span>{provinces[report.province]}</span>
          {/* Time zone data differs between server and browsers: the server's text wins. */}
          <time dateTime={report.created_at} suppressHydrationWarning>
            {when(lang, report.created_at)}
          </time>
        </p>
        <h2 className={claim ? "font-bold" : kicker}>{linked ? <Link href={`/${lang}/r/${report.id}`}>{title}</Link> : title}</h2>
        {report.body &&
          (linked ? (
            <Link href={`/${lang}/r/${report.id}`} className="mt-1 block whitespace-pre-line break-words">{report.body}</Link>
          ) : (
            <p className="mt-1 whitespace-pre-line break-words">{report.body}</p>
          ))}
        {claim && (
          <p className={`mt-1 text-sm ${report.trust === "disputed" || report.trust === "high" ? "text-accent" : "text-muted"}`}>
            {dict.trust[report.trust]}
          </p>
        )}
        {actions}
      </div>
    </article>
  );
}
