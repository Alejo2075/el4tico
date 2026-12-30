"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/locales";
import { kicker, primary, title } from "@/lib/ui";
import { loadBackend, useSession } from "@/lib/use-session";
import { remaining } from "./time";

type Found = { id: number; title: string; host_alias: string; closes_at: string; now: number };

export function Join({ lang, dict, link }: { lang: Locale; dict: Dictionary; link: string }) {
  const text = dict.board;
  const router = useRouter();
  const { session } = useSession();
  const [found, setFound] = useState<Found | null>();
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    loadBackend()
      .then((client) => client.rpc("debate_by_link", { link }))
      .then(({ data }) => {
        const row = (data as Omit<Found, "now">[] | null)?.[0];
        if (active) setFound(row ? { ...row, now: Date.now() } : null);
      })
      .catch(() => active && setMessage(dict.common.offline));
    return () => {
      active = false;
    };
  }, [link, dict]);

  if (found === undefined) return <p role="status" className="text-muted">{message || dict.common.loading}</p>;
  if (found === null) return <p>{text.unavailable}</p>;

  async function join() {
    const { error } = await (await loadBackend()).rpc("join_debate", { debate: found!.id, link });
    if (error) return setMessage(error.message.includes("alias_required") ? text.needAlias : dict.common.error);
    router.push(`/${lang}/board/${found!.id}`);
  }

  return (
    <>
      <p className={kicker}>{text.closesIn} {remaining(found.closes_at, found.now)}</p>
      <h1 className={`${title} break-words`}>{found.title}</h1>
      <p className="text-sm text-muted">{text.by} @{found.host_alias}</p>
      {session === "signedIn" && (
        <button type="button" onClick={() => join().catch(() => setMessage(dict.common.offline))} className={`${primary} mt-4`}>{text.join}</button>
      )}
      {session === "signedOut" && (
        <p className="mt-4">
          <Link href={`/${lang}/account`} className="underline underline-offset-4">{text.needSignIn}</Link>
        </p>
      )}
      <p aria-live="polite" className="mt-2 text-sm text-accent">
        {message}{" "}
        {message === text.needAlias && <Link href={`/${lang}/account`} className="underline underline-offset-4">{dict.nav.account}</Link>}
      </p>
    </>
  );
}
