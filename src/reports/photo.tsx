"use client";

import { useState } from "react";
import { quiet } from "@/lib/ui";

// Loaded only when asked for, to spare data.
export function Photo({ id, label }: { id: number; label: string }) {
  const [shown, setShown] = useState(false);
  if (!shown) {
    return (
      <button type="button" onClick={() => setShown(true)} className={`${quiet} mb-3 underline`}>
        {label}
      </button>
    );
  }
  // Already sized and compressed: next/image would add work and bytes.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/media/${id}.jpg`} alt="" className="mb-3 w-full" />;
}
