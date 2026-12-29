// Checks the report access rules through the Data API, as real users.
// Run against the local backend only (npm run check:db); it creates a user and some reports.
import { createClientFromEnv } from "@aws-amplifygen3/backend-client-js";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

const local = JSON.parse(readFileSync("amplify.local.json", "utf8")).local;
process.env.AMPLIFY_BACKEND_URL = local.endpoint;
process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY = "hpk_v1.local";

async function signedUpUser() {
  const client = createClientFromEnv();
  const { error } = await client.auth.signUp.email({
    email: `check-${randomBytes(6).toString("hex")}@example.com`,
    password: randomBytes(18).toString("base64"),
    name: "check",
  });
  assert.equal(error, null, error?.message);
  return client;
}

const anon = createClientFromEnv();
const user = await signedUpUser();

const columns = "id, category, body, province, lat, lng, status, created_at";
const marker = `check ${randomBytes(6).toString("hex")}`;
const insert = (client, fields) =>
  client.from("reports").insert({ body: marker, province: "hab", ...fields });

assert.ok((await insert(anon, { category: "water" })).error, "signed-out users cannot publish");
assert.equal((await insert(user, { category: "water", lat: 23.11359, lng: -82.36659 })).error, null);
assert.equal((await insert(user, { category: "detention", lat: 23.1, lng: -82.3 })).error, null);
assert.equal((await insert(user, { category: "strike_damage" })).error, null);
assert.ok((await insert(user, { category: "water", status: "published" })).error, "status is not writable");

const visible = await anon.from("reports").select(columns).eq("body", marker);
assert.equal(visible.error, null, visible.error?.message);
assert.deepEqual(visible.data.map((r) => r.category), ["water"], "reviewed categories stay private");
assert.equal(Number(visible.data[0].lat), 23.12, "latitude is rounded");
assert.equal(Number(visible.data[0].lng), -82.36, "longitude is rounded");

assert.ok((await anon.from("reports").select("author_id")).error, "authors are not readable");
assert.ok((await user.from("reports").select("author_id")).error, "authors are not readable when signed in");

let limited = false;
for (let i = 0; i < 12 && !limited; i++) {
  limited = Boolean((await insert(user, { category: "water" })).error);
}
assert.ok(limited, "publishing is rate limited");

const burst = await signedUpUser();
const results = await Promise.all(Array.from({ length: 30 }, () => insert(burst, { category: "water" })));
const accepted = results.filter((r) => !r.error).length;
assert.ok(accepted <= 10, `rate limit holds under parallel requests (accepted ${accepted})`);

console.log("report access rules: OK");
