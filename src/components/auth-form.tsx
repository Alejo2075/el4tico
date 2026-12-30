"use client";

import { useState, type FormEvent } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import { loadBackend } from "@/lib/use-session";
import { field, primary, secondary, title } from "@/lib/ui";

type Props = { text: Dictionary["account"]; common: Dictionary["common"]; onSignedIn: () => void };

export function AuthForm({ text, common, onSignedIn }: Props) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  function errorText(error: { code?: string; status?: number }) {
    if (error.status === 0) return common.offline;
    if (error.code === "INVALID_EMAIL_OR_PASSWORD") return text.credentials;
    if (error.code === "EMAIL_NOT_VERIFIED") return text.unverified;
    if (error.code === "PASSWORD_TOO_SHORT") return text.short;
    return common.error;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const create = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "signUp";
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    setBusy(true);
    setMessage("");
    try {
      const client = await loadBackend();
      if (create) {
        // A fixed name, so that nothing is derived from the email address.
        const { data, error } = await client.auth.signUp.email({
          email,
          password,
          name: "anon",
          callbackURL: `${location.origin}${location.pathname}`,
        });
        if (error) setMessage(errorText(error));
        else if (data && "token" in data && data.token) onSignedIn();
        else setMessage(text.checkEmail);
      } else {
        const { error } = await client.auth.signIn.email({ email, password });
        if (error) setMessage(errorText(error));
        else onSignedIn();
      }
    } catch (error) {
      console.error(error);
      setMessage(navigator.onLine ? common.error : common.offline);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <h1 className={title}>{text.signInTitle}</h1>
      <p className="text-sm text-muted">{text.hint}</p>
      <label className="block">
        {text.email}
        <input name="email" type="email" required autoComplete="email" className={field} />
      </label>
      <label className="block">
        {text.password}
        <input name="password" type="password" required minLength={10} autoComplete="current-password" className={field} />
      </label>
      <div className="flex gap-3">
        <button type="submit" value="signIn" disabled={busy} className={primary}>
          {text.signIn}
        </button>
        <button type="submit" value="signUp" disabled={busy} className={secondary}>
          {text.signUp}
        </button>
      </div>
      <p aria-live="polite" className="text-sm">
        {message}
      </p>
    </form>
  );
}
