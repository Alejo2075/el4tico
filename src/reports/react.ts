import { loadBackend } from "@/lib/use-session";

export type Reaction = "confirm" | "dispute" | "like";

/** A second press takes the reaction back. */
export async function toggleReaction(id: number, kind: Reaction) {
  const client = await loadBackend();
  const added = await client.from("reactions").insert({ report_id: id, kind });
  if (added.error?.code !== "23505") return added;
  return client.from("reactions").delete().eq("report_id", id).eq("kind", kind);
}
