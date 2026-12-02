// Security & integrity tests for the database layer.
// Run via `npm run test:db` (spins up a throwaway local PostgreSQL).
// Every query runs as the `authenticated` (or `anon`) role with JWT claims,
// exactly like PostgREST does on Supabase, so RLS and grants are exercised.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
const U = {}; // user ids

async function asRole(role, uid, sql, params = []) {
  await db.query("begin");
  try {
    await db.query(`set local role ${role}`);
    if (uid) {
      await db.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: uid, role }),
      ]);
    }
    const res = await db.query(sql, params);
    await db.query("commit");
    return res;
  } catch (e) {
    await db.query("rollback");
    throw e;
  }
}
const as = (name, sql, params) => asRole("authenticated", U[name], sql, params);
const asAnon = (sql, params) => asRole("anon", null, sql, params);
const rejects = (p, re) => assert.rejects(p, re);

async function signUp(name, email) {
  const { rows } = await db.query(
    "insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id",
    [email, JSON.stringify({ full_name: name[0].toUpperCase() + name.slice(1) })],
  );
  U[name] = rows[0].id;
}

let wsA, wsB, projA, projB, inviteToken;

before(async () => {
  await db.connect();
  for (const n of ["alice", "bob", "carol", "dave", "eve"]) await signUp(n, `${n}@campus.ac.id`);
});
after(async () => db.end());

test("AUTH: sign-up creates a profile with name from metadata", async () => {
  const { rows } = await db.query("select full_name, email from public.profiles where id = $1", [U.alice]);
  assert.equal(rows[0].full_name, "Alice");
  assert.equal(rows[0].email, "alice@campus.ac.id");
});

test("WORKSPACE: create via RPC makes caller owner; direct insert is blocked", async () => {
  wsA = (await as("alice", "select public.create_workspace('NEXA Competition Team', '🚀', 'violet') id")).rows[0].id;
  wsB = (await as("dave", "select public.create_workspace('Other Team') id")).rows[0].id;
  const m = await as("alice", "select role from public.workspace_members where workspace_id = $1", [wsA]);
  assert.deepEqual(m.rows, [{ role: "owner" }]);
  await rejects(as("alice", "insert into public.workspaces (name) values ('Sneaky')"), /permission denied/);
  await rejects(as("alice", "select public.create_workspace('x')"), /check constraint/);
});

test("SECURITY: outsiders cannot see another workspace", async () => {
  const r = await as("dave", "select id from public.workspaces where id = $1", [wsA]);
  assert.equal(r.rowCount, 0);
  const m = await as("dave", "select 1 from public.workspace_members where workspace_id = $1", [wsA]);
  assert.equal(m.rowCount, 0);
  const p = await as("dave", "select id from public.profiles where id = $1", [U.alice]);
  assert.equal(p.rowCount, 0, "profiles of non-teammates are hidden");
});

test("SECURITY: anon cannot read any table", async () => {
  await rejects(asAnon("select * from public.workspaces"), /permission denied/);
  await rejects(asAnon("select * from public.tasks"), /permission denied/);
});

test("INVITES: only owners/admins invite; token is returned once and hash is unreadable", async () => {
  const r = await as("alice", "select * from public.create_workspace_invite($1, 'admin', null, 72)", [wsA]);
  inviteToken = r.rows[0].token;
  assert.match(inviteToken, /^[0-9a-f]{48}$/);
  await rejects(as("alice", "select token_hash from public.workspace_invites"), /permission denied/);
  const vis = await as("alice", "select id, role from public.workspace_invites where workspace_id = $1", [wsA]);
  assert.equal(vis.rowCount, 1);
  await rejects(as("dave", "select * from public.create_workspace_invite($1)", [wsA]), /Only owners and admins/);
  await rejects(as("alice", "insert into public.workspace_invites (workspace_id, token_hash, expires_at) values ($1, 'x', now())", [wsA]), /permission denied/);
  await rejects(as("alice", "select * from public.create_workspace_invite($1, 'owner')", [wsA]), /Invalid role/);
});

test("INVITES: preview works for token holders; invalid tokens reveal nothing", async () => {
  const p = await asAnon("select * from public.get_invite_preview($1)", [inviteToken]);
  assert.equal(p.rows[0].status, "valid");
  assert.equal(p.rows[0].workspace_name, "NEXA Competition Team");
  assert.equal(p.rows[0].inviter_name, "Alice");
  const bad = await asAnon("select * from public.get_invite_preview($1)", ["0".repeat(48)]);
  assert.equal(bad.rows[0].status, "invalid");
  assert.equal(bad.rows[0].workspace_name, null);
});

