"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AuthForm } from "@/components/auth-form";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/locales";
import { when } from "@/lib/format";
import { field, kicker, primary, quiet, secondary, section, title } from "@/lib/ui";
import { loadBackend, useSession } from "@/lib/use-session";
import { provinces, type Category, type Province } from "@/reports/catalog";
import { clearQueue } from "@/reports/outbox";
import { deleteReport } from "@/reports/photo-actions";
import { deleteAccount } from "./actions";

type Profile = { username: string; xp: number; followers: number };
type Note = { id: number; kind: keyof Dictionary["account"]["kinds"]; report_id: number | null; debate_id: number | null; created_at: string; read_at: string | null };
type Mine = { id: number; category: Category; body: string | null; condition: "out" | "back" | null; province: Province; status: string; created_at: string };
type CheckIn = { token: string; state: "safe" | "help"; province: Province };
type Data = { profile?: Profile; today: string[]; notes: Note[]; mine: Mine[]; checkIn?: CheckIn; editor: boolean };

const havanaDay = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Havana" }).format(new Date());

async function load(): Promise<Data> {
  const client = await loadBackend();
  const [profile, today, notes, mine, checkIn, editor] = await Promise.all([
    client.rpc("my_profile"),
    client.from("xp_ledger").select("reason").eq("day", havanaDay()),
    client.from("notifications").select("id, kind, report_id, debate_id, created_at, read_at").order("created_at", { ascending: false }).limit(20),
    client.rpc("my_reports"),
    client.from("check_ins").select("token, state, province"),
    client.from("editors").select("user_id"),
  ]);
  const unread = ((notes.data ?? []) as Note[]).filter((n) => !n.read_at).map((n) => n.id);
  if (unread.length) void client.from("notifications").update({ read_at: new Date().toISOString() }).in("id", unread).then(() => {});
  return {
    profile: (profile.data as Profile[] | null)?.[0],
    today: ((today.data ?? []) as { reason: string }[]).map((row) => row.reason),
    notes: (notes.data ?? []) as Note[],
    mine: (mine.data ?? []) as Mine[],
    checkIn: (checkIn.data as CheckIn[] | null)?.[0],
    editor: !!(editor.data as unknown[] | null)?.length,
  };
}

