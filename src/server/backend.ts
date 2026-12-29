import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { createServerAuth } from "@aws-amplifygen3/auth-js/server";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { cookies } from "next/headers";

/** Bypasses row level security. Server code only. */
export function adminClient() {
  return createClient(process.env.AMPLIFY_BACKEND_URL!, {
    awsCredentialsProvider: fromNodeProviderChain(),
  });
}

export async function currentUserId() {
  const auth = createServerAuth({
    baseUrl: `${process.env.AMPLIFY_BACKEND_URL}/auth`,
    publishableKey: process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY!,
    cookies: await cookies(),
  });
  const { data } = await auth.getUser();
  return data.user?.id;
}