test("INVITES: accept joins with invited role; duplicate membership is prevented", async () => {
  const r = await as("bob", "select public.accept_workspace_invite($1) ws", [inviteToken]);
  assert.equal(r.rows[0].ws, wsA);
  const m = await as("bob", "select role from public.workspace_members where workspace_id = $1 and user_id = $2", [wsA, U.bob]);
  assert.equal(m.rows[0].role, "admin");
  await rejects(as("bob", "select public.accept_workspace_invite($1)", [inviteToken]), /already a member/);
  await rejects(as("alice", "select public.accept_workspace_invite($1)", [inviteToken]), /already a member/);
});

test("INVITES: admin cannot invite admins; email-restricted invites enforce email & single use", async () => {
  await rejects(as("bob", "select * from public.create_workspace_invite($1, 'admin')", [wsA]), /Only the owner can invite admins/);
  const t = (await as("bob", "select token from public.create_workspace_invite($1, 'member', 'Carol@Campus.ac.id')", [wsA])).rows[0].token;
  await rejects(as("eve", "select public.accept_workspace_invite($1)", [t]), /different email/);
  await as("carol", "select public.accept_workspace_invite($1)", [t]);
  const p = await asAnon("select status from public.get_invite_preview($1)", [t]);
  assert.equal(p.rows[0].status, "used");
  await rejects(as("alice", "select * from public.create_workspace_invite($1, 'member', 'carol@campus.ac.id')", [wsA]), /already a member/);
});

test("INVITES: revoked and expired invites cannot be accepted", async () => {
  const r = await as("alice", "select * from public.create_workspace_invite($1)", [wsA]);
  await rejects(as("carol", "select public.revoke_workspace_invite($1)", [r.rows[0].invite_id]), /not allowed/);
  await as("alice", "select public.revoke_workspace_invite($1)", [r.rows[0].invite_id]);
  await rejects(as("eve", "select public.accept_workspace_invite($1)", [r.rows[0].token]), /revoked/);
  const e = await as("alice", "select * from public.create_workspace_invite($1)", [wsA]);
  await db.query("update public.workspace_invites set expires_at = now() - interval '1 minute' where id = $1", [e.rows[0].invite_id]);
  await rejects(as("eve", "select public.accept_workspace_invite($1)", [e.rows[0].token]), /expired/);
});

test("ROLES: only owner edits workspace settings", async () => {
  const r = await as("bob", "update public.workspaces set name = 'Hacked' where id = $1", [wsA]);
  assert.equal(r.rowCount, 0);
  const ok = await as("alice", "update public.workspaces set name = 'NEXA Team' where id = $1", [wsA]);
  assert.equal(ok.rowCount, 1);
  await rejects(as("alice", "update public.workspaces set created_by = $2 where id = $1", [wsA, U.dave]), /permission denied/);
});

test("PROJECTS: owners/admins create & edit; members cannot; outsiders blind", async () => {
  await rejects(as("carol", "insert into public.projects (workspace_id, name) values ($1, 'Nope')", [wsA]), /row-level security/);
  projA = (await as("bob",
    `insert into public.projects (workspace_id, name, competition_name, category, status, submission_deadline, created_by)
     values ($1, 'GEMASTIK XIX — Pengembangan Bisnis TIK', 'GEMASTIK XIX', 'Business Plan', 'active', now() + interval '30 days', $2)
     returning id, created_by`, [wsA, U.dave])).rows[0];
  assert.equal(projA.created_by, U.bob, "created_by is forced to the caller");
  projA = projA.id;
  projB = (await as("dave", "insert into public.projects (workspace_id, name) values ($1, 'Dave Project') returning id", [wsB])).rows[0].id;
  const upd = await as("carol", "update public.projects set name = 'Changed' where id = $1", [projA]);
  assert.equal(upd.rowCount, 0);
  await rejects(as("dave", "insert into public.projects (workspace_id, name) values ($1, 'Intrusion')", [wsA]), /row-level security/);
  assert.equal((await as("dave", "select 1 from public.projects where id = $1", [projA])).rowCount, 0);
  // workspace_id cannot be moved
  await as("alice", "update public.projects set workspace_id = $2 where id = $1", [projA, wsB]);
  assert.equal((await db.query("select workspace_id from public.projects where id = $1", [projA])).rows[0].workspace_id, wsA);
  await rejects(as("alice", "update public.projects set registration_deadline = now() + interval '60 days' where id = $1", [projA]), /projects_deadline_order/);
});

