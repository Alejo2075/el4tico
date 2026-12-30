"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/locales";
import { field, kicker, primary, section } from "@/lib/ui";
import { loadBackend, useSession } from "@/lib/use-session";
import { refreshBoard } from "./actions";
import { DebateRow } from "./summary";

type Mine = {
  id: number;
  title: string;
  visibility: "public" | "request" | "invite";
  status: string;
  closes_at: string;
  members: number;
  messages: number;
  state: string;
  requests: number;
};

/** The signed-in part of the board: your debates and the form to open one. */
export function BoardPanel({ lang, dict, now }: { lang: Locale; dict: Dictionary; now: number }) {
  const text = dict.board;
  const router = useRouter();
  const { session } = useSession();
  const [mine, setMine] = useState<Mine[]>([]);
  const [alias, setAlias] = useState<string | null>();
  const [visibility, setVisibility] = useState<Mine["visibility"]>("public");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (session !== "signedIn") return;
    let active = true;
    loadBackend()
      .then((client) => Promise.all([client.rpc("my_debates"), client.rpc("my_profile")]))
      .then(([debates, profile]) => {
        if (!active) return;
        setMine((debates.data ?? []) as Mine[]);
        setAlias((profile.data as { username: string }[] | null)?.[0]?.username ?? null);
      })
      .catch(() => active && setMessage(dict.common.offline));
    return () => {
      active = false;
    };
  }, [session, dict]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setMessage("");
    try {
      const { data, error } = await (await loadBackend()).rpc("create_debate", {
        title: String(form.get("title")),
        topic: String(form.get("topic")),
        visibility,
        hours: Number(form.get("hours")),
      });
      if (error) return setMessage(error.message.includes("rate_limit") ? text.limit : dict.common.error);
      await refreshBoard().catch(console.error);
      router.push(`/${lang}/board/${data}`);
    } catch {
      setMessage(dict.common.offline);
    } finally {
      setBusy(false);
    }
  }

  if (session === "loading") return <p role="status" className="mt-4 text-muted">{dict.common.loading}</p>;
  if (session !== "signedIn") {
    return (
      <p className="mt-4">
        <Link href={`/${lang}/account`} className="underline underline-offset-4">{text.needSignIn}</Link>
      </p>
    );
  }

  return (
    <>
      {mine.length > 0 && (
        <section className="mt-6">
          <h2 className={kicker}>{text.mine}</h2>
          <ul className="divide-y divide-rule">
            {mine.map((debate) => (
              <DebateRow
                key={debate.id}
                lang={lang}
                dict={dict}
                now={now}
                debate={debate}
                note={
                  debate.state === "invited" ? text.invitedState
                  : debate.state === "requested" ? text.requested
                  : debate.requests ? `${text.requests}: ${debate.requests}`
                  : debate.status === "pending" ? text.pendingMessage
                  : undefined
                }
              />
            ))}
          </ul>
        </section>
      )}

      {alias === null && (
        <p className="mt-4">
          <Link href={`/${lang}/account`} className="underline underline-offset-4">{text.needAlias}</Link>
        </p>
      )}
      {alias && (
        <details className={section}>
          <summary className={`${primary} inline-block cursor-pointer`}>{text.start}</summary>
          <form onSubmit={create} className="mt-4 space-y-3">
            <label className="block text-sm">
              {text.name}
              <input name="title" required minLength={5} maxLength={100} className={`${field} text-base`} />
            </label>
            <label className="block text-sm">
              {text.topic}
              <textarea name="topic" maxLength={300} rows={2} className={`${field} text-base`} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm">
                {text.access}
                <select value={visibility} onChange={(e) => setVisibility(e.target.value as Mine["visibility"])} className={field}>
                  {(["public", "request", "invite"] as const).map((value) => (
                    <option key={value} value={value}>{text.visibility[value]}</option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                {text.duration}
                <select name="hours" defaultValue="24" className={field}>
                  {([24, 72, 168] as const).map((value) => (
                    <option key={value} value={value}>{text.hours[value]}</option>
                  ))}
                </select>
              </label>
            </div>
            <p className="text-sm text-muted">{text.visibilityHint[visibility]}</p>
            <button type="submit" disabled={busy} className={primary}>{text.create}</button>
          </form>
        </details>
      )}
      <p aria-live="polite" className="mt-2 text-sm text-accent">{message}</p>
    </>
  );
}
