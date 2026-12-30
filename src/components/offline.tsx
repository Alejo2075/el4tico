"use client";

import { useEffect, useSyncExternalStore } from "react";

function subscribe(change: () => void) {
  addEventListener("online", change);
  addEventListener("offline", change);
  return () => {
    removeEventListener("online", change);
    removeEventListener("offline", change);
  };
}

export function Offline({ text }: { text: string }) {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);

  useEffect(() => {
    // Not in development: a cached page would hide code changes.
    if (process.env.NODE_ENV === "production") navigator.serviceWorker?.register("/sw.js");
  }, []);

  return online ? null : (
    <p role="status" className="border-b border-rule px-4 py-2 text-sm text-accent">
      {text}
    </p>
  );
}
