"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/locales";
import { field, kicker, primary, quiet, secondary } from "@/lib/ui";
import { loadBackend, useSession } from "@/lib/use-session";
import { refreshFeed } from "./actions";
import { compress } from "./compress";
import { uploadPhoto } from "./photo-actions";
import {
  categoryGroups,
  hidesLocation,
  insideCuba,
  provinces,
  quickCategories,
  roundCoordinate,
  type Category,
  type CategoryGroup,
  type Report,
} from "./catalog";
import { enqueue, flush, queued, type Draft } from "./outbox";

type Props = { lang: Locale; dict: Dictionary; recent: Report[] };
type Position = { lat: number; lng: number };
type Mode = "quick" | "write";

export function Composer({ lang, dict, recent }: Props) {
  const text = dict.composer;
  const router = useRouter();
  const { session, userId } = useSession();
  const [mode, setMode] = useState<Mode>("write");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [category, setCategory] = useState<Category | "">("general");
  const [province, setProvince] = useState("");
  const [position, setPosition] = useState<Position | null>(null);
  const [alias, setAlias] = useState<string>();
  const [waiting, setWaiting] = useState(0);
  // The timeline comes first: the rest of the form opens on the first tap.
  const [open, setOpen] = useState(false);
  // Changes when the form is cleared, so that a late location answer is ignored.
  const draft = useRef(0);

  const send = useCallback(async (value: Omit<Draft, "owner">) => {
    const client = await loadBackend();
    return client.from("reports").insert(value);
  }, []);

  const sendWaiting = useCallback(async () => {
    if (userId && (await flush(send, userId)) > 0) {
      await refreshFeed();
      router.refresh();
    }
    setWaiting(queued().length);
  }, [router, send, userId]);

  useEffect(() => {
    if (session !== "signedIn") return;
    let active = true;
    loadBackend()
      .then((client) => client.rpc("my_profile"))
      .then(({ data }) => active && setAlias((data as { username: string }[] | null)?.[0]?.username));
    const retry = () => void sendWaiting();
    retry();
    addEventListener("online", retry);
    return () => {
      active = false;
      removeEventListener("online", retry);
    };
  }, [session, sendWaiting]);

  const similar = recent.find(
    (r) => r.category === category && r.province === province && r.trust !== "stale" && r.trust !== "disputed",
  );

  async function publish(value: Omit<Draft, "client_id" | "owner">) {
    setBusy(true);
    setMessage("");
    const complete = { ...value, client_id: crypto.randomUUID() };
    try {
      const { error, status } = await send(complete);
      if (status === 0) throw new Error("offline");
      if (error) {
        setMessage(error.message.includes("rate_limit") ? text.limit : dict.common.error);
        return false;
      }
      // Screens written text and refreshes the feed. Say "done" only afterwards,
      // so that leaving the page does not cut it short.
      await refreshFeed().catch(console.error);
      router.refresh();
      setMessage(complete.body ? text.pending : text.published);
      return true;
    } catch {
      // Rights reports are never written to the device: it may be searched.
      if (!userId || hidesLocation(complete.category as Category)) {
        setMessage(dict.common.offline);
        return false;
      }
      enqueue({ ...complete, owner: userId });
      setWaiting(queued().length);
      setMessage(text.queued);
      return true;
    } finally {
      setBusy(false);
    }
  }

  function quick(condition: "out" | "back") {
    if (!category || !province) return;
    void publish({ category, province, condition, ...(alias && signed() ? { signature: alias } : {}) });
  }

  const signature = useRef<HTMLInputElement>(null);
  const signed = () => signature.current?.checked;

  async function write(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const body = String(new FormData(element).get("body")).trim();
    const file = new FormData(element).get("photo");
    let photo: string | null = null;
    if (file instanceof File && file.size > 0 && category && !hidesLocation(category)) {
      setBusy(true);
      try {
        const form = new FormData();
        form.set("photo", await compress(file));
        photo = await uploadPhoto(form);
      } catch (error) {
        console.error(error);
      }
      setBusy(false);
      // Keep the draft, so that nothing is sent without the photo by surprise.
      if (!photo) {
        (element.elements.namedItem("photo") as HTMLInputElement).value = "";
        setMessage(text.photoFailed);
        return;
      }
    }
    const sent = await publish({
      ...(photo ? { photo } : {}),
      category,
      province,
      body,
      ...(category && !hidesLocation(category) ? position : null),
      ...(alias && signed() ? { signature: alias } : {}),
    });
    if (sent) {
      element.reset();
      draft.current += 1;
      setPosition(null);
      setOpen(false);
    }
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

  function choose(next: Mode) {
    setMode(next);
    setCategory(next === "write" ? "general" : "");
    setMessage("");
    setPosition(null);
    draft.current += 1;
  }

  if (session === "loading") return <p role="status" className="mb-6 text-muted">{dict.common.loading}</p>;
  if (session !== "signedIn") {
    return (
      <div className="mb-6 border-b border-rule pb-6">
        <Link href={`/${lang}/account`} className={`${primary} inline-block`}>
          {text.signIn}
        </Link>
      </div>
    );
  }

  const shown = mode === "quick" ? { services: quickCategories } : categoryGroups;

  return (
    <section className="mb-6 border-b border-rule pb-6">
      <div className="flex gap-4" role="group">
        {(["write", "quick"] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === value}
            onClick={() => choose(value)}
            className={`${kicker} border-b-2 py-1 ${mode === value ? "border-accent text-paper" : "border-transparent"}`}
          >
            {text[value]}
          </button>
        ))}
      </div>
      {(open || mode === "quick") && <p className="mt-2 text-sm text-muted">{mode === "quick" ? text.quickHint : text.writeHint}</p>}

      <form onSubmit={write} className="mt-3 space-y-3">
        {mode === "write" && (
          <textarea name="body" required minLength={5} maxLength={500} rows={open ? 3 : 1} onFocus={() => setOpen(true)} aria-label={text.body} placeholder={text.body} className={`${field} text-base`} />
        )}
        {(open || mode === "quick") && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm">
                {text.category}
                <select required value={category} onChange={(e) => setCategory(e.target.value as Category)} className={field}>
                  <option value="">{dict.common.choose}</option>
                  {(Object.keys(shown) as CategoryGroup[]).map((group) => (
                    <optgroup key={group} label={dict.categoryGroups[group]}>
                      {categoryGroups[group].map((value) => (
                        <option key={value} value={value}>{dict.categories[value]}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                {text.province}
                <select required value={province} onChange={(e) => setProvince(e.target.value)} className={field}>
                  <option value="">{dict.common.choose}</option>
                  {Object.entries(provinces).map(([value, name]) => (
                    <option key={value} value={value}>{name}</option>
                  ))}
                </select>
              </label>
            </div>

            {similar && (
              <p className="text-sm text-accent">
                <Link href={`/${lang}/r/${similar.id}`} className="underline underline-offset-4">{text.similar}</Link>
              </p>
            )}

            {alias && !(category && categoryGroups.rights.includes(category as never)) && (
              <label className="flex items-center gap-2 text-sm">
                <input ref={signature} type="checkbox" className="accent-accent" />
                {text.sign} (@{alias})
              </label>
            )}

            {mode === "quick" ? (
              <div className="grid grid-cols-2 gap-3">
                {(["out", "back"] as const).map((condition) => (
                  <button
                    key={condition}
                    type="button"
                    onClick={() => quick(condition)}
                    disabled={busy || !category || !province}
                    className={condition === "out" ? primary : secondary}
                  >
                    {dict.conditions[condition]}
                  </button>
                ))}
              </div>
            ) : (
              <>
                {!(category && hidesLocation(category)) && (
                  <label className="block text-sm">
                    {text.photo}
                    <input name="photo" type="file" accept="image/*" className={`${field} file:mr-3 file:border-0 file:bg-rule file:text-paper`} />
                    <span className="text-muted">{text.photoHint}</span>
                  </label>
                )}
                <p className="text-sm text-muted">{text.warning}</p>
                {!(category && hidesLocation(category)) && (
                  <button type="button" onClick={position ? () => setPosition(null) : locate} className={quiet}>
                    {position ? text.locationRemove : text.location}
                  </button>
                )}
                <div>
                  <button type="submit" disabled={busy} className={primary}>{text.publish}</button>
                </div>
              </>
            )}
          </>
        )}
      </form>

      <p aria-live="polite" className="mt-3 text-sm">
        {message}
        {waiting > 0 && <span className="text-muted"> · {waiting} {text.waiting}</span>}
      </p>
    </section>
  );
}
