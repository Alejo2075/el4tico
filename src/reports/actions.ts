"use server";

import { updateTag } from "next/cache";
import { screenPendingPosts } from "@/server/screening";
import { feedTag } from "./feed";

/** Safe for anyone to call: it only screens pending posts and drops the cache. */
export async function refreshFeed() {
  try {
    await screenPendingPosts();
  } catch (error) {
    console.error(error);
  }
  updateTag(feedTag);
}
