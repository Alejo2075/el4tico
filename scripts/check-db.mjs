// Checks the database access rules through the Data API, as real users.
// Run against the local backend only (npm run check:db); it creates users and rows.
import { createClientFromEnv } from "@aws-amplifygen3/backend-client-js";
import { createServerAdmin } from "@aws-amplifygen3/auth-js/server";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

const local = JSON.parse(readFileSync("amplify.local.json", "utf8")).local;
process.env.AMPLIFY_BACKEND_URL = local.endpoint;
process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY = "hpk_v1.local";

const sql = (query) => execFileSync("aws", ["amplifygen3", "local", "db", "query", query]).toString();
const hex = () => randomBytes(5).toString("hex");

// Email verification is on, so users are created already verified by the local admin API.
const admin = createServerAdmin({ baseUrl: `${local.endpoint}/auth` });

async function signedUpUser() {
  const client = createClientFromEnv();
  const email = `check-${hex()}@example.com`;
  const password = randomBytes(18).toString("base64");
  const created = await admin.createUser({ email, password, name: "check", data: { emailVerified: true } });
  assert.equal(created.error, null, created.error?.message);
  const signIn = await client.auth.signIn.email({ email, password });
  assert.equal(signIn.error, null, signIn.error?.message);
  return { client, id: (await client.rpc("whoami")).data };
}

const ok = (result) => (assert.equal(result.error, null, result.error?.message), result.data);
const refused = (result, why) => assert.ok(result.error, why);

const anon = createClientFromEnv();
const alice = await signedUpUser();
const bob = await signedUpUser();
const editor = await signedUpUser();
sql(`insert into public.editors (user_id) values ('${editor.id}')`);

const feed = (client, id) => client.from("report_feed").select("*").eq("id", id);
const publish = (user, fields) =>
  user.client.from("reports").insert({ province: "hab", ...fields }).select("id, status").single();

// Publishing
refused(await anon.from("reports").insert({ category: "water", province: "hab", condition: "out" }), "anon");
const quick = ok(await publish(alice, { category: "water", condition: "out", lat: 23.11359, lng: -82.36659 }));
assert.equal(quick.status, "published", "one-tap reports publish at once");
const row = ok(await feed(anon, quick.id))[0];
assert.deepEqual([Number(row.lat), Number(row.lng)], [23.12, -82.36], "location is rounded");
assert.equal(row.trust, "unverified");
const written = ok(await publish(alice, { category: "water", body: "check free text" }));
assert.equal(written.status, "pending", "free text waits");
assert.equal(ok(await feed(anon, written.id)).length, 0);
const rights = ok(await publish(alice, { category: "detention", body: "check rights", lat: 23.1, lng: -82.3 }));
assert.equal(ok(await feed(editor.client, rights.id))[0].lat, null, "no location on rights reports");
refused(await publish(alice, { category: "detention", condition: "out" }), "rights reports need text");
refused(await alice.client.from("reports").select("author_id"), "authors are not readable");
refused(await publish(alice, { category: "water", condition: "out", status: "published" }), "status");

// Review
const denied = ok(await bob.client.from("reports").update({ status: "published" }).eq("id", written.id).select("id"));
assert.equal(denied.length, 0, "only editors review");
ok(await editor.client.from("reports").update({ status: "published" }).eq("id", written.id));
assert.equal(ok(await feed(anon, written.id)).length, 1, "editor publishes");

// Reactions and trust
refused(await alice.client.from("reactions").insert({ report_id: quick.id, kind: "confirm" }), "own report");
ok(await bob.client.from("reactions").insert({ report_id: quick.id, kind: "confirm" }));
assert.equal(ok(await feed(anon, quick.id))[0].trust, "confirming");
ok(await bob.client.from("reactions").insert({ report_id: quick.id, kind: "dispute" }));
const swapped = ok(await feed(anon, quick.id))[0];
assert.deepEqual([swapped.confirmations, swapped.disputes], [0, 1], "confirm and dispute exclude each other");
assert.equal(ok(await editor.client.from("reactions").select("*")).length, 0, "reactions are private");
assert.ok(ok(await alice.client.from("notifications").select("kind")).length > 0, "author is notified");

// Replies
ok(await bob.client.from("replies").insert({ report_id: quick.id, body: "check reply" }));
assert.equal(ok(await anon.from("replies").select("id").eq("report_id", quick.id)).length, 0);
ok(await editor.client.from("replies").update({ status: "published" }).eq("report_id", quick.id));
assert.equal(ok(await feed(anon, quick.id))[0].replies, 1);

const unpublished = ok(await publish(alice, { category: "water", body: "check unpublished" }));
refused(await bob.client.from("replies").insert({ report_id: unpublished.id, body: "too early" }), "no replies before publishing");
ok(await editor.client.from("reports").update({ status: "hidden" }).eq("id", quick.id));
assert.equal(ok(await anon.from("replies").select("id").eq("report_id", quick.id)).length, 0, "replies hide with their report");
refused(await bob.client.from("replies").insert({ report_id: quick.id, body: "after takedown" }), "no replies after takedown");
ok(await editor.client.from("reports").update({ status: "published" }).eq("id", quick.id));

