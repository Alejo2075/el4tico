import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/locales";
import { provinces } from "./catalog";
import { getReports, type Report } from "./feed";

type Props = { lang: Locale; dict: Dictionary };

export async function FeedList({ lang, dict }: Props) {
  let reports: Report[];
  try {
    reports = await getReports();
  } catch (error) {
    console.error(error);
    return <p role="alert" className="mt-4 text-muted">{dict.feed.error}</p>;
  }
  if (reports.length === 0) return <p className="mt-4 text-muted">{dict.feed.empty}</p>;

  const time = new Intl.DateTimeFormat(lang, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Havana",
  });

  return (
    <ul className="mt-2 divide-y divide-rule">
      {reports.map((report) => (
        <li key={report.id} className="py-4">
          <p className="text-sm text-muted">
            <span className="text-accent">{dict.categories[report.category]}</span>
            {" · "}
            {provinces[report.province]}
            {" · "}
            <time dateTime={report.created_at}>{time.format(new Date(report.created_at))}</time>
          </p>
          <p className="mt-1 whitespace-pre-wrap break-words">{report.body}</p>
          <p className="mt-1 text-sm text-muted">{dict.feed.unverified}</p>
        </li>
      ))}
    </ul>
  );
}
