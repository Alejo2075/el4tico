"use client";

import { useCallback, useEffect, useState } from "react";

export const loadBackend = async () => (await import("./client")).backend();

export type Session = "loading" | "signedOut" | "signedIn" | "offline";

export function useSession() {
  const [session, setSession] = useState<Session>("loading");
  const [userId, setUserId] = useState<string>();

  const refresh = useCallback(async () => {
    try {
      const { data } = await (await loadBackend()).auth.getSession();
      setUserId(data.session?.user.id);
      setSession(data.session ? "signedIn" : "signedOut");
    } catch (error) {
      console.error(error);
      setSession("offline");
    }
  }, []);

  useEffect(() => {
    let active = true;
    loadBackend()
      .then((client) => client.auth.getSession())
      .then(({ data }) => {
        if (!active) return;
        setUserId(data.session?.user.id);
        setSession(data.session ? "signedIn" : "signedOut");
      })
      .catch(() => active && setSession("offline"));
    return () => {
      active = false;
    };
  }, []);

  return { session, userId, refresh };
}
