// P02/P03 security & integrity tests: channels, messages, replies, mentions,
// message→task conversion, notifications, activity, deadline reminders.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
const U = {};
async function asRole(role, uid, sql, params = []) {
  await db.query("begin");
  try {
    await db.query(`set local role ${role}`);
    if (uid) await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: uid, role })]);
    const res = await db.query(sql, params);
    await db.query("commit");
    return res;
  } catch (e) {
    await db.query("rollback");
    throw e;
  }
}
const as = (n, sql, p) => asRole("authenticated", U[n], sql, p);
const asAnon = (sql, p) => asRole("anon", null, sql, p);
const one = async (n, sql, p) => (await as(n, sql, p)).rows[0];
const notifs = async (n, type) =>
  (await db.query("select * from public.notifications where recipient_id = $1 and ($2::text is null or type::text = $2)", [U[n], type ?? null])).rows;

let wsA, wsB, projA, general, projChannel, generalB;

before(async () => {
  await db.connect();
  for (const n of ["fauzan", "rizky", "syawal", "outsider"]) {
    const { rows } = await db.query("insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id",
      [`${n}@p02.test`, JSON.stringify({ full_name: n[0].toUpperCase() + n.slice(1) })]);
    U[n] = rows[0].id;
  }
  wsA = (await one("fauzan", "select public.create_workspace('NEXA Competition Team') id")).id;
  wsB = (await one("outsider", "select public.create_workspace('Rival Team') id")).id;
  for (const n of ["rizky", "syawal"]) {
    const t = (await one("fauzan", "select token from public.create_workspace_invite($1)", [wsA])).token;
    await as(n, "select public.accept_workspace_invite($1)", [t]);
  }
});
after(async () => db.end());

test("CHANNELS: workspace gets #general + #announcements; project gets its own channel", async () => {
  const r = await as("rizky", "select name, is_default, project_id from public.channels where workspace_id = $1 order by name", [wsA]);
  assert.deepEqual(r.rows.map((x) => x.name), ["announcements", "general"]);
  general = (await one("rizky", "select id from public.channels where workspace_id = $1 and name = 'general'", [wsA])).id;
  projA = (await one("fauzan", "insert into public.projects (workspace_id, name, competition_name) values ($1, 'GEMASTIK XIX — Bisnis TIK', 'GEMASTIK XIX') returning id", [wsA])).id;
  const pc = await one("rizky", "select id, name, project_id from public.channels where project_id = $1", [projA]);
  assert.equal(pc.name, "gemastik-xix");
  projChannel = pc.id;
  generalB = (await db.query("select id from public.channels where workspace_id = $1 and name = 'general'", [wsB])).rows[0].id;
});

test("CHANNELS: only owners/admins manage; default & project channels protected; outsiders blind", async () => {
  await assert.rejects(as("rizky", "insert into public.channels (workspace_id, name) values ($1, 'random')", [wsA]), /row-level security/);
  const c = await one("fauzan", "insert into public.channels (workspace_id, name, description) values ($1, 'ui-ux', 'Design talk') returning id, created_by", [wsA]);
  assert.equal(c.created_by, U.fauzan);
  await assert.rejects(as("fauzan", "insert into public.channels (workspace_id, name) values ($1, 'Bad Name!')", [wsA]), /check constraint/);
  await assert.rejects(as("fauzan", "insert into public.channels (workspace_id, name) values ($1, 'ui-ux')", [wsA]), /duplicate key/);
  await assert.rejects(as("fauzan", "update public.channels set name = 'lobby' where id = $1", [general]), /cannot be renamed/);
  assert.equal((await as("fauzan", "delete from public.channels where id = $1", [general])).rowCount, 0);
  assert.equal((await as("fauzan", "delete from public.channels where id = $1", [projChannel])).rowCount, 0);
  assert.equal((await as("rizky", "update public.channels set description = 'x' where id = $1", [c.id])).rowCount, 0);
  assert.equal((await as("fauzan", "update public.channels set name = 'design' where id = $1", [c.id])).rowCount, 1);
  assert.equal((await as("fauzan", "delete from public.channels where id = $1", [c.id])).rowCount, 1);
  assert.equal((await as("outsider", "select 1 from public.channels where workspace_id = $1", [wsA])).rowCount, 0);
  await assert.rejects(as("fauzan", "insert into public.channels (workspace_id, name, project_id) values ($1, 'sneaky', $2)", [wsA, projA]), /permission denied/);
});

