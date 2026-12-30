"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import { secondary } from "@/lib/ui";
import { loadBackend, useSession } from "@/lib/use-session";

export function Follow({ username, text }: { username: string; text: Dictionary["profile"] }) {
  const router = useRouter();
  const { session } = useSession();
  const [following, setFollowing] = useState<boolean>();

  useEffect(() => {
    if (session !== "signedIn") return;
    let active = true;
    loadBackend()
      .then((client) => client.from("follows").select("username").eq("username", username))
      .then(({ data }) => active && setFollowing(!!(data as unknown[] | null)?.length));
    return () => {
      active = false;
    };
  }, [session, username]);

  async function toggle() {
    const table = (await loadBackend()).from("follows");
    const { error } = following ? await table.delete().eq("username", username) : await table.insert({ username });
    if (!error) {
      setFollowing(!following);
      router.refresh();
    }
  }

  if (following === undefined) return null;
  return (
    <button type="button" onClick={toggle} className={secondary}>
      {following ? text.unfollow : text.follow}
    </button>
  );
}
