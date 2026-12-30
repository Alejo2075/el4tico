"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import { field, kicker, primary, quiet, secondary, section, title } from "@/lib/ui";
import { loadBackend, useSession } from "@/lib/use-session";
import { refreshBoard } from "@/board/actions";
import { refreshFeed } from "@/reports/actions";
import type { Category } from "@/reports/catalog";
import { reviewPhoto } from "@/reports/photo-actions";

type Table = "reports" | "replies" | "debates" | "debate_messages";
type Post = { table: Table; id: number; body: string | null; category?: Category; status: string; reason?: string; photo?: string | null };
type Tip = { id: number; kind: string; body: string; source_url: string | null };
type Data = { editor: boolean; queue: Post[]; live: Post[]; reported: Post[]; debates: Post[]; tips: Tip[] };
const kinds: Record<string, Table> = { report: "reports", reply: "replies", debate: "debates", message: "debate_messages" };

async function load(): Promise<Data> {
  const client = await loadBackend();
  const editor = await client.from("editors").select("user_id");
  if (!(editor.data as unknown[] | null)?.length) return { editor: false, queue: [], live: [], reported: [], debates: [], tips: [] };
  const [reports, replies, live, reasons, tips, debates, messages, reported, open] = await Promise.all([
    client.from("reports").select("id, category, body, status, photo").eq("status", "pending").order("created_at").limit(50),
    client.from("replies").select("id, body, status").eq("status", "pending").order("created_at").limit(50),
    client.from("reports").select("id, category, body, status, photo").eq("status", "published").order("created_at", { ascending: false }).limit(15),
    client.rpc("hold_reasons"),
    client.from("submissions").select("id, kind, body, source_url").order("created_at").limit(50),
    client.from("debates").select("id, title, topic, status").eq("status", "pending").order("created_at").limit(50),
    client.from("debate_messages").select("id, body, status").eq("status", "pending").order("created_at").limit(50),
    client.rpc("reported_messages"),
    client.from("debates").select("id, title, status").eq("status", "published").neq("visibility", "invite").order("created_at", { ascending: false }).limit(15),
  ]);
  const why = (reasons.data ?? []) as { kind: string; id: number; hold_reason: string }[];
  const posts = (rows: unknown, table: Post["table"]) =>
    ((rows ?? []) as Omit<Post, "table">[]).map((row) => ({
      ...row,
      table,
      reason: why.find((r) => r.id === row.id && kinds[r.kind] === table)?.hold_reason,
    }));
  return {
    editor: true,
    queue: [
      ...posts(reports.data, "reports"),
      ...posts(replies.data, "replies"),
      ...posts(
        ((debates.data ?? []) as { id: number; title: string; topic: string }[]).map((d) => ({ id: d.id, body: `${d.title} ${d.topic}`, status: "pending" })),
        "debates",
      ),
      ...posts(messages.data, "debate_messages"),
    ],
    reported: posts(reported.data, "debate_messages"),
    debates: posts(
      ((open.data ?? []) as { id: number; title: string }[]).map((d) => ({ id: d.id, body: d.title, status: "published" })),
      "debates",
    ),
    live: posts(live.data, "reports"),
    tips: (tips.data ?? []) as Tip[],
  };
}

