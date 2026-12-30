"use client";

import { useState } from "react";
import { ReportCard } from "@/components/report-card";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/locales";
import { kicker, secondary, title } from "@/lib/ui";
import { loadBackend, useSession } from "@/lib/use-session";
import type { Report } from "./catalog";

export function FeedView({ reports, lang, dict }: { reports: Report[]; lang: Locale; dict: Dictionary }) {
  const { session } = useSession();
  const [following, setFollowing] = useState<string[] | null>(null);
  const [count, setCount] = useState(15);

  async function onlyFollowing() {
    const { data, error } = await (await loadBackend()).from("follows").select("username");
    if (!error) setFollowing((data as { username: string }[]).map((row) => row.username));
  }

  const list = following ? reports.filter((r) => r.signature && following.includes(r.signature)) : reports;
  const tab = (active: boolean) =>
    `${kicker} border-b-2 py-1 ${active ? "border-accent text-paper" : "border-transparent"}`;

  return (
    <section>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <h1 className={title}>{dict.feed.title}</h1>
        {session === "signedIn" && (
          <div className="flex gap-4" role="group">
            <button type="button" aria-pressed={!following} onClick={() => setFollowing(null)} className={tab(!following)}>
              {dict.feed.all}
            </button>
            <button type="button" aria-pressed={!!following} onClick={onlyFollowing} className={tab(!!following)}>
              {dict.feed.following}
            </button>
          </div>
        )}
      </div>
      {list.length === 0 && (
        <p className="py-4 text-muted">{following ? dict.feed.followingEmpty : dict.feed.empty}</p>
      )}
      <ul className="mt-2 divide-y divide-rule">
        {list.slice(0, count).map((report) => (
          <li key={report.id}>
            <ReportCard report={report} lang={lang} dict={dict} />
          </li>
        ))}
      </ul>
      {list.length > count && (
        <button type="button" onClick={() => setCount(count + 15)} className={`${secondary} mt-3 w-full`}>
          {dict.feed.more}
        </button>
      )}
    </section>
  );
}