test("MILESTONES: owners/admins manage, members read", async () => {
  await rejects(as("carol", "insert into public.project_milestones (project_id, title) values ($1, 'X')", [projA]), /row-level security/);
  const m = await as("alice", "insert into public.project_milestones (project_id, title, due_date, position) values ($1, 'Proposal finalized', current_date + 7, 1) returning id", [projA]);
  assert.equal((await as("carol", "select 1 from public.project_milestones where project_id = $1", [projA])).rowCount, 1);
  assert.equal((await as("dave", "select 1 from public.project_milestones where project_id = $1", [projA])).rowCount, 0);
  const u = await as("bob", "update public.project_milestones set status = 'completed' where id = $1", [m.rows[0].id]);
  assert.equal(u.rowCount, 1);
});

let taskByCarol, taskByAlice;
test("TASKS: members create; workspace derived; assignee must be a member", async () => {
  const r = await as("carol",
    "insert into public.tasks (project_id, workspace_id, title, priority, due_date) values ($1, $2, 'Market research', 'high', current_date + 3) returning id, workspace_id, created_by",
    [projA, wsB]);
  taskByCarol = r.rows[0].id;
  assert.equal(r.rows[0].workspace_id, wsA, "workspace_id is derived from project, never trusted");
  assert.equal(r.rows[0].created_by, U.carol);
  await rejects(as("alice", "insert into public.tasks (project_id, title, assignee_id) values ($1, 'X', $2)", [projA, U.dave]), /Assignee must be a member/);
  taskByAlice = (await as("alice", "insert into public.tasks (project_id, title, assignee_id) values ($1, 'Pitch deck', $2) returning id", [projA, U.bob])).rows[0].id;
  await rejects(as("dave", "insert into public.tasks (project_id, title) values ($1, 'Intrusion')", [projA]), /row-level security/);
  await rejects(as("carol", "insert into public.tasks (project_id, title) values ($1, 'Cross')", [projB]), /row-level security/);
});

test("TASKS: update permissions, completed_at, immutable project", async () => {
  // carol (member) cannot edit alice's task assigned to bob
  assert.equal((await as("carol", "update public.tasks set title = 'mine' where id = $1", [taskByAlice])).rowCount, 0);
  // bob (assignee) can move it
  const r = await as("bob", "update public.tasks set status = 'done' where id = $1 returning completed_at", [taskByAlice]);
  assert.ok(r.rows[0].completed_at);
  const back = await as("bob", "update public.tasks set status = 'in_progress' where id = $1 returning completed_at", [taskByAlice]);
  assert.equal(back.rows[0].completed_at, null);
  // carol edits own task and assigns herself
  assert.equal((await as("carol", "update public.tasks set assignee_id = $2, priority = 'low' where id = $1", [taskByCarol, U.carol])).rowCount, 1);
  await rejects(as("carol", "update public.tasks set assignee_id = $2 where id = $1", [taskByCarol, U.dave]), /Assignee must be a member/);
  // project cannot be changed
  await as("alice", "update public.tasks set project_id = $2 where id = $1", [taskByCarol, projB]);
  assert.equal((await db.query("select project_id from public.tasks where id = $1", [taskByCarol])).rows[0].project_id, projA);
  // outsider cannot update
  assert.equal((await as("dave", "update public.tasks set title = 'x' where id = $1", [taskByCarol])).rowCount, 0);
});

test("COMMENTS: members comment as themselves; outsiders blocked", async () => {
  const c = await as("carol", "insert into public.task_comments (task_id, body, author_id) values ($1, 'Draft is ready', $2) returning author_id", [taskByAlice, U.alice]);
  assert.equal(c.rows[0].author_id, U.carol);
  await rejects(as("dave", "insert into public.task_comments (task_id, body) values ($1, 'hi')", [taskByAlice]), /row-level security/);
  assert.equal((await as("dave", "select 1 from public.task_comments where task_id = $1", [taskByAlice])).rowCount, 0);
  assert.equal((await as("bob", "update public.task_comments set body = 'edited' where task_id = $1", [taskByAlice])).rowCount, 0);
});

