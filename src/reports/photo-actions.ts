"use server";

import { randomUUID } from "node:crypto";
import { updateTag } from "next/cache";
import { adminClient, currentUserId } from "@/server/backend";
import { stripMetadata } from "@/server/jpeg";
import { photosEnabled, readPhoto, removePhotos, storePhoto } from "@/server/photos";
import { feedTag } from "./feed";

const maxBytes = 400_000;

/** Stores a compressed photo for the signed-in person and returns its key. */
export async function uploadPhoto(form: FormData) {
  const file = form.get("photo");
  const userId = await currentUserId();
  if (!userId || !photosEnabled() || !(file instanceof Blob) || file.size > maxBytes) return null;

  const clean = stripMetadata(new Uint8Array(await file.arrayBuffer()));
  if (!clean) return null;
  const slot = await adminClient().rpc("take_photo_slot", { who: userId });
  if (slot.data !== true) return null;

  const key = `photos/${randomUUID()}.jpg`;
  await storePhoto(key, clean);
  return key;
}

/** Deletes one of the signed-in person's reports together with its photo. */
export async function deleteReport(id: number) {
  const userId = await currentUserId();
  if (!userId || !Number.isSafeInteger(id)) return false;

  const { data, error } = await adminClient()
    .from("reports")
    .delete()
    .eq("id", id)
    .eq("author_id", userId)
    .select("photo");
  if (error) return false;
  const photo = (data as { photo: string | null }[])[0]?.photo;
  if (photo) await removePhotos([photo]).catch(console.error);
  updateTag(feedTag);
  return true;
}

/** Lets an editor see a photo before deciding. */
export async function reviewPhoto(id: number) {
  const userId = await currentUserId();
  if (!userId || !Number.isSafeInteger(id)) return null;
  const admin = adminClient();
  const editor = await admin.from("editors").select("user_id").eq("user_id", userId);
  if (!(editor.data as unknown[] | null)?.length) return null;

  const report = await admin.from("reports").select("photo").eq("id", id);
  const key = (report.data as { photo: string | null }[] | null)?.[0]?.photo;
  return key ? `data:image/jpeg;base64,${Buffer.from(await readPhoto(key)).toString("base64")}` : null;
}
