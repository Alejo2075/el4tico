"use server";

import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { createServerAdmin, createServerAuth } from "@aws-amplifygen3/auth-js/server";
import { cookies } from "next/headers";
import { updateTag } from "next/cache";
import { feedTag } from "@/reports/feed";

/** Deletes the signed-in person, and with them everything they posted. */
export async function deleteAccount() {
  const baseUrl = `${process.env.AMPLIFY_BACKEND_URL}/auth`;
  const auth = createServerAuth({
    baseUrl,
    publishableKey: process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY!,
    cookies: await cookies(),
  });
  const { data } = await auth.getUser();
  if (!data.user) return false;

  const admin = createServerAdmin({ baseUrl, awsCredentialsProvider: fromNodeProviderChain() });
  const { error } = await admin.deleteUser({ userId: data.user.id });
  if (error) {
    console.error("Account deletion failed", error.code);
    return false;
  }
  updateTag(feedTag);
  return true;
}
