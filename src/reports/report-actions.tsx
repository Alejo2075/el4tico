"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/locales";
import { field, primary, quiet, secondary } from "@/lib/ui";
import { loadBackend, useSession } from "@/lib/use-session";
import { refreshFeed } from "./actions";

type Props = { lang: Locale; dict: Dictionary; id: number; smsText: string };

export function ReportActions({ lang, dict, id, smsText }: Props) {
  const text = dict.report;
  const router = useRouter();
  const { session } = useSession();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function react(kind: "confirm" | "dispute" | "like") {
    setBusy(true);
    setMessage("");
    try {
      const client = await loadBackend();
      let { error, status } = await client.from("reactions").insert({ report_id: id, kind });
      // A second press takes it back.
      if (error?.code === "23505") {
        ({ error, status } = await client.from("reactions").delete().eq("report_id", id).eq("kind", kind));
      }
      if (error) {
        setMessage(status === 0 ? dict.common.offline : error.message.includes("not_allowed") ? text.own : dict.common.error);
        return;
      }
      await refreshFeed();
      router.refresh();
    } catch {
      setMessage(dict.common.offline);
    } finally {
      setBusy(false);
    }
  }

  async function copy(value: string) {
    await navigator.clipboard.writeText(value);
    setMessage(text.copied);
  }

  async function share() {
    const url = location.href;
    if (navigator.share) await navigator.share({ text: smsText, url }).catch(() => {});
    else await copy(url);
  }

  async function reply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const body = String(new FormData(element).get("body")).trim();
    setBusy(true);
    try {
      const { error } = await (await loadBackend()).from("replies").insert({ report_id: id, body });
      if (error) setMessage(dict.common.error);
      else {
        element.reset();
        setMessage(text.replySent);
        await refreshFeed();
        router.refresh();
      }
    } catch {
      setMessage(dict.common.offline);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="border-y border-rule py-4">
      {session === "signedIn" && (
        <>
          <div className="grid grid-cols-3 gap-2">
            {(["confirm", "dispute", "like"] as const).map((kind) => (
              <button key={kind} type="button" disabled={busy} onClick={() => react(kind)} className={kind === "confirm" ? primary : secondary}>
                {text[kind]}
              </button>
            ))}
          </div>
          <form onSubmit={reply} className="mt-4 flex items-end gap-2">
            <label className="flex-1 text-sm">
              {text.reply}
              <input name="body" required minLength={2} maxLength={280} className={`${field} text-base`} />
            </label>
            <button type="submit" disabled={busy} className={secondary}>{text.reply}</button>
          </form>
        </>
      )}
      {session === "signedOut" && (
        <p>
          <Link href={`/${lang}/account`} className="underline underline-offset-4">{text.signInToReact}</Link>
        </p>
      )}
      <div className="mt-4 flex gap-4">
        <button type="button" onClick={share} className={quiet}>{text.share}</button>
        <button type="button" onClick={() => copy(smsText)} className={quiet}>{text.sms}</button>
      </div>
      <p aria-live="polite" className="mt-2 text-sm">{message}</p>
    </div>
  );
}
