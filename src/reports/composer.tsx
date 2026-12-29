"use client";

import { useRef, useState, type FormEvent } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import { refreshFeed } from "./actions";
import {
  categoryGroups,
  hidesLocation,
  insideCuba,
  needsReview,
  provinces,
  roundCoordinate,
  type Category,
  type CategoryGroup,
} from "./catalog";

type Props = Pick<Dictionary, "composer" | "categories" | "categoryGroups">;
type View = "closed" | "loading" | "signedOut" | "signedIn";
type Position = { lat: number; lng: number };

const loadBackend = async () => (await import("./client")).backend();

const field = "mt-1 w-full border border-rule bg-ink px-3 py-2";
const primary = "bg-accent px-4 py-2 font-semibold text-ink disabled:opacity-50";

export function Composer({ composer: text, categories, categoryGroups: groupNames }: Props) {
  const [view, setView] = useState<View>("closed");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [category, setCategory] = useState<Category | "">("");
  const [position, setPosition] = useState<Position | null>(null);
  // Changes when the form is cleared, so that a late location answer is ignored.
  const draft = useRef(0);

  function clearDraft() {
    draft.current += 1;
    setCategory("");
    setPosition(null);
  }

  function errorText(error: { code?: string; status?: number }) {
    if (error.status === 0) return text.errors.offline;
    if (error.code === "INVALID_EMAIL_OR_PASSWORD") return text.errors.credentials;
    if (error.code?.startsWith("USER_ALREADY_EXISTS")) return text.errors.exists;
    if (error.code === "PASSWORD_TOO_SHORT") return text.errors.password;
    return text.errors.generic;
  }

  /** Runs one action at a time and turns a failed download or request into a message. */
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch (error) {
      console.error(error);
      setMessage(navigator.onLine ? text.errors.generic : text.errors.offline);
    } finally {
      setBusy(false);
    }
  }

  async function open() {
    setView("loading");
    try {
      const { data } = await (await loadBackend()).auth.getSession();
      setView(data.session ? "signedIn" : "signedOut");
    } catch (error) {
      console.error(error);
      setView("closed");
      setMessage(navigator.onLine ? text.errors.generic : text.errors.offline);
    }
  }

  function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const create = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "signUp";
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    void run(async () => {
      const client = await loadBackend();
      const { error } = create
        ? // A fixed name, so that nothing is derived from the email address.
          await client.auth.signUp.email({ email, password, name: "anon" })
        : await client.auth.signIn.email({ email, password });
      if (error) setMessage(errorText(error));
      else setView("signedIn");
    });
  }

  function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const chosen = String(form.get("category")) as Category;
    void run(async () => {
      const client = await loadBackend();
      const { error, status } = await client.from("reports").insert({
        category: chosen,
        province: String(form.get("province")),
        body: String(form.get("body")).trim(),
        ...(hidesLocation(chosen) ? {} : position),
      });
      if (error) {
        setMessage(errorText({ code: error.code, status }));
        return;
      }
      element.reset();
      clearDraft();
      setMessage(needsReview(chosen) ? text.pending : text.published);
      if (!needsReview(chosen)) await refreshFeed();
    });
  }

  function locate() {
    const asked = draft.current;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (asked !== draft.current) return;
        if (!insideCuba(coords.latitude, coords.longitude)) {
          setMessage(text.locationDenied);
          return;
        }
        setPosition({ lat: roundCoordinate(coords.latitude), lng: roundCoordinate(coords.longitude) });
      },
      () => setMessage(text.locationDenied),
    );
  }

  function signOut() {
    void run(async () => {
      const { error } = await (await loadBackend()).auth.signOut();
      if (error) {
        // The session is still active: say so instead of showing the sign-in form.
        setMessage(text.errors.signOut);
        return;
      }
      clearDraft();
      setView("signedOut");
    });
  }

  return (
    <section className="mb-6 border-b border-rule pb-6">
      {view === "closed" && (
        <button type="button" onClick={open} className={primary}>
          {text.open}
        </button>
      )}
      {view === "loading" && <p role="status" className="text-muted">{text.loading}</p>}

      {view === "signedOut" && (
        <form onSubmit={authenticate} className="space-y-3">
          <h2 className="text-lg font-bold">{text.signInTitle}</h2>
          <p className="text-sm text-muted">{text.signInHint}</p>
          <label className="block">
            {text.email}
            <input name="email" type="email" required autoComplete="email" className={field} />
          </label>
          <label className="block">
            {text.password}
            <input name="password" type="password" required minLength={10} autoComplete="current-password" className={field} />
          </label>
          <div className="flex gap-3">
            <button type="submit" value="signIn" disabled={busy} className={primary}>{text.signIn}</button>
            <button type="submit" value="signUp" disabled={busy} className="border border-rule px-4 py-2">{text.signUp}</button>
          </div>
        </form>
      )}

      {view === "signedIn" && (
        <form onSubmit={publish} className="space-y-3">
          <label className="block">
            {text.category}
            <select name="category" required value={category} onChange={(e) => setCategory(e.target.value as Category)} className={field}>
              <option value="">{text.choose}</option>
              {(Object.keys(categoryGroups) as CategoryGroup[]).map((group) => (
                <optgroup key={group} label={groupNames[group]}>
                  {categoryGroups[group].map((value) => (
                    <option key={value} value={value}>{categories[value]}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="block">
            {text.province}
            <select name="province" required defaultValue="" className={field}>
              <option value="">{text.choose}</option>
              {Object.entries(provinces).map(([value, name]) => (
                <option key={value} value={value}>{name}</option>
              ))}
            </select>
          </label>
          <label className="block">
            {text.body}
            <textarea name="body" required minLength={5} maxLength={500} rows={3} className={field} />
          </label>
          <p className="text-sm text-muted">{text.warning}</p>
          {category && needsReview(category) && <p className="text-sm text-accent">{text.reviewNotice}</p>}
          {!(category && hidesLocation(category)) && (
            <button
              type="button"
              onClick={position ? () => setPosition(null) : locate}
              className="block text-sm underline"
            >
              {position ? text.locationRemove : text.location}
            </button>
          )}
          <div className="flex justify-between">
            <button type="submit" disabled={busy} className={primary}>{text.publish}</button>
            <button type="button" onClick={signOut} disabled={busy} className="text-sm text-muted">{text.signOut}</button>
          </div>
        </form>
      )}

      <p aria-live="polite" className="mt-3 text-sm">{message}</p>
    </section>
  );
}