export function ReviewPanel({ dict }: { dict: Dictionary }) {
  const text = dict.review;
  const { session } = useSession();
  const [data, setData] = useState<Data>();
  const [message, setMessage] = useState("");
  const [photos, setPhotos] = useState<Record<number, string>>({});

  const reload = useCallback(() => load().then(setData), []);

  useEffect(() => {
    if (session !== "signedIn") return;
    let active = true;
    load().then((next) => active && setData(next));
    return () => {
      active = false;
    };
  }, [session]);

  if (session === "loading") return <p role="status">{dict.common.loading}</p>;
  if (session !== "signedIn" || (data && !data.editor)) return <p>{text.denied}</p>;
  if (!data) return <p role="status">{dict.common.loading}</p>;

  // The database checks the editor role; this page only shows the controls.
  async function done(result: PromiseLike<{ error: unknown }>) {
    const { error } = await result;
    setMessage(error ? dict.common.error : dict.common.saved);
    await refreshFeed();
    await refreshBoard();
    await reload();
  }

  async function decide(post: Post, status: "published" | "hidden") {
    await done((await loadBackend()).from(post.table).update({ status }).eq("id", post.id));
  }

  async function show(id: number) {
    const url = await reviewPhoto(id);
    if (url) setPhotos((current) => ({ ...current, [id]: url }));
    else setMessage(dict.common.error);
  }

  async function add(table: "alerts" | "officials", event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const values: Record<string, string | boolean> = {};
    for (const [name, value] of form) values[name] = String(value);
    if (table === "officials") values.published = true;
    await done(
      (await loadBackend())
        .from(table)
        .insert(values)
        .then((result: { error: unknown }) => {
          if (!result.error) element.reset();
          return result;
        }),
    );
  }

  const input = (name: string, label: string, props: { minLength?: number; maxLength?: number; type?: string } = {}) => (
    <label className="block text-sm">
      {label}
      <input name={name} required className={`${field} text-base`} {...props} />
    </label>
  );

  const list = (posts: Post[], publishable: boolean, dismissible = false) => (
    <ul className="divide-y divide-rule">
      {posts.map((post) => (
        <li key={`${post.table}-${post.id}`} className="py-3">
          <p className={kicker}>
            {post.category ? dict.categories[post.category] : post.table === "debates" ? text.debate : post.table === "debate_messages" ? text.message : dict.report.replies}
            {post.reason && <span className="text-accent"> · {post.reason}</span>}
          </p>
          <p className="break-words">{post.body ?? "—"}</p>
          {post.photo &&
            (photos[post.id] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photos[post.id]} alt="" className="mt-2 w-full" />
            ) : (
              <button type="button" onClick={() => show(post.id)} className={`${quiet} underline`}>
                {dict.report.showPhoto}
              </button>
            ))}
          <div className="mt-2 flex gap-3">
            {publishable && (
              <button type="button" onClick={() => decide(post, "published")} className={primary}>{text.publish}</button>
            )}
            {dismissible && (
              <button type="button" onClick={async () => done((await loadBackend()).rpc("dismiss_report", { message: post.id }))} className={primary}>{text.dismiss}</button>
            )}
            <button type="button" onClick={() => decide(post, "hidden")} className={secondary}>{text.hide}</button>
          </div>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <h1 className={title}>{text.title}</h1>
      <p aria-live="polite" className="text-sm text-accent">{message}</p>
      {data.queue.length === 0 ? <p className="text-muted">{text.empty}</p> : list(data.queue, true)}

      {data.tips.length > 0 && (
        <section className={section}>
          <h2 className={kicker}>{text.tips}</h2>
          <ul className="divide-y divide-rule">
            {data.tips.map((tip) => (
              <li key={tip.id} className="py-3">
                <p className="break-words">{tip.body}</p>
                {tip.source_url && <p className="break-all text-sm text-muted">{tip.source_url}</p>}
                <button
                  type="button"
                  onClick={async () => done((await loadBackend()).from("submissions").delete().eq("id", tip.id))}
                  className={quiet}
                >
                  {dict.common.delete}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.reported.length > 0 && (
        <section className={section}>
          <h2 className={kicker}>{text.reported}</h2>
          {list(data.reported, false, true)}
        </section>
      )}

      {data.debates.length > 0 && (
        <section className={section}>
          <h2 className={kicker}>{dict.board.title}</h2>
          {list(data.debates, false)}
        </section>
      )}

      <section className={section}>
        <h2 className={kicker}>{dict.feed.title}</h2>
        {list(data.live, false)}
      </section>

      <form onSubmit={(e) => add("alerts", e)} className={`${section} space-y-3`}>
        <h2 className="text-lg font-bold">{text.alerts}</h2>
        {input("title", text.alertTitle, { minLength: 5, maxLength: 120 })}
        {input("body", text.alertBody, { minLength: 5, maxLength: 600 })}
        {input("source_url", text.url, { type: "url" })}
        <button type="submit" className={secondary}>{text.add}</button>
      </form>

      <form onSubmit={(e) => add("officials", e)} className={`${section} space-y-3`}>
        <h2 className="text-lg font-bold">{text.official}</h2>
        {input("full_name", text.fullName, { minLength: 3, maxLength: 120 })}
        {input("role", text.role, { minLength: 3, maxLength: 120 })}
        {input("institution", text.institution, { minLength: 3, maxLength: 160 })}
        {input("allegation", text.allegation, { minLength: 10, maxLength: 1000 })}
        {input("alleged_by", text.allegedBy, { minLength: 3, maxLength: 160 })}
        {input("source_url", text.url, { type: "url" })}
        <button type="submit" className={secondary}>{text.add}</button>
      </form>
    </>
  );
}
