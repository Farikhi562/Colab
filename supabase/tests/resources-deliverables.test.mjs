// P05 security & integrity tests: storage bucket policies, resources (files,
// links, task/deliverable attachments), deliverables workflow, templates RPC.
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
const one = async (n, sql, p) => (await as(n, sql, p)).rows[0];
const PDF = "application/pdf";

// Simulates what Supabase Storage does after an upload: an objects row owned by the uploader.
async function upload(n, path, size = 1000, mime = PDF) {
  return as(n, "insert into storage.objects (bucket_id, name, owner_id, metadata) values ('project-files', $1, $2, $3)",
    [path, U[n], JSON.stringify({ size, mimetype: mime })]);
}

let ws, wsB, proj, projB, task, deliv;

before(async () => {
  await db.connect();
  for (const n of ["lead", "member", "member2", "outsider"]) {
    const { rows } = await db.query("insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id",
      [`${n}@p05.test`, JSON.stringify({ full_name: n })]);
    U[n] = rows[0].id;
  }
  ws = (await one("lead", "select public.create_workspace('P05 Team') id")).id;
  wsB = (await one("outsider", "select public.create_workspace('Other') id")).id;
  for (const n of ["member", "member2"]) {
    const t = (await one("lead", "select token from public.create_workspace_invite($1)", [ws])).token;
    await as(n, "select public.accept_workspace_invite($1)", [t]);
  }
  proj = (await one("lead", "insert into public.projects (workspace_id, name) values ($1, 'Business Plan') returning id", [ws])).id;
  projB = (await one("outsider", "insert into public.projects (workspace_id, name) values ($1, 'Theirs') returning id", [wsB])).id;
  task = (await one("member", "insert into public.tasks (project_id, title) values ($1, 'Finalize business plan proposal') returning id", [proj])).id;
});
after(async () => db.end());

test("STORAGE: bucket is private with 25 MB + type allow-list", async () => {
  const b = (await db.query("select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'project-files'")).rows[0];
  assert.equal(b.public, false);
  assert.equal(Number(b.file_size_limit), 26214400);
  assert.ok(b.allowed_mime_types.includes("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"));
  assert.ok(!b.allowed_mime_types.includes("text/html"));
});

test("STORAGE: members upload only into their own workspace/project folder", async () => {
  await upload("member", `${ws}/${proj}/a1/Business_Plan_Draft.pdf`);
  await assert.rejects(upload("outsider", `${ws}/${proj}/x/steal.pdf`), /row-level security/);
  await assert.rejects(upload("member", `${ws}/${projB}/x/wrong-project.pdf`), /row-level security/, "project must belong to workspace");
  await assert.rejects(upload("member", `garbage/path.pdf`), /row-level security/);
  assert.equal((await as("outsider", "select 1 from storage.objects where name like $1", [`${ws}/%`])).rowCount, 0, "outsiders cannot read objects");
  assert.equal((await as("member2", "select 1 from storage.objects where name like $1", [`${ws}/%`])).rowCount, 1);
});

let fileRes;
test("RESOURCES: file registration is verified against Storage (size/type from metadata, owner, path)", async () => {
  fileRes = await one("member",
    `insert into public.project_resources (project_id, kind, category, title, file_name, storage_path, mime_type, size_bytes)
     values ($1, 'file', 'proposal', 'Business Plan Draft', 'Business_Plan_Draft.pdf', $2, 'application/pdf', 1) returning id, size_bytes, created_by, workspace_id`,
    [proj, `${ws}/${proj}/a1/Business_Plan_Draft.pdf`]);
  assert.equal(Number(fileRes.size_bytes), 1000, "size comes from storage metadata, not the client");
  assert.equal(fileRes.created_by, U.member);
  assert.equal(fileRes.workspace_id, ws);
  // member2 cannot register member's upload as their own
  await upload("member", `${ws}/${proj}/a2/Other.pdf`);
  await assert.rejects(as("member2",
    "insert into public.project_resources (project_id, kind, title, file_name, storage_path, mime_type, size_bytes) values ($1, 'file', 'x', 'Other.pdf', $2, $3, 1)",
    [proj, `${ws}/${proj}/a2/Other.pdf`, PDF]), /files you uploaded/);
  // missing object, wrong folder, bad type, bad extension, too big
  await assert.rejects(as("member",
    "insert into public.project_resources (project_id, kind, title, file_name, storage_path, mime_type, size_bytes) values ($1, 'file', 'x', 'ghost.pdf', $2, $3, 1)",
    [proj, `${ws}/${proj}/nope/ghost.pdf`, PDF]), /not found/);
  await upload("member", `${ws}/${proj}/a3/page.html`, 10, "text/html");
  await assert.rejects(as("member",
    "insert into public.project_resources (project_id, kind, title, file_name, storage_path, mime_type, size_bytes) values ($1, 'file', 'x', 'page.html', $2, $3, 1)",
    [proj, `${ws}/${proj}/a3/page.html`, PDF]), /not allowed/);
  await upload("member", `${ws}/${proj}/a4/huge.pdf`, 30 * 1024 * 1024);
  await assert.rejects(as("member",
    "insert into public.project_resources (project_id, kind, title, file_name, storage_path, mime_type, size_bytes) values ($1, 'file', 'x', 'huge.pdf', $2, $3, 1)",
    [proj, `${ws}/${proj}/a4/huge.pdf`, PDF]), /25 MB/);
});

