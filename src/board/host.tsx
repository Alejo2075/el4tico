"use client";

import { useState, type FormEvent } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/locales";
import { field, kicker, quiet, secondary } from "@/lib/ui";
import { loadBackend } from "@/lib/use-session";

export type Person = { username: string; state: "member" | "requested" | "invited" | "banned" };

type Props = { lang: Locale; dict: Dictionary; id: number; people: Person[]; open: boolean; onChange: () => Promise<void> };

/** Shown to the host only; the database refuses these calls from anyone else. */
export function HostPanel({ lang, dict, id, people, open, onChange }: Props) {
  const text = dict.board;
  const [message, setMessage] = useState("");

  async function call(name: string, values: Record<string, unknown>) {
    setMessage("");
    try {
      const result = await (await loadBackend()).rpc(name, { debate: id, ...values });
      if (result.error) {
        const reason = result.error.message;
        setMessage(reason.includes("no_such_alias") ? text.noAlias : reason.includes("rate_limit") ? text.limit : dict.common.error);
        return null;
      }
      await onChange();
      return result;
    } catch {
      setMessage(dict.common.offline);
      return null;
    }
  }

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const username = String(new FormData(element).get("username")).trim().replace(/^@/, "");
    if (await call("invite_to_debate", { username })) {
      element.reset();
      setMessage(dict.common.saved);
    }
  }

  async function copyLink(renew: boolean) {
    const result = await call("debate_link", { renew });
    if (!result) return;
    await navigator.clipboard.writeText(`${location.origin}/${lang}/board/join/${result.data}`);
    setMessage(dict.report.copied);
  }

  const requests = people.filter((p) => p.state === "requested");
  const others = people.filter((p) => p.state !== "requested");

  return (
    <details className="border-b border-rule py-3" open={requests.length > 0}>
      <summary className="cursor-pointer font-semibold">
        {text.manage}
        {requests.length > 0 && <span className="text-accent"> · {text.requests}: {requests.length}</span>}
      </summary>
      {requests.length > 0 && (
        <ul className="mt-2 divide-y divide-rule">
          {requests.map((person) => (
            <li key={person.username} className="flex flex-wrap items-center gap-3 py-2">
              <span className="font-bold">@{person.username}</span>
              <button type="button" onClick={() => call("decide_member", { username: person.username, decision: "approve" })} className={secondary}>{text.approve}</button>
              <button type="button" onClick={() => call("decide_member", { username: person.username, decision: "remove" })} className={quiet}>{text.remove}</button>
              <button type="button" onClick={() => call("decide_member", { username: person.username, decision: "ban" })} className={quiet}>{text.ban}</button>
            </li>
          ))}
        </ul>
      )}
      {open && (
        <>
          <form onSubmit={invite} className="mt-3 flex items-end gap-2">
            <label className="flex-1 text-sm">
              {text.inviteAlias}
              <input name="username" required maxLength={21} autoComplete="off" autoCapitalize="none" className={`${field} text-base`} />
            </label>
            <button type="submit" className={secondary}>{text.invite}</button>
          </form>
          <div className="mt-2 flex flex-wrap gap-4">
            <button type="button" onClick={() => copyLink(false)} className={quiet}>{text.copyLink}</button>
            <button type="button" onClick={() => copyLink(true)} className={quiet}>{text.newLink}</button>
            <button type="button" onClick={() => call("close_debate", {})} className={quiet}>{text.close}</button>
          </div>
        </>
      )}
      <p className={`${kicker} mt-3`}>{text.people}</p>
      <ul>
        {others.map((person) => (
          <li key={person.username} className="flex flex-wrap items-center gap-3 py-1 text-sm">
            <span>@{person.username}</span>
            {person.state === "invited" && <span className="text-muted">{text.invitedState}</span>}
            {person.state === "banned" ? (
              <button type="button" onClick={() => call("decide_member", { username: person.username, decision: "remove" })} className={quiet}>{text.ban} ✓</button>
            ) : (
              <>
                <button type="button" onClick={() => call("decide_member", { username: person.username, decision: "remove" })} className={quiet}>{text.remove}</button>
                <button type="button" onClick={() => call("decide_member", { username: person.username, decision: "ban" })} className={quiet}>{text.ban}</button>
              </>
            )}
          </li>
        ))}
      </ul>
      <p aria-live="polite" className="text-sm text-accent">{message}</p>
    </details>
  );
}