export function AccountPanel({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  const text = dict.account;
  const { session, refresh } = useSession();
  const [data, setData] = useState<Data>();
  const [message, setMessage] = useState("");
  const [confirmation, setConfirmation] = useState("");

  const reload = useCallback(() => load().then(setData).catch(() => setMessage(dict.common.offline)), [dict]);

  useEffect(() => {
    if (session !== "signedIn") return;
    let active = true;
    load()
      .then((next) => active && setData(next))
      .catch(() => active && setMessage(dict.common.offline));
    return () => {
      active = false;
    };
  }, [session, dict]);

  if (session === "loading") return <p role="status">{dict.common.loading}</p>;
  if (session === "offline") return <p role="alert">{dict.common.offline}</p>;
  if (session === "signedOut") return <AuthForm text={text} common={dict.common} onSignedIn={refresh} />;
  if (!data) return <p role="status">{message || dict.common.loading}</p>;

  async function signOut() {
    const { error } = await (await loadBackend()).auth.signOut();
    // The session is still active: say so instead of showing the sign-in form.
    if (error) return setMessage(text.signOutFailed);
    clearQueue();
    setData(undefined);
    await refresh();
  }

  async function createProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const username = String(new FormData(event.currentTarget).get("username")).trim().toLowerCase();
    const { error } = await (await loadBackend()).from("profiles").insert({ username });
    if (error) setMessage(text.taken);
    else await reload();
  }

  async function checkIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const state = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
    const province = String(new FormData(event.currentTarget).get("province"));
    const table = (await loadBackend()).from("check_ins");
    const { error } = data?.checkIn
      ? await table.update({ state, province }).eq("token", data.checkIn.token)
      : await table.insert({ state, province });
    setMessage(error ? dict.common.error : dict.common.saved);
    await reload();
  }

  async function copyLink() {
    await navigator.clipboard.writeText(`${location.origin}/${lang}/safe/${data!.checkIn!.token}`);
    setMessage(dict.report.copied);
  }

  async function removeCheckIn(token: string) {
    const { error } = await (await loadBackend()).from("check_ins").delete().eq("token", token);
    if (error) setMessage(dict.common.error);
    else await reload();
  }

  async function removeReport(id: number) {
    if (await deleteReport(id)) await reload();
    else setMessage(dict.common.error);
  }

  async function removeAccount() {
    if (await deleteAccount()) {
      clearQueue();
      await (await loadBackend()).auth.signOut().catch(() => {});
      location.replace(`/${lang}`);
    } else setMessage(dict.common.error);
  }

  const level = Math.floor(Math.sqrt((data.profile?.xp ?? 0) / 25)) + 1;

  return (
    <>
      <div className="flex items-baseline justify-between">
        <h1 className={title}>{data.profile ? `@${data.profile.username}` : dict.nav.account}</h1>
        <button type="button" onClick={signOut} className={quiet}>{text.signOut}</button>
      </div>
      <p aria-live="polite" className="text-sm text-accent">{message}</p>
      {data.editor && (
        <Link href={`/${lang}/review`} className={`${secondary} mt-2 inline-block`}>{dict.nav.review}</Link>
      )}

      {data.profile ? (
        <p className="text-muted">
          {text.level} {level} · {data.profile.xp} {text.xp} · {data.profile.followers} {text.followers}
        </p>
      ) : (
        <form onSubmit={createProfile} className={section}>
          <h2 className="font-bold">{text.profile}</h2>
          <p className="text-sm text-muted">{text.profileHint}</p>
          <label className="mt-2 block text-sm">
            {text.username}
            <input name="username" required pattern="[A-Za-z0-9_]{3,20}" autoComplete="off" className={`${field} text-base`} />
          </label>
          <button type="submit" className={`${secondary} mt-3`}>{text.createProfile}</button>
        </form>
      )}

      <section className={section}>
        <h2 className={kicker}>{text.missions}</h2>
        <ul className="mt-2 space-y-1">
          {(
            [
              ["report", text.missionReport],
              ["confirm", text.missionConfirm],
            ] as const
          ).map(([reason, label]) => (
            <li key={reason} className="flex justify-between gap-4">
              <span>{label}</span>
              <span className={data.today.includes(reason) ? "text-accent" : "text-muted"}>
                {data.today.includes(reason) ? text.done : "—"}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <form onSubmit={checkIn} className={section}>
        <h2 className="text-lg font-bold">{text.safety}</h2>
        <p className="text-sm text-muted">{text.safetyHint}</p>
        <label className="mt-2 block text-sm">
          {dict.composer.province}
          <select name="province" required key={data.checkIn?.province} defaultValue={data.checkIn?.province ?? ""} className={field}>
            <option value="">{dict.common.choose}</option>
            {Object.entries(provinces).map(([value, name]) => (
              <option key={value} value={value}>{name}</option>
            ))}
          </select>
        </label>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <button type="submit" value="safe" className={primary}>{text.safe}</button>
          <button type="submit" value="help" className={secondary}>{text.help}</button>
        </div>
        {data.checkIn && (
          <p className="mt-3 flex flex-wrap items-center gap-4">
            <span>{data.checkIn.state === "safe" ? text.safe : text.help}</span>
            <button type="button" onClick={copyLink} className={quiet}>{text.copyLink}</button>
            <button type="button" onClick={() => removeCheckIn(data.checkIn!.token)} className={quiet}>
              {text.removeLink}
            </button>
          </p>
        )}
      </form>

      <section className={section}>
        <h2 className={kicker}>{text.notifications}</h2>
        {data.notes.length === 0 && <p className="text-muted">{text.noNotifications}</p>}
        <ul className="divide-y divide-rule">
          {data.notes.map((note) => (
            <li key={note.id} className={`py-2 ${note.read_at ? "text-muted" : ""}`}>
              {note.report_id || note.debate_id ? (
                <Link href={note.debate_id ? `/${lang}/board/${note.debate_id}` : `/${lang}/r/${note.report_id}`}>{text.kinds[note.kind]}</Link>
              ) : (
                text.kinds[note.kind]
              )}
              <span className="block text-sm text-muted">{when(lang, note.created_at)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className={section}>
        <h2 className={kicker}>{text.mine}</h2>
        {data.mine.length === 0 && <p className="text-muted">{text.none}</p>}
        <ul className="divide-y divide-rule">
          {data.mine.map((report) => (
            <li key={report.id} className="py-3">
              <p className="font-bold">
                {dict.categories[report.category]}
                {report.condition && ` · ${dict.conditions[report.condition]}`}
              </p>
              {report.body && <p className="break-words">{report.body}</p>}
              <p className="flex flex-wrap gap-3 text-sm text-muted">
                {when(lang, report.created_at)}
                {report.status !== "published" && (
                  <span className="text-accent">{report.status === "pending" ? text.pending : text.hidden}</span>
                )}
                <button type="button" onClick={() => removeReport(report.id)} className={quiet}>
                  {dict.common.delete}
                </button>
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className={section}>
        <h2 className="font-bold">{text.remove}</h2>
        <label className="mt-2 block text-sm">
          {text.removeConfirm}
          <input value={confirmation} onChange={(e) => setConfirmation(e.target.value)} autoComplete="off" className={`${field} text-base`} />
        </label>
        <button type="button" disabled={confirmation !== text.removeWord} onClick={removeAccount} className={`${secondary} mt-3`}>
          {text.remove}
        </button>
      </section>
    </>
  );
}