let msg1, msg2;
test("MESSAGES: members send as themselves; impersonation & outsiders blocked", async () => {
  msg1 = (await one("fauzan", "select public.send_message($1, $2) id", [general, "Kita harus menyelesaikan desain landing page sebelum tanggal 15."])).id;
  const row = (await db.query("select sender_id, workspace_id from public.messages where id = $1", [msg1])).rows[0];
  assert.equal(row.sender_id, U.fauzan);
  assert.equal(row.workspace_id, wsA);
  await assert.rejects(as("rizky", "insert into public.messages (channel_id, body, sender_id) values ($1, 'I am Fauzan', $2)", [general, U.fauzan]), /permission denied/);
  await assert.rejects(as("outsider", "select public.send_message($1, 'hi')", [general]), /row-level security/);
  assert.equal((await as("outsider", "select 1 from public.messages where channel_id = $1", [general])).rowCount, 0);
  await assert.rejects(asAnon("select * from public.messages"), /permission denied/);
  await assert.rejects(as("rizky", "select public.send_message($1, '   ')", [general]), /messages_body_check/);
});

test("REPLIES: must reference a live message in the same channel", async () => {
  msg2 = (await one("rizky", "select public.send_message($1, 'Siap, aku handle hero section', $2) id", [general, msg1])).id;
  await assert.rejects(as("rizky", "select public.send_message($1, 'cross reply', $2)", [projChannel, msg1]), /same channel/);
  const outsiderMsg = (await one("outsider", "select public.send_message($1, 'secret') id", [generalB])).id;
  await assert.rejects(as("fauzan", "select public.send_message($1, 'peek', $2)", [general, outsiderMsg]), /same channel/);
});

test("MENTIONS: only workspace members; notification created once; no self-notify", async () => {
  await assert.rejects(as("fauzan", "select public.send_message($1, '@Outsider hi', null, $2)", [general, [U.outsider]]), /only mention members/);
  const m = (await one("fauzan", "select public.send_message($1, '@Rizky bisa bantu review prototype kita hari ini?', null, $2) id", [general, [U.rizky, U.fauzan]])).id;
  const n = await notifs("rizky", "MESSAGE_MENTIONED");
  assert.equal(n.length, 1);
  assert.match(n[0].link, new RegExp(`/chat/${general}\\?m=${m}`));
  assert.equal((await notifs("fauzan", "MESSAGE_MENTIONED")).length, 0, "self-mention does not notify");
  // editing keeps the mention → no duplicate notification
  await as("fauzan", "select public.edit_message($1, '@Rizky bisa bantu review prototype besok?', $2)", [m, [U.rizky]]);
  assert.equal((await notifs("rizky", "MESSAGE_MENTIONED")).length, 1);
  await as("rizky", "update public.account_preferences set preferences = jsonb_set(preferences, '{notifications,messageMentions}', 'false'::jsonb) where user_id = $1", [U.rizky]);
  const next = (await one("fauzan", "select public.send_message($1, '@Rizky mention setelah opt-out', null, $2) id", [general, [U.rizky]])).id;
  assert.ok(next);
  assert.equal((await notifs("rizky", "MESSAGE_MENTIONED")).length, 1, "disabled message mention preference is respected");
  assert.equal((await as("outsider", "update public.account_preferences set preferences = '{}' where user_id = $1", [U.rizky])).rowCount, 0, "users can only change their own preferences");
  assert.equal((await as("outsider", "select 1 from public.account_preferences where user_id = $1", [U.rizky])).rowCount, 0, "preferences are private");
  // mention rows can't be forged on someone else's message
  await assert.rejects(as("rizky", "insert into public.message_mentions (message_id, mentioned_user_id) values ($1, $2)", [m, U.syawal]), /row-level security|Only the sender/);
});

test("EDIT/DELETE: own messages only; admins may delete; soft delete keeps reply chain", async () => {
  await assert.rejects(as("rizky", "select public.edit_message($1, 'hacked')", [msg1]), /own messages/);
  await as("fauzan", "select public.edit_message($1, 'Landing page harus beres sebelum tanggal 15 ya!')", [msg1]);
  assert.ok((await db.query("select edited_at from public.messages where id = $1", [msg1])).rows[0].edited_at);
  assert.equal((await as("syawal", "update public.messages set deleted_at = now() where id = $1", [msg2])).rowCount, 0, "member can't delete others'");
  const del = await as("fauzan", "update public.messages set deleted_at = now() where id = $1 returning body, deleted_at", [msg2]);
  assert.equal(del.rows[0].body, "");
  await assert.rejects(as("fauzan", "update public.messages set sender_id = $2 where id = $1", [msg1, U.rizky]), /permission denied/);
  await assert.rejects(as("fauzan", "delete from public.messages where id = $1", [msg1]), /permission denied/);
  await assert.rejects(as("rizky", "select public.send_message($1, 'reply to deleted', $2)", [general, msg2]), /same channel/);
});

