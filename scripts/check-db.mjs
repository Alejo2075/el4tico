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

// Board: debates that close
const person = async () => {
  const user = await signedUpUser();
  user.name = `check_${hex()}`;
  ok(await user.client.from("profiles").insert({ username: user.name }));
  return user;
};
const [host, guest, outsider] = [await person(), await person(), await person()];
const open = async (visibility) =>
  ok(await host.client.rpc("create_debate", { title: `check ${visibility}`, topic: "", visibility, hours: 24 }));
const seen = async (client, id) => ok(await client.from("debates").select("id").eq("id", id)).length;
const texts = async (client, id) => ok(await client.from("debate_messages").select("body").eq("debate_id", id)).map((m) => m.body);
const join = (user, debate, link) => user.client.rpc("join_debate", { debate, link });
const say = (user, debate_id, body) => user.client.from("debate_messages").insert({ debate_id, body });

refused(await anon.rpc("create_debate", { title: "check anon", topic: "", visibility: "public", hours: 24 }), "anon opens");
refused(await bob.client.rpc("create_debate", { title: "check alias", topic: "", visibility: "public", hours: 24 }), "alias needed");
refused(await host.client.rpc("create_debate", { title: "check forever", topic: "", visibility: "public", hours: 9999 }), "debates close");

const open1 = await open("public");
assert.equal(await seen(anon, open1), 0, "a public title waits for review");
refused(await join(guest, open1), "not joinable before review");
ok(await editor.client.from("debates").update({ status: "published" }).eq("id", open1));
assert.equal(await seen(anon, open1), 1);
refused(await say(guest, open1, "not a member yet"), "join before writing");
assert.equal(ok(await join(guest, open1)), "member");
ok(await say(guest, open1, "check public message"));
assert.deepEqual(await texts(anon, open1), [], "public messages wait for review");
ok(await editor.client.from("debate_messages").update({ status: "published" }).eq("debate_id", open1));
assert.deepEqual(await texts(anon, open1), ["check public message"]);
assert.equal(ok(await anon.from("debates").select("members, messages").eq("id", open1))[0].messages, 1);
refused(await anon.from("debates").select("host_id"), "host ids are private");
refused(await anon.from("debate_messages").select("author_id"), "message authors are only aliases");
refused(await host.client.from("debate_members").select("*"), "memberships are not readable directly");
refused(await host.client.from("debate_links").select("*"), "links are not readable directly");

const asked = await open("request");
ok(await editor.client.from("debates").update({ status: "published" }).eq("id", asked));
assert.equal(ok(await join(guest, asked)), "requested");
refused(await say(guest, asked, "still waiting"), "requests cannot write");
ok(await say(host, asked, "check closed message"));
assert.deepEqual(await texts(guest.client, asked), [], "requests cannot read");
assert.deepEqual(await texts(anon, asked), []);
assert.deepEqual(await texts(editor.client, asked), [], "the editor does not read closed debates");
refused(await guest.client.rpc("decide_member", { debate: asked, username: guest.name, decision: "approve" }), "host only");
refused(await guest.client.rpc("debate_link", { debate: asked }), "host only link");
assert.deepEqual(ok(await guest.client.rpc("debate_people", { debate: asked })), []);
ok(await host.client.rpc("decide_member", { debate: asked, username: guest.name, decision: "approve" }));
assert.deepEqual(await texts(guest.client, asked), ["check closed message"]);
const flagged = ok(await guest.client.from("debate_messages").select("id").eq("debate_id", asked))[0].id;
ok(await guest.client.rpc("report_message", { message: flagged }));
assert.ok(ok(await editor.client.rpc("reported_messages")).some((m) => m.id === flagged), "reports reach the editor");
ok(await guest.client.rpc("dismiss_report", { message: flagged }));
assert.ok(ok(await editor.client.rpc("reported_messages")).some((m) => m.id === flagged), "only the editor dismisses");
ok(await editor.client.rpc("dismiss_report", { message: flagged }));
ok(await guest.client.rpc("report_message", { message: flagged }));
assert.ok(!ok(await editor.client.rpc("reported_messages")).some((m) => m.id === flagged), "a reviewed report stays reviewed");
ok(await editor.client.from("debates").update({ status: "hidden" }).eq("id", asked));
assert.deepEqual(await texts(guest.client, asked), [], "a taken down debate is unreadable");
assert.equal(await seen(guest.client, asked), 0);
assert.equal(await seen(host.client, asked), 0, "also for its host");
assert.ok(!ok(await host.client.rpc("my_debates")).some((d) => d.id === asked));
ok(await editor.client.from("debates").update({ status: "published" }).eq("id", asked));
ok(await host.client.rpc("decide_member", { debate: asked, username: guest.name, decision: "ban" }));
assert.deepEqual(await texts(guest.client, asked), [], "banned members read nothing");
refused(await join(guest, asked), "banned members stay out");
ok(await guest.client.rpc("leave_debate", { debate: asked }));
refused(await join(guest, asked), "leaving does not lift a ban");

const hidden = await open("invite");
assert.equal(await seen(anon, hidden), 0);
assert.equal(await seen(outsider.client, hidden), 0, "invitation debates are not listed");
assert.equal(await seen(editor.client, hidden), 0, "nor shown to the editor");
refused(await join(outsider, hidden), "no entry without invitation");
refused(await join(outsider, hidden, randomUUID()), "no entry with a wrong link");
const invitation = ok(await host.client.rpc("debate_link", { debate: hidden }));
assert.equal(ok(await anon.rpc("debate_by_link", { link: invitation }))[0].id, hidden);
ok(await host.client.rpc("invite_to_debate", { debate: hidden, username: guest.name }));
assert.equal(await seen(guest.client, hidden), 1, "invited people see it");
refused(await say(guest, hidden, "not accepted"), "invitations are accepted first");
assert.equal(ok(await join(guest, hidden)), "member");
const fresh = ok(await host.client.rpc("debate_link", { debate: hidden, renew: true }));
refused(await join(outsider, hidden, invitation), "a revoked link is useless");
assert.equal(ok(await join(outsider, hidden, fresh)), "member");
ok(await host.client.rpc("close_debate", { debate: hidden }));
refused(await say(guest, hidden, "after closing"), "closed debates take no messages");
refused(await join(await person(), hidden, fresh), "closed debates take nobody");
assert.ok(ok(await host.client.rpc("my_debates")).some((d) => d.id === hidden && d.hosting));
assert.equal((await admin.deleteUser({ userId: host.id })).error, null);
assert.equal(await seen(anon, open1), 0, "debates go with their host");

// Free posts
assert.equal(ok(await publish(bob, { category: "general", body: "check general post" })).status, "pending");

// Local test data: leave no officials entry behind.
sql("delete from public.officials where full_name = 'Check Person'");
console.log("database access rules: OK");