// Profiles, signatures, follows
const name = `check_${hex()}`;
ok(await alice.client.from("profiles").insert({ username: name }));
const spoof = ok(await publish(bob, { category: "water", condition: "back", signature: name }));
assert.equal(ok(await feed(anon, spoof.id))[0].signature, null, "nobody signs as someone else");
const signed = ok(await publish(alice, { category: "water", condition: "back", signature: name }));
assert.equal(ok(await feed(anon, signed.id))[0].signature, name);
ok(await bob.client.from("follows").insert({ username: name }));
assert.equal(ok(await anon.from("profiles").select("followers").eq("username", name))[0].followers, 1);
refused(await anon.from("profiles").select("user_id"), "profile owner ids are private");
assert.ok(ok(await alice.client.rpc("my_profile"))[0].xp > 0, "experience points");

// Check-ins
ok(await alice.client.from("check_ins").insert({ state: "safe", province: "hab" }));
const link = ok(await alice.client.from("check_ins").select("token").single()).token;
assert.equal(ok(await anon.rpc("read_check_in", { link }))[0].state, "safe");
assert.equal(ok(await anon.rpc("read_check_in", { link: randomUUID() })).length, 0);
refused(await anon.from("check_ins").select("*"), "check-ins cannot be listed");

// Editor-only content and private submissions
const official = {
  full_name: "Check Person", role: "role", institution: "institution", allegation: "a check allegation",
  alleged_by: "check source", source_url: "https://example.com", published: true,
};
refused(await bob.client.from("officials").insert(official), "only editors add officials");
ok(await editor.client.from("officials").insert(official));
refused(await editor.client.from("officials").insert({ ...official, source_url: "none" }), "source required");
refused(
  await bob.client.from("alerts").insert({ title: "check alert", body: "check body", source_url: "https://example.com" }),
  "only editors add alerts",
);
ok(await bob.client.from("submissions").insert({ kind: "tip", body: "check private tip" }));
assert.equal(ok(await bob.client.from("submissions").select("id")).length, 0, "tips are not readable back");
assert.ok(ok(await editor.client.from("submissions").select("id")).length > 0);

// Privacy and abuse limits
refused(await anon.from("profiles").select("xp"), "points are private");
refused(await anon.from("reports").select("hold_reason"), "moderation notes are private");
refused(await anon.from("reports").select("client_id"), "retry ids are private");
refused(await editor.client.from("submissions").select("user_id"), "tipsters stay anonymous");
refused(await alice.client.from("notifications").select("actor"), "who reacted is private");
ok(await editor.client.rpc("hold_reasons"));
refused(await bob.client.from("profiles").insert({ username: `check_${hex()}`, province: "nowhere" }), "province list");
const likes = async () =>
  ok(await alice.client.from("notifications").select("id").eq("kind", "like").eq("report_id", quick.id)).length;
for (let i = 0; i < 3; i++) {
  ok(await bob.client.from("reactions").insert({ report_id: quick.id, kind: "like" }));
  ok(await bob.client.from("reactions").delete().eq("report_id", quick.id).eq("kind", "like"));
}
assert.equal(await likes(), 1, "toggling does not flood the author");
const churn = await signedUpUser();
for (let i = 0; i < 10; i++) {
  const made = ok(await publish(churn, { category: "water", condition: "out" }));
  ok(await churn.client.from("reports").delete().eq("id", made.id));
}
refused(await publish(churn, { category: "water", condition: "out" }), "deleting does not reset the limit");
assert.equal(ok(await churn.client.rpc("my_reports")).length, 0);
assert.equal((await admin.deleteUser({ userId: alice.id })).error, null, "account deletion");
assert.equal(ok(await feed(anon, quick.id)).length, 0, "posts go with the account");

// Photos
const pictured = ok(await publish(bob, { category: "water", condition: "out", photo: `photos/${randomUUID()}.jpg` }));
assert.equal(pictured.status, "pending", "a photo waits for a person");
const rightsPhoto = ok(await publish(bob, { category: "protest", body: "check photo", photo: `photos/${randomUUID()}.jpg` }));
assert.equal(ok(await feed(editor.client, rightsPhoto.id))[0].photo, null, "no photos on rights reports");
refused(await publish(bob, { category: "water", body: "check path", photo: "../secret" }), "photo keys only");
refused(await bob.client.rpc("take_photo_slot", { who: bob.id }), "only the server spends upload slots");

// Rate limit under parallel requests
const burst = await signedUpUser();
const results = await Promise.all(
  Array.from({ length: 30 }, () => publish(burst, { category: "water", condition: "out" })),
);
const accepted = results.filter((r) => !r.error).length;
assert.ok(accepted <= 10, `rate limit (accepted ${accepted})`);

// Local test data: leave no officials entry behind.
sql("delete from public.officials where full_name = 'Check Person'");
console.log("database access rules: OK");