let convertedTask;
test("CONVERT: message → task requires same-workspace project; link is immutable", async () => {
  convertedTask = (await one("rizky",
    "insert into public.tasks (project_id, title, source_message_id, assignee_id) values ($1, 'Desain landing page', $2, $3) returning id, source_message_id",
    [projA, msg1, U.syawal]));
  assert.equal(convertedTask.source_message_id, msg1);
  const projB = (await one("outsider", "insert into public.projects (workspace_id, name) values ($1, 'Rival project') returning id", [wsB])).id;
  await assert.rejects(as("outsider", "insert into public.tasks (project_id, title, source_message_id) values ($1, 'Steal', $2)", [projB, msg1]), /same workspace/);
  await as("fauzan", "update public.tasks set source_message_id = null where id = $1", [convertedTask.id]);
  assert.equal((await db.query("select source_message_id from public.tasks where id = $1", [convertedTask.id])).rows[0].source_message_id, msg1);
  assert.equal((await notifs("syawal", "TASK_ASSIGNED")).length, 1, "assignment notification");
});

test("NOTIFICATIONS: status/comment/mention events; recipients only; read-state own only", async () => {
  await as("syawal", "update public.tasks set status = 'in_progress' where id = $1", [convertedTask.id]);
  assert.equal((await notifs("rizky", "TASK_STATUS_UPDATED")).length, 1, "creator notified");
  assert.equal((await notifs("syawal", "TASK_STATUS_UPDATED")).length, 0, "actor not notified");
  await as("fauzan", "insert into public.task_comments (task_id, body, mentioned_user_ids) values ($1, '@Rizky cek ya', $2)", [convertedTask.id, [U.rizky]]);
  assert.equal((await notifs("rizky", "TASK_MENTIONED")).length, 1);
  assert.equal((await notifs("rizky", "TASK_COMMENTED")).length, 0, "mentioned user gets mention, not a duplicate comment notif");
  assert.equal((await notifs("syawal", "TASK_COMMENTED")).length, 1);
  await assert.rejects(as("fauzan", "insert into public.task_comments (task_id, body, mentioned_user_ids) values ($1, 'x', $2)", [convertedTask.id, [U.outsider]]), /only mention members/);

  const mine = await as("rizky", "select id, recipient_id from public.notifications");
  assert.ok(mine.rowCount >= 3 && mine.rows.every((r) => r.recipient_id === U.rizky), "only own notifications visible");
  const syawalN = (await notifs("syawal"))[0].id;
  assert.equal((await as("rizky", "update public.notifications set read_at = now() where id = $1", [syawalN])).rowCount, 0);
  await assert.rejects(as("rizky", "update public.notifications set recipient_id = $1", [U.rizky]), /permission denied/);
  await assert.rejects(as("rizky", "insert into public.notifications (recipient_id, type, title, entity_type, deduplication_key) values ($1, 'TASK_ASSIGNED', 'x', 'task', 'x')", [U.syawal]), /permission denied/);
  await assert.rejects(as("rizky", "select public.notify($1, $2, 'TASK_ASSIGNED', 't', null, 'task', null, null, 'k')", [U.syawal, wsA]), /permission denied/);
  const all = await as("rizky", "update public.notifications set read_at = now() where read_at is null returning id");
  assert.ok(all.rowCount >= 3);
  assert.equal((await as("rizky", "select count(*)::int c from public.notifications where read_at is null")).rows[0].c, 0);
  assert.equal((await as("outsider", "select 1 from public.notifications")).rowCount, 0);
});

test("INVITATION: email invite notifies an existing account with a working link", async () => {
  await db.query("insert into auth.users (email, raw_user_meta_data) values ('newbie@p02.test', '{}')");
  const { rows } = await db.query("select id from public.profiles where email = 'newbie@p02.test'");
  U.newbie = rows[0].id;
  const inv = await one("fauzan", "select * from public.create_workspace_invite($1, 'member', 'newbie@p02.test')", [wsA]);
  const n = await notifs("newbie", "WORKSPACE_INVITATION");
  assert.equal(n.length, 1);
  assert.equal(n[0].link, `/invite/${inv.token}`);
});