test("RESOURCES: links accept only http(s); outsiders blind; rename/delete permissions", async () => {
  const link = await one("member2", "insert into public.project_resources (project_id, kind, category, title, external_url) values ($1, 'link', 'design', 'Figma prototype', 'https://www.figma.com/file/abc') returning id", [proj]);
  for (const bad of ["javascript:alert(1)", "ftp://files.example.com/x", "data:text/html,hi", "https://"]) {
    await assert.rejects(as("member2", "insert into public.project_resources (project_id, kind, title, external_url) values ($1, 'link', 'x', $2)", [proj, bad]), /check constraint/, bad);
  }
  assert.equal((await as("outsider", "select 1 from public.project_resources where project_id = $1", [proj])).rowCount, 0);
  await assert.rejects(as("outsider", "insert into public.project_resources (project_id, kind, title, external_url) values ($1, 'link', 'x', 'https://a.io')", [proj]), /row-level security|Project not found/);
  assert.equal((await as("member", "update public.project_resources set title = 'hijack' where id = $1", [link.id])).rowCount, 0, "non-uploader can't rename");
  assert.equal((await as("member2", "update public.project_resources set title = 'Figma — hi-fi' where id = $1", [link.id])).rowCount, 1);
  await assert.rejects(as("member2", "update public.project_resources set external_url = 'https://evil.io' where id = $1", [link.id]), /permission denied/);
  assert.equal((await as("member", "delete from public.project_resources where id = $1", [link.id])).rowCount, 0);
  assert.equal((await as("lead", "delete from public.project_resources where id = $1", [link.id])).rowCount, 1, "owner/admin can delete");
});

test("STORAGE: delete only by uploader or owner/admin", async () => {
  const path = `${ws}/${proj}/a2/Other.pdf`;
  assert.equal((await as("member2", "delete from storage.objects where name = $1", [path])).rowCount, 0);
  assert.equal((await as("outsider", "delete from storage.objects where name = $1", [path])).rowCount, 0);
  assert.equal((await as("member", "delete from storage.objects where name = $1", [path])).rowCount, 1);
});

