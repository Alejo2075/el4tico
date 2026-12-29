import { createClient } from "@aws-amplifygen3/backend-client-js";

let client: ReturnType<typeof createClient> | undefined;

/** Browser only. Imported on demand so that readers do not download the SDK. */
export function backend() {
  client ??= createClient(
    process.env.AMPLIFY_BACKEND_URL!,
    process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY!,
    // So that server actions can tell who is signed in.
    { auth: { sessionStore: "cookie" } },
  );
  return client;
}
