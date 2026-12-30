"use server";

import { updateTag } from "next/cache";
import { screenPendingPosts } from "@/server/screening";

/** Safe for anyone to call: it only screens pending posts and drops the cache. */
export async function refreshBoard() {
  try {
    await screenPendingPosts();
  } catch (error) {
    console.error(error);
  }
  updateTag("debates");
}