test("TASK ATTACHMENTS: reuse resources; task must be in the same project", async () => {
  await upload("member", `${ws}/${proj}/t1/Financial_Projection.xlsx`, 2048, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  const att = await one("member",
    "insert into public.project_resources (project_id, task_id, kind, title, file_name, storage_path, mime_type, size_bytes) values ($1, $2, 'file', 'Financial Projection', 'Financial_Projection.xlsx', $3, 'x', 0) returning id",
    [proj, task, `${ws}/${proj}/t1/Financial_Projection.xlsx`]);
  assert.ok(att.id);
  const otherTask = (await one("outsider", "insert into public.tasks (project_id, title) values ($1, 'x') returning id", [projB])).id;
  await assert.rejects(as("member", "insert into public.project_resources (project_id, task_id, kind, title, external_url) values ($1, $2, 'link', 'x', 'https://a.io')", [proj, otherTask]), /does not belong/);
  await as("lead", "delete from public.tasks where id = $1", [task]);
  assert.equal((await db.query("select 1 from public.project_resources where id = $1", [att.id])).rowCount, 0, "attachment row removed with its task");
});

test("DELIVERABLES: members create; assignee must be member; workflow permissions", async () => {
  deliv = (await one("member", "insert into public.project_deliverables (project_id, title, assignee_id, due_at, status) values ($1, 'Pitch Deck', $2, now() + interval '3 days', 'approved') returning id, status, created_by", [proj, U.member2]));
  assert.equal(deliv.status, "not_started", "clients can't create pre-approved deliverables");
  deliv = deliv.id;
  await assert.rejects(as("member", "insert into public.project_deliverables (project_id, title, assignee_id) values ($1, 'x', $2)", [proj, U.outsider]), /Assignee must be a member/);
  await assert.rejects(as("outsider", "insert into public.project_deliverables (project_id, title) values ($1, 'x')", [proj]), /row-level security|Project not found/);
  assert.equal((await as("member2", "update public.project_deliverables set status = 'in_review' where id = $1", [deliv])).rowCount, 1, "assignee moves to review");
  await assert.rejects(as("member2", "update public.project_deliverables set status = 'approved' where id = $1", [deliv]), /Only owners and admins/);
  await assert.rejects(as("member2", "update public.project_deliverables set reviewer_notes = 'self review' where id = $1", [deliv]), /reviewer notes/);
  const r = await one("lead", "update public.project_deliverables set status = 'approved', reviewer_notes = 'Looks great' where id = $1 returning reviewed_by, reviewed_at, submitted_at", [deliv]);
  assert.equal(r.reviewed_by, U.lead);
  assert.equal(r.submitted_at, null, "approval is not submission");
});

test("SUBMISSION: only via explicit confirm, only owners/admins", async () => {
  await assert.rejects(as("lead", "update public.project_deliverables set status = 'submitted' where id = $1", [deliv]), /Confirm submission/);
  await assert.rejects(as("member2", "select public.confirm_deliverable_submission($1)", [deliv]), /Only owners and admins/);
  await as("lead", "select public.confirm_deliverable_submission($1)", [deliv]);
  const d = (await db.query("select status, submitted_by, submitted_at from public.project_deliverables where id = $1", [deliv])).rows[0];
  assert.equal(d.status, "submitted");
  assert.equal(d.submitted_by, U.lead);
  assert.ok(d.submitted_at);
  await assert.rejects(as("member2", "update public.project_deliverables set status = 'in_progress' where id = $1", [deliv]), /Only owners and admins/);
  await assert.rejects(as("outsider", "select public.confirm_deliverable_submission($1)", [deliv]), /not found|Only owners/);
  const acts = await db.query("select action from public.activity_log where entity_id = $1 order by created_at", [deliv]);
  assert.ok(acts.rows.some((a) => a.action === "deliverable.submitted"));
});

test("DELIVERABLES: attachments, delete permissions", async () => {
  await as("member2", "insert into public.project_resources (project_id, deliverable_id, kind, title, external_url) values ($1, $2, 'link', 'Slides', 'https://docs.google.com/presentation/d/1')", [proj, deliv]);
  assert.equal((await as("member2", "delete from public.project_deliverables where id = $1", [deliv])).rowCount, 0, "assignee can't delete");
  assert.equal((await as("lead", "delete from public.project_deliverables where id = $1", [deliv])).rowCount, 1);
  assert.equal((await db.query("select count(*)::int c from public.project_resources where deliverable_id = $1", [deliv])).rows[0].c, 0);
});

test("TEMPLATES: create_project_with_plan is atomic and respects roles", async () => {
  const plan = [
    ws,
    JSON.stringify({ name: "GEMASTIK — Bisnis TIK", category: "Business Plan", submission_deadline: "2027-01-15T16:59:00Z" }),
    JSON.stringify([{ title: "Problem validation", due_date: "2026-12-20" }, { title: "Final submission", due_date: "2027-01-15" }]),
    JSON.stringify([{ title: "Executive Summary" }, { title: "Pitch Deck", due_at: "2027-01-10T16:59:00Z" }]),
    JSON.stringify([{ title: "Interview 5 potential users", priority: "high" }, { title: "Draft financial model" }]),
  ];
  await assert.rejects(as("member", "select public.create_project_with_plan($1, $2, $3, $4, $5)", plan), /row-level security/, "members can't create projects");
  const id = (await one("lead", "select public.create_project_with_plan($1, $2, $3, $4, $5) id", plan)).id;
  const c = (await db.query(`select (select count(*) from public.project_milestones where project_id = $1)::int m,
    (select count(*) from public.project_deliverables where project_id = $1)::int d,
    (select count(*) from public.tasks where project_id = $1)::int t,
    (select count(*) from public.channels where project_id = $1)::int ch`, [id])).rows[0];
  assert.deepEqual(c, { m: 2, d: 2, t: 2, ch: 1 });
  // atomic: a bad item rolls back the whole project
  const bad = [...plan];
  bad[1] = JSON.stringify({ name: "Atomic check" });
  bad[4] = JSON.stringify([{ title: "" }]);
  await assert.rejects(as("lead", "select public.create_project_with_plan($1, $2, $3, $4, $5)", bad), /check constraint/);
  assert.equal((await db.query("select count(*)::int c from public.projects where name = 'Atomic check'")).rows[0].c, 0);
});