test("TASKS: delete permissions", async () => {
  assert.equal((await as("carol", "delete from public.tasks where id = $1", [taskByAlice])).rowCount, 0);
  assert.equal((await as("dave", "delete from public.tasks where id = $1", [taskByCarol])).rowCount, 0);
});

test("MEMBERS: role management rules", async () => {
  await rejects(as("carol", "select public.remove_workspace_member($1, $2)", [wsA, U.bob]), /permission/);
  await rejects(as("bob", "select public.update_member_role($1, $2, 'admin')", [wsA, U.carol]), /Only the workspace owner/);
  await rejects(as("bob", "select public.remove_workspace_member($1, $2)", [wsA, U.alice]), /owner cannot be removed/);
  await rejects(as("alice", "select public.update_member_role($1, $2, 'owner')", [wsA, U.bob]), /ownership transfer/);
  await rejects(as("alice", "insert into public.workspace_members (workspace_id, user_id) values ($1, $2)", [wsA, U.eve]), /permission denied/);
  await rejects(as("bob", "update public.workspace_members set role = 'owner' where user_id = $1", [U.bob]), /permission denied/);
  await as("alice", "select public.update_member_role($1, $2, 'member')", [wsA, U.bob]);
  await as("alice", "select public.update_member_role($1, $2, 'admin')", [wsA, U.bob]);
});

test("MEMBERS: removing a member unassigns their tasks", async () => {
  await as("bob", "select public.remove_workspace_member($1, $2)", [wsA, U.carol]);
  const t = await db.query("select assignee_id from public.tasks where id = $1", [taskByCarol]);
  assert.equal(t.rows[0].assignee_id, null);
  assert.equal((await as("carol", "select 1 from public.projects where id = $1", [projA])).rowCount, 0, "removed member loses access");
});

test("MEMBERS: ownership transfer", async () => {
  await as("alice", "select public.transfer_workspace_ownership($1, $2)", [wsA, U.bob]);
  const r = await db.query("select user_id, role from public.workspace_members where workspace_id = $1 order by role", [wsA]);
  assert.deepEqual(r.rows.map((x) => [x.user_id, x.role]), [[U.bob, "owner"], [U.alice, "admin"]]);
  await as("bob", "select public.transfer_workspace_ownership($1, $2)", [wsA, U.alice]);
});

test("PROFILES: edit self only; email immutable from client", async () => {
  await rejects(as("alice", "update public.profiles set email = 'x@y.z' where id = $1", [U.alice]), /permission denied/);
  assert.equal((await as("alice", "update public.profiles set full_name = 'Hacker' where id = $1", [U.bob])).rowCount, 0);
  assert.equal((await as("alice", "update public.profiles set full_name = '  Alice A.  ' where id = $1 returning full_name", [U.alice])).rows[0].full_name, "Alice A.");
});

test("ACTIVITY: generated by triggers, members only, no direct writes", async () => {
  const a = await as("alice", "select action from public.activity_log where workspace_id = $1", [wsA]);
  const actions = new Set(a.rows.map((r) => r.action));
  for (const k of ["project.created", "task.created", "task.status_changed", "comment.added", "member.joined", "milestone.completed"]) {
    assert.ok(actions.has(k), `missing ${k}`);
  }
  assert.equal((await as("dave", "select 1 from public.activity_log where workspace_id = $1", [wsA])).rowCount, 0);
  await rejects(as("alice", "insert into public.activity_log (workspace_id, action, entity_type) values ($1, 'x', 'y')", [wsA]), /permission denied/);
  await rejects(as("alice", "select public.log_activity($1, null, 'x', 'y', null, '{}')", [wsA]), /permission denied/);
});

test("STORAGE: users can only upload avatars into their own folder", async () => {
  await as("alice", "insert into storage.objects (bucket_id, name) values ('avatars', $1)", [`${U.alice}/a.png`]);
  await rejects(as("alice", "insert into storage.objects (bucket_id, name) values ('avatars', $1)", [`${U.bob}/a.png`]), /row-level security/);
});

test("WORKSPACE: only owner can delete; cascade removes data", async () => {
  assert.equal((await as("bob", "delete from public.workspaces where id = $1", [wsB])).rowCount, 0);
  assert.equal((await as("dave", "delete from public.workspaces where id = $1", [wsB])).rowCount, 1);
  assert.equal((await db.query("select 1 from public.projects where id = $1", [projB])).rowCount, 0);
});
