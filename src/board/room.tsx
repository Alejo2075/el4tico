"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Avatar } from "@/components/report-card";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/locales";
import { when } from "@/lib/format";
import { field, kicker, primary, quiet, secondary, title } from "@/lib/ui";
import { loadBackend, useSession } from "@/lib/use-session";
import { debateColumns, type DebateSummary } from "./columns";
import { refreshBoard } from "./actions";
import { HostPanel, type Person } from "./host";
import { remaining } from "./time";

type Message = { id: number; username: string; body: string; status: "published" | "pending" | "hidden"; created_at: string };
type Debate = DebateSummary & { status: string };
type Me = { alias?: string; state?: string; hosting: boolean };

const messageColumns = "id, username, body, status, created_at";
const pageSize = 50;

function merge(current: Message[], next: Message[]) {
  const rows = new Map(current.map((m) => [m.id, m]));
  for (const m of next) rows.set(m.id, m);
  return [...rows.values()].sort((a, b) => a.id - b.id);
}

export function Room({ lang, dict, id }: { lang: Locale; dict: Dictionary; id: number }) {
  const text = dict.board;
  const { session } = useSession();
  const [debate, setDebate] = useState<Debate | null>();
  const [me, setMe] = useState<Me>({ hosting: false });
  const [people, setPeople] = useState<Person[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [now, setNow] = useState(0);
  // The oldest message that may still change: earlier ones are not read again.
  const from = useRef(0);

  const load = useCallback(async () => {
    const client = await loadBackend();
    const found = await client.from("debates").select(`${debateColumns}, status`).eq("id", id);
    if (found.error) throw new Error("read");
    const row = (found.data as unknown as Debate[])[0] ?? null;
    setDebate(row);
    setNow(Date.now());
    if (!row) return;

    let mine: Me = { hosting: false };
    if (session === "signedIn") {
      const [debates, profile] = await Promise.all([client.rpc("my_debates"), client.rpc("my_profile")]);
      const membership = ((debates.data ?? []) as { id: number; state: string; hosting: boolean }[]).find((d) => d.id === id);
      mine = {
        alias: (profile.data as { username: string }[] | null)?.[0]?.username,
        state: membership?.state,
        hosting: !!membership?.hosting,
      };
    }
    setMe(mine);
    if (mine.state === "member") {
      const list = await client.rpc("debate_people", { debate: id });
      setPeople((list.data ?? []) as Person[]);
    } else setPeople([]);

    const query = client.from("debate_messages").select(messageColumns).eq("debate_id", id);
    const first = !from.current;
    const read = first
      ? await query.order("id", { ascending: false }).limit(pageSize)
      : await query.gte("id", from.current).order("id", { ascending: false }).limit(pageSize);
    const rows = ((read.data ?? []) as unknown as Message[]).reverse();
    if (first) setMore(rows.length === pageSize);
    setMessages((current) => merge(current, rows));
    const waiting = rows.find((m) => m.status === "pending");
    if (rows.length) from.current = waiting?.id ?? rows[rows.length - 1].id;
  }, [id, session]);

  useEffect(() => {
    if (session === "loading") return;
    let active = true;
    const run = () => {
      if (document.visibilityState === "visible") {
        load().catch(() => active && setNotice(dict.common.offline));
      }
    };
    from.current = 0;
    run();
    // No live connection on this plan. Only new messages are asked for.
    const timer = setInterval(run, 30_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [session, load, dict]);

  async function act(work: () => PromiseLike<{ error: { message: string } | null }>, done = "") {
    setBusy(true);
    setNotice("");
    try {
      const { error } = await work();
      if (error) {
        setNotice(error.message.includes("rate_limit") ? text.limit : error.message.includes("alias_required") ? text.needAlias : dict.common.error);
        return false;
      }
      await load();
      setNotice(done);
      return true;
    } catch {
      setNotice(dict.common.offline);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const body = String(new FormData(element).get("body")).trim();
    if (!body) return;
    const sent = await act(async () => {
      const result = await (await loadBackend()).from("debate_messages").insert({ debate_id: id, body });
      // Screens public messages, so that clean ones appear without waiting.
      if (!result.error && debate?.visibility === "public") await refreshBoard().catch(console.error);
      return result;
    });
    if (sent) element.reset();
  }

  async function older() {
    const { data, error } = await (await loadBackend())
      .from("debate_messages")
      .select(messageColumns)
      .eq("debate_id", id)
      .lt("id", messages[0].id)
      .order("id", { ascending: false })
      .limit(pageSize);
    if (error) return setNotice(dict.common.error);
    const rows = data as unknown as Message[];
    setMore(rows.length === pageSize);
    setMessages((current) => merge(current, rows));
  }

  const rpc = (name: string, done?: string) => () =>
    act(async () => (await loadBackend()).rpc(name, { debate: id }), done);

  const back = <Link href={`/${lang}/board`} className={quiet}>← {text.title}</Link>;
  if (debate === undefined) return <>{back}<p role="status" className="mt-4 text-muted">{notice || dict.common.loading}</p></>;
  if (debate === null) return <>{back}<p className="mt-4">{text.unavailable}</p></>;

  const left = remaining(debate.closes_at, now);
  const member = me.state === "member";
  const canRead = member || (debate.visibility === "public" && me.state !== "banned");
  const canJoin = session === "signedIn" && !member && me.state !== "banned" && !!left;

  return (
    <>
      {back}
      <header className="mt-3 border-b border-rule pb-4">
        <p className={kicker}>
          <span className="text-accent">{text.visibility[debate.visibility]}</span> · {left ? `${text.closesIn} ${left}` : text.closed}
        </p>
        <h1 className={`${title} break-words`}>{debate.title}</h1>
        {debate.topic && <p className="mt-1 whitespace-pre-line break-words">{debate.topic}</p>}
        <p className="mt-1 text-sm text-muted">
          {text.by} @{debate.host_alias} · {debate.members} {text.members}
        </p>
        {debate.status === "pending" && <p className="mt-2 text-sm text-accent">{text.pendingDebate}</p>}
        {debate.visibility !== "public" && <p className="mt-2 text-sm text-muted">{text.private}</p>}

        {session === "signedOut" && !!left && (
          <p className="mt-3">
            <Link href={`/${lang}/account`} className="underline underline-offset-4">{text.needSignIn}</Link>
          </p>
        )}
        {canJoin && !me.alias && (
          <p className="mt-3">
            <Link href={`/${lang}/account`} className="underline underline-offset-4">{text.needAlias}</Link>
          </p>
        )}
        {canJoin && me.alias && me.state === "requested" && <p className="mt-3 text-accent">{text.requested}</p>}
        {canJoin && me.alias && me.state !== "requested" && (
          <button type="button" disabled={busy} onClick={rpc("join_debate")} className={`${primary} mt-3`}>
            {me.state === "invited" ? text.accept : debate.visibility === "public" ? text.join : text.request}
          </button>
        )}
        {member && !me.hosting && (
          <button type="button" disabled={busy} onClick={rpc("leave_debate")} className={`${quiet} mt-2`}>{text.leave}</button>
        )}
      </header>

      {me.hosting && <HostPanel lang={lang} dict={dict} id={id} people={people} open={!!left} onChange={load} />}

      {canRead && (
        <>
          {more && (
            <button type="button" onClick={older} className={`${secondary} mt-3 w-full`}>{text.older}</button>
          )}
          <ul className="divide-y divide-rule">
            {messages.filter((m) => m.status !== "hidden").map((m) => (
              <li key={m.id} className="flex gap-3 py-3">
                <Avatar name={m.username} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-muted">
                    <span className="font-bold text-paper">@{m.username}</span> {when(lang, m.created_at)}
                  </p>
                  <p className="whitespace-pre-line break-words">{m.body}</p>
                  <p className="flex gap-4">
                    {m.status === "pending" && <span className="text-sm text-accent">{text.pendingMessage}</span>}
                    {m.username === me.alias ? (
                      <button type="button" onClick={async () => {
                        const removed = await act(async () => (await loadBackend()).from("debate_messages").delete().eq("id", m.id));
                        if (removed) setMessages((current) => current.filter((x) => x.id !== m.id));
                      }} className={quiet}>{dict.common.delete}</button>
                    ) : (
                      session === "signedIn" && m.status === "published" && (
                        <button type="button" onClick={() => act(async () => (await loadBackend()).rpc("report_message", { message: m.id }), text.flagged)} className={quiet}>{text.flag}</button>
                      )
                    )}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => load().catch(() => setNotice(dict.common.offline))} className={quiet}>{text.refresh}</button>
        </>
      )}

      <p aria-live="polite" className="mt-2 text-sm text-accent">{notice}</p>

      {member && !!left && (
        <form onSubmit={send} className="sticky bottom-0 flex items-end gap-2 border-t border-rule bg-ink py-3">
          <textarea name="body" required maxLength={500} rows={2} aria-label={text.message} placeholder={text.message} className={`${field} mt-0 flex-1 text-base`} />
          <button type="submit" disabled={busy} className={primary}>{text.send}</button>
        </form>
      )}
    </>
  );
}
