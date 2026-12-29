"use server";

import { updateTag } from "next/cache";
import { feedTag } from "./feed";

export async function refreshFeed() {
  updateTag(feedTag);
}
