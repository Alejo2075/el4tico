"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar, headline, ReportCard } from "@/components/report-card";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/locales";
import { when } from "@/lib/format";
import { kicker, quiet, secondary, title } from "@/lib/ui";
import { loadBackend, useSession } from "@/lib/use-session";
import { refreshFeed } from "./actions";
import { provinces, reportColumns, type Report } from "./catalog";
import type { DebateSummary } from "@/board/columns";
import { toggleReaction, type Reaction } from "./react";

type Props = { reports: Report[]; debates: DebateSummary[]; lang: Locale; dict: Dictionary };
type Mine = { report_id: number; kind: Reaction };

const page = 15;

export function FeedView({ reports, debates, lang, dict }: Props) {
  const { session } = useSession();
  const [following, setFollowing] = useState<string[] | null>(null);
  const [count, setCount] = useState(page);
  const [older, setOlder] = useState<Report[]>([]);
  const [ended, setEnded] = useState(false);
  // Rows read again after reacting, so that counts change without reloading.
  const [fresh, setFresh] = useState<Record<number, Report>>({});
  const [mine, setMine] = useState<Mine[]>([]);
  const [message, setMessage] = useState("");

  async function loadMine() {
    const { data } = await (await loadBackend()).from("reactions").select("report_id, kind").limit(500);
    setMine((data ?? []) as Mine[]);
  }

  useEffect(() => {
    if (session !== "signedIn") return;
    let active = true;
    loadBackend()
      .then((client) => client.from("reactions").select("report_id, kind").limit(500))
      .then(({ data }) => active && setMine((data ?? []) as Mine[]))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [session]);

  async function onlyFollowing() {
    const { data, error } = await (await loadBackend()).from("follows").select("username");
    if (!error) setFollowing((data as { username: string }[]).map((row) => row.username));
  }

  const seen = new Set(reports.map((r) => r.id));
  const all = [...reports, ...older.filter((r) => !seen.has(r.id))].map((r) => fresh[r.id] ?? r);
  const list = following ? all.filter((r) => r.signature && following.includes(r.signature)) : all;

  async function more() {
    setCount(count + page);
    if (count + page <= list.length || ended) return;
    try {
      const { data, error } = await (await loadBackend())
        .from("report_feed")
        .select(reportColumns)
        .eq("status", "published")
        .lt("created_at", all[all.length - 1].created_at)
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) return setMessage(dict.common.error);
      const rows = data as unknown as Report[];
      setOlder((current) => [...current, ...rows]);
      setEnded(rows.length < 30);
    } catch {
      setMessage(dict.common.offline);
    }
  }

  async function react(id: number, kind: Reaction) {
    setMessage("");
    try {
      const { error, status } = await toggleReaction(id, kind);
      if (error) {
        return setMessage(status === 0 ? dict.common.offline : error.message.includes("not_allowed") ? dict.report.own : dict.common.error);
      }
      const { data } = await (await loadBackend()).from("report_feed").select(reportColumns).eq("id", id);
      const row = (data as unknown as Report[] | null)?.[0];
      if (row) setFresh((current) => ({ ...current, [id]: row }));
      await loadMine();
      await refreshFeed();
    } catch {
      setMessage(dict.common.offline);
    }
  }

  async function share(report: Report) {
    const url = `${location.origin}/${lang}/r/${report.id}`;
    const text = `EL4TICO: ${headline(dict, report)}, ${provinces[report.province]}`;
    if (navigator.share) await navigator.share({ text, url }).catch(() => {});
    else {
      await navigator.clipboard.writeText(url);
      setMessage(dict.report.copied);
    }
  }

  function actions(report: Report) {
    const kinds: Reaction[] = report.category === "general" ? ["like"] : ["confirm", "dispute", "like"];
    const counts = { confirm: report.confirmations, dispute: report.disputes, like: report.likes };
    const button = "py-2 text-sm underline-offset-4 hover:underline";
    return (
      <div className="mt-1 flex flex-wrap gap-x-4 text-muted">
        <Link href={`/${lang}/r/${report.id}`} className={button}>
          {dict.report.reply} {report.replies || ""}
        </Link>
        {kinds.map((kind) => {
          const pressed = mine.some((m) => m.report_id === report.id && m.kind === kind);
          const label = `${dict.report[kind]} ${counts[kind] || ""}`;
          return session === "signedIn" ? (
            <button key={kind} type="button" aria-pressed={pressed} onClick={() => react(report.id, kind)} className={`${button} ${pressed ? "font-bold text-accent" : ""}`}>
              {label}
            </button>
          ) : (
            <Link key={kind} href={`/${lang}/account`} className={button}>{label}</Link>
          );
        })}
        <button type="button" onClick={() => share(report)} className={button}>{dict.report.share}</button>
      </div>
    );
  }

  // Debates sit in the timeline where they were opened.
  const oldest = list[Math.min(count, list.length) - 1]?.created_at ?? "";
  const items = [
    ...list.slice(0, count).map((report) => ({ at: report.created_at, report, debate: undefined })),
    ...(following ? [] : debates)
      .filter((d) => d.created_at >= oldest || list.length <= count)
      .map((debate) => ({ at: debate.created_at, report: undefined, debate })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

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
      <p aria-live="polite" className="text-sm text-accent">{message}</p>
      {items.length === 0 && (
        <p className="py-4 text-muted">{following ? dict.feed.followingEmpty : dict.feed.empty}</p>
      )}
      <ul className="mt-2 divide-y divide-rule">
        {items.map(({ report, debate }) =>
          report ? (
            <li key={report.id}>
              <ReportCard report={report} lang={lang} dict={dict} actions={actions(report)} />
            </li>
          ) : (
            <li key={`debate-${debate.id}`} className="flex gap-3 py-4">
              <Avatar name={debate.host_alias} />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-muted">
                  <span className="font-bold text-paper">@{debate.host_alias}</span>{" "}
                  <time dateTime={debate.created_at} suppressHydrationWarning>{when(lang, debate.created_at)}</time>
                </p>
                <p className={`${kicker} text-accent`}>{dict.feed.openDebate} · {dict.board.visibility[debate.visibility]}</p>
                <Link href={`/${lang}/board/${debate.id}`} className="block break-words font-bold">{debate.title}</Link>
                <p className="text-sm text-muted">
                  {debate.members} {dict.board.members} · {debate.messages} {dict.board.messages}
                </p>
              </div>
            </li>
          ),
        )}
      </ul>
      {(list.length > count || (!ended && reports.length >= 50)) && (
        <button type="button" onClick={more} className={`${secondary} mt-3 w-full`}>
          {dict.feed.more}
        </button>
      )}
      {ended && <p className={`${quiet} mt-3 text-center`}>·</p>}
    </section>
  );
}
