"use server";

import { createServerAdmin } from "@aws-amplifygen3/auth-js/server";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { updateTag } from "next/cache";
import { feedTag } from "@/reports/feed";
import { adminClient, currentUserId } from "@/server/backend";
import { removePhotos } from "@/server/photos";

/** Deletes the signed-in person, and with them everything they posted. */
export async function deleteAccount() {
  const userId = await currentUserId();
  if (!userId) return false;

  const reports = await adminClient().from("reports").select("photo").eq("author_id", userId).not("photo", "is", null);
  if (reports.error) return false;
  try {
    await removePhotos((reports.data as { photo: string }[]).map((report) => report.photo));
  } catch (error) {
    console.error("Photo deletion failed", error);
    return false;
  }

  const admin = createServerAdmin({
    baseUrl: `${process.env.AMPLIFY_BACKEND_URL}/auth`,
    awsCredentialsProvider: fromNodeProviderChain(),
  });
  const { error } = await admin.deleteUser({ userId });
  if (error) {
    console.error("Account deletion failed", error.code);
    return false;
  }
  updateTag(feedTag);
  return true;
}
