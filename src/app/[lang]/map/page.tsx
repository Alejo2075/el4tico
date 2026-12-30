import Link from "next/link";
import { ReportCard } from "@/components/report-card";
import { pageDictionary } from "@/i18n/page-dictionary";
import { kicker, title } from "@/lib/ui";
import { outline, project, viewBox } from "@/map/cuba";
import { centre } from "@/map/points";
import { categoryGroups, provinces, type CategoryGroup, type Province } from "@/reports/catalog";
import { getReports } from "@/reports/feed";

const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");

// Drawn on the server from our own outline: no map library, no third party, no JavaScript.
export default async function MapPage({ params, searchParams }: PageProps<"/[lang]/map">) {
  const { lang, dict } = await pageDictionary(params);
  const query = await searchParams;
  const group = one(query.group) in categoryGroups ? (one(query.group) as CategoryGroup) : "";
  const days = one(query.days) === "1" ? 1 : 7;
  const province = Object.hasOwn(provinces, one(query.province)) ? (one(query.province) as Province) : "";

  let all;
  try {
    all = await getReports();
  } catch (error) {
    console.error(error);
    return <p role="alert">{dict.feed.error}</p>;
  }
  // eslint-disable-next-line react-hooks/purity -- a server render, once per request
  const since = Date.now() - days * 86_400_000;
  const reports = all.filter(
    (r) =>
      Date.parse(r.created_at) >= since &&
      (!group || (categoryGroups[group] as readonly string[]).includes(r.category)),
  );
  const shown = province ? reports.filter((r) => r.province === province) : reports;

  const href = (next: { group?: string; days?: number; province?: string }) => {
    const value = { group, days, province, ...next };
    const search = new URLSearchParams();
    if (value.group) search.set("group", value.group);
    if (value.days === 1) search.set("days", "1");
    if (value.province) search.set("province", value.province);
    return `/${lang}/map${search.size ? `?${search}` : ""}`;
  };
  const chip = (active: boolean) =>
    `${kicker} border-b-2 py-1 ${active ? "border-accent text-paper" : "border-transparent"}`;

  return (
    <>
      <h1 className={title}>{dict.map.title}</h1>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
        {(["", "services", "crisis", "rights"] as const).map((value) => (
          <Link key={value} href={href({ group: value })} className={chip(group === value)}>
            {value ? dict.categoryGroups[value] : dict.map.all}
          </Link>
        ))}
        <span className="ml-auto flex gap-4">
          {([1, 7] as const).map((value) => (
            <Link key={value} href={href({ days: value })} className={chip(days === value)}>
              {value === 1 ? dict.map.day : dict.map.week}
            </Link>
          ))}
        </span>
      </div>

      <svg viewBox={`-30 -40 ${viewBox.width + 60} ${viewBox.height + 70}`} className="my-4 w-full" role="group" aria-label={dict.map.title}>
        <path d={outline} className="fill-rule/60 stroke-muted" strokeWidth={1} />
        {shown.map((r) => {
          if (r.lat === null || r.lng === null) return null;
          const { x, y } = project(Number(r.lat), Number(r.lng));
          return (
            <a key={r.id} href={`/${lang}/r/${r.id}`} aria-label={`${dict.categories[r.category]}, ${provinces[r.province]}`}>
              <circle cx={x} cy={y} r={9} className="fill-paper" />
            </a>
          );
        })}
        {(Object.keys(provinces) as Province[]).map((code) => {
          const count = reports.filter((r) => r.province === code).length;
          if (!count) return null;
          const { x, y } = centre(code);
          return (
            <a key={code} href={href({ province: province === code ? "" : code })} aria-label={`${provinces[code]}: ${count} ${dict.map.reports}`}>
              <circle cx={x} cy={y} r={32} className={province === code ? "fill-paper" : "fill-accent"} />
              <text x={x} y={y + 11} textAnchor="middle" className="fill-ink text-[32px] font-bold">{count}</text>
            </a>
          );
        })}
      </svg>
      <p className="text-sm text-muted">{dict.map.note}</p>

      <section className="mt-6 border-t border-rule">
        {province && <h2 className="mt-4 text-lg font-bold">{provinces[province]}</h2>}
        {shown.length === 0 && <p className="py-4 text-muted">{dict.map.empty}</p>}
        <ul className="divide-y divide-rule">
          {shown.slice(0, 20).map((report) => (
            <li key={report.id}>
              <ReportCard report={report} lang={lang} dict={dict} />
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
