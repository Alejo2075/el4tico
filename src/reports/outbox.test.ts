import { beforeEach, describe, expect, it } from "vitest";
import { enqueue, flush, queued } from "./outbox";

const store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
} as Storage;

const draft = (id: string, owner = "me") => ({ client_id: id, owner, category: "water", province: "hab" });

describe("outbox", () => {
  beforeEach(() => store.clear());

  it("keeps everything while offline", async () => {
    enqueue(draft("a"));
    expect(await flush(async () => ({ status: 0, error: {} }), "me")).toBe(0);
    expect(queued()).toHaveLength(1);
  });

  it("sends once and drops duplicates the server already has", async () => {
    enqueue(draft("a"));
    enqueue(draft("b"));
    const sent = await flush(async (d) => ({ status: d.client_id === "a" ? 409 : 201, error: d.client_id === "a" ? {} : null }), "me");
    expect(sent).toBe(1);
    expect(queued()).toHaveLength(0);
  });

  it("never sends a draft as someone else", async () => {
    enqueue(draft("a", "other"));
    let calls = 0;
    await flush(async () => (calls++, { status: 201, error: null }), "me");
    expect(calls).toBe(0);
    expect(queued()).toHaveLength(0);
  });
});
