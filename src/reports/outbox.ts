// Reports written without a connection wait here and are sent later, once.
export type Draft = {
  client_id: string;
  /** Who wrote it. A draft is only ever sent by that account. */
  owner: string;
  category: string;
  province: string;
  body?: string;
  condition?: "out" | "back";
  lat?: number;
  lng?: number;
  signature?: string;
  photo?: string;
};

const key = "outbox";

export function queued(): Draft[] {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "[]");
  } catch {
    return [];
  }
}

function save(drafts: Draft[]) {
  localStorage.setItem(key, JSON.stringify(drafts));
}

export function enqueue(draft: Draft) {
  save([...queued(), draft]);
}

export function clearQueue() {
  localStorage.removeItem(key);
}

type Send = (draft: Omit<Draft, "owner">) => Promise<{ status: number; error: { code?: string } | null }>;

/** Keeps what could not be sent. A duplicate client_id means it already arrived. */
export async function flush(send: Send, userId: string) {
  // Drafts left by another account on this device are discarded, never sent.
  save(queued().filter((d) => d.owner === userId));
  let sent = 0;
  for (const draft of queued()) {
    const values: Partial<Draft> = { ...draft };
    delete values.owner;
    const { status, error } = await send(values as Omit<Draft, "owner">);
    if (status === 0 || status >= 500 || status === 401) break;
    save(queued().filter((d) => d.client_id !== draft.client_id));
    if (!error) sent += 1;
  }
  return sent;
}
