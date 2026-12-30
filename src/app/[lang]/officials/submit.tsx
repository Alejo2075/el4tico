"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/locales";
import { field, secondary, section } from "@/lib/ui";
import { loadBackend, useSession } from "@/lib/use-session";

export function Submit({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  const text = dict.officials;
  const { session } = useSession();
  const [message, setMessage] = useState("");

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const source = String(form.get("source_url")).trim();
    const { error } = await (await loadBackend()).from("submissions").insert({
      kind: String(form.get("kind")),
      body: String(form.get("body")).trim(),
      ...(source ? { source_url: source } : {}),
    });
    if (error) return setMessage(dict.common.error);
    element.reset();
    setMessage(text.sent);
  }

  if (session !== "signedIn") {
    return (
      <p className={section}>
        <Link href={`/${lang}/account`} className="underline underline-offset-4">{text.signIn}</Link>
      </p>
    );
  }

  return (
    <form onSubmit={send} className={`${section} space-y-3`}>
      <select name="kind" aria-label={text.tip} className={field}>
        <option value="tip">{text.tip}</option>
        <option value="correction">{text.correction}</option>
      </select>
      <label className="block text-sm">
        {text.body}
        <textarea name="body" required minLength={10} maxLength={1500} rows={4} className={`${field} text-base`} />
      </label>
      <label className="block text-sm">
        {text.url}
        <input name="source_url" type="url" pattern="https://.*" className={`${field} text-base`} />
      </label>
      <button type="submit" className={secondary}>{text.send}</button>
      <p aria-live="polite" className="text-sm">{message}</p>
    </form>
  );
}