test("REMINDERS: idempotent, skip done tasks, only members, secured entry point", async () => {
  const today = (await db.query("select (now() at time zone 'Asia/Jakarta')::date d")).rows[0].d;
  await as("fauzan", "update public.tasks set due_date = $2, status = 'todo' where id = $1", [convertedTask.id, today]);
  const doneTask = (await one("fauzan", "insert into public.tasks (project_id, title, assignee_id, due_date, status) values ($1, 'Already done', $2, $3, 'done') returning id", [projA, U.syawal, today])).id;
  await as("fauzan", "update public.projects set submission_deadline = now() + interval '5 hours' where id = $1", [projA]);
  await as("fauzan", "insert into public.project_milestones (project_id, title, due_date) values ($1, 'Proposal finalized', $2)", [projA, today]);

  const first = (await db.query("select public.generate_deadline_reminders() n")).rows[0].n;
  const second = (await db.query("select public.generate_deadline_reminders() n")).rows[0].n;
  assert.ok(first >= 1 + 3 + 3, `first run created ${first}`);
  assert.equal(second, 0, "second run creates nothing (idempotent)");
  const taskDue = await notifs("syawal", "TASK_DEADLINE_APPROACHING");
  assert.equal(taskDue.length, 1);
  assert.ok(!taskDue.some((n) => n.entity_id === doneTask), "done tasks skipped");
  assert.equal((await notifs("outsider", "PROJECT_DEADLINE_APPROACHING")).filter((n) => n.workspace_id === wsA).length, 0);
  assert.equal((await notifs("rizky", "MILESTONE_DEADLINE_APPROACHING")).length, 1);

  await assert.rejects(as("rizky", "select public.generate_deadline_reminders()"), /permission denied/);
  await assert.rejects(asAnon("select public.run_scheduled_reminders('x')"), /Unauthorized/);
  const secret = "s3cret-for-tests-0123456789abcdef-xyz";
  await db.query("insert into private.scheduler_secrets (name, secret_hash) values ('deadline_reminders', encode(extensions.digest($1, 'sha256'), 'hex'))", [secret]);
  await assert.rejects(asAnon("select public.run_scheduled_reminders($1)", [secret + "x"]), /Unauthorized/);
  assert.equal((await asAnon("select public.run_scheduled_reminders($1) n", [secret])).rows[0].n, 0);
  await assert.rejects(asAnon("select * from private.scheduler_secrets"), /permission denied/);
});

test("ACTIVITY: new event types recorded, isolated per workspace", async () => {
  const a = await as("rizky", "select action from public.activity_log where workspace_id = $1", [wsA]);
  const actions = new Set(a.rows.map((r) => r.action));
  for (const k of ["message.sent", "member.invited", "task.created_from_message", "task.due_changed", "project.deadline_changed", "channel.created"]) {
    assert.ok(actions.has(k), `missing ${k}`);
  }
  const sent = a.rows.filter((r) => r.action === "message.sent").length;
  assert.ok(sent <= 4, "message activity is throttled");
  assert.equal((await as("outsider", "select 1 from public.activity_log where workspace_id = $1", [wsA])).rowCount, 0);
});

test("MEMBERSHIP: removed member loses chat access immediately", async () => {
  await as("fauzan", "select public.remove_workspace_member($1, $2)", [wsA, U.syawal]);
  assert.equal((await as("syawal", "select 1 from public.messages where workspace_id = $1", [wsA])).rowCount, 0);
  await assert.rejects(as("syawal", "select public.send_message($1, 'still here?')", [general]), /row-level security/);
  const acts = await db.query("select 1 from public.activity_log where workspace_id = $1 and action = 'member.removed'", [wsA]);
  assert.equal(acts.rowCount, 1);
});

test("WORKSPACE DELETE: cascades chat, notifications and activity cleanly", async () => {
  await as("fauzan", "delete from public.workspaces where id = $1", [wsA]);
  assert.equal((await db.query("select count(*)::int c from public.messages where workspace_id = $1", [wsA])).rows[0].c, 0);
  assert.equal((await db.query("select count(*)::int c from public.notifications where workspace_id = $1", [wsA])).rows[0].c, 0);
});
