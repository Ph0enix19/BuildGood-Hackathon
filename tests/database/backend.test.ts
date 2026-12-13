import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign, createHash, randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { Client } from "pg";
import canonicalize from "canonicalize";
import { localDatabase } from "../../scripts/local-db";
import { GET as lookup } from "@/app/api/lookup/route";
import { GET as examples } from "@/app/api/examples/route";
import { GET as status } from "@/app/api/requests/[receipt]/route";
import { POST } from "@/app/api/requests/route";
import { POST as retry } from "@/app/api/review/[packId]/retry/route";
import { closeDatabase } from "@/server/db";
import { claimJob, finishJob, runOne } from "@/server/worker";
import { reviewerScope } from "@/server/reviewer";
import { WorkerResult, type ResearchPack } from "@/contracts";
import pack from "../fixtures/fictional/request.json";
import worker from "../fixtures/fictional/worker.json";
import signed from "../fixtures/fictional/signed.json";

const url = localDatabase();
const admin = new Client({ connectionString: url.href });
const name = "buildgood_test_" + randomUUID().replaceAll("-", "");
url.pathname = "/" + name;
const db = new Client({ connectionString: url.href });
let created = false;
const result = WorkerResult.parse(worker);

before(async () => {
  await admin.connect();
  await admin.query("create database " + name + " template template0");
  created = true;
  await db.connect();
  // New databases share the local Supabase roles. Only the auth user ID is needed for the FK.
  await db.query("create schema auth; create table auth.users(id uuid primary key)");
  for (const file of readdirSync("supabase/migrations").filter(file => file.endsWith(".sql")).sort()) {
    await db.query(readFileSync("supabase/migrations/" + file, "utf8"));
  }
  process.env.DATABASE_URL = url.href;
  process.env.TRUSTED_CLIENT_IP_HEADER = "x-test-client";
});

after(async () => {
  await closeDatabase();
  await db.end();
  if (created) await admin.query("drop database " + name);
  await admin.end();
});

function submit(body = pack, ip = "127.0.0.1") {
  return POST(new Request("http://localhost/api/requests", {
    method: "POST", body: JSON.stringify(body),
    headers: { "content-type": "application/json", "x-test-client": ip },
  }));
}
async function find(params: string) {
  const response = await lookup(new Request("http://localhost/api/lookup?" + params));
  assert.equal(response.status, 200);
  return response.json();
}
function progress(receipt: string) {
  return status(new Request("http://localhost/api/requests/" + receipt), { params: Promise.resolve({ receipt }) });
}
async function checkProgress(receipt: string, expected: string) {
  const response = await progress(receipt);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { receipt, status: expected });
}

async function publishFixture(scope: "public" | "sandbox", barcode: string, size: string) {
  const id = randomUUID();
  const revisionId = randomUUID();
  const identity = { ...pack, barcode, size, id };
  const data = JSON.parse(signed.canonicalJson);
  data.pack = identity;
  data.revisionId = revisionId;
  data.findings[1].source.expiresOn = "2000-01-01";
  const payload = canonicalize(data)!;
  const digest = createHash("sha256").update(payload).digest();
  const signature = sign(null, digest, generateKeyPairSync("ed25519").privateKey);
  await db.query(`insert into buildgood.packs (catalog_scope, id, normalized_barcode, market, brand, name, variant, size)
    values ($1,$2,$3,$4,$5,$6,$7,$8)`, [scope, id, barcode, pack.market, pack.brand, pack.name, pack.variant, size]);
  await db.query("insert into buildgood.revisions values ($1,$2,$3,$4,$5,$6)",
    [revisionId, scope, id, payload, digest.toString("hex"), signature]);
  await db.query("update buildgood.packs set latest_revision_id=$1 where id=$2", [revisionId, id]);
  return { identity, revisionId, payload };
}

test("RLS covers every table and client roles cannot read, write or run privileged functions", async () => {
  const tables = await db.query("select relname, relrowsecurity from pg_class where relnamespace='buildgood'::regnamespace and relkind='r'");
  assert.equal(tables.rowCount, 6);
  assert.ok(tables.rows.every(row => row.relrowsecurity));
  for (const role of ["anon", "authenticated"]) {
    await db.query("set role " + role);
    try {
      for (const { relname } of tables.rows) {
        await assert.rejects(db.query("select * from buildgood." + relname), { code: "42501" });
        await assert.rejects(db.query("insert into buildgood." + relname + " default values"), { code: "42501" });
      }
      await assert.rejects(db.query("select buildgood.claim_job()"), { code: "42501" });
      const privileges = await db.query(`select has_function_privilege(current_user, oid, 'execute') as allowed
        from pg_proc where pronamespace = 'buildgood'::regnamespace`);
      assert.ok(privileges.rows.every(row => !row.allowed));
    } finally {
      await db.query("reset role");
    }
  }
});

test("sandbox cannot supply a public card, receipt, job or cross-scope revision", async () => {
  const { identity, revisionId } = await publishFixture("sandbox", pack.barcode, pack.size);
  const { rows: [job] } = await db.query(`insert into buildgood.research_jobs
    (catalog_scope, pack_id, normalized_barcode, market) values ('sandbox',$1,$2,'MY') returning *`,
    [identity.id, pack.barcode]);
  assert.deepEqual(await find("packId=" + identity.id), { kind: "unknown" });
  assert.deepEqual(await find("name=tea&market=MY"), { kind: "unknown" });
  assert.deepEqual(await (await examples()).json(), { examples: [] });
  assert.equal((await progress(job.receipt)).status, 404);
  assert.equal(await claimJob(), null);
  await assert.rejects(db.query(`insert into buildgood.research_drafts(catalog_scope, pack_id, job_id, draft)
    values ('public',$1,$2,$3)`, [identity.id, job.id, worker.draft]), { code: "23503" });
  await assert.rejects(db.query(`insert into buildgood.packs
    (catalog_scope,normalized_barcode,market,brand,name,variant,size,latest_revision_id)
    values ('public',$1,'MY','a','b','c','d',$2)`, [pack.barcode, revisionId]), { code: "23503" });
});

test("parallel duplicates share one receipt and the AI draft stays private through rejection", async () => {
  assert.deepEqual(await find("barcode=" + pack.barcode + "&market=MY"), { kind: "unknown" });
  assert.equal(await claimJob(), null);
  const responses = await Promise.all(Array.from({ length: 8 }, (_, i) =>
    submit({ ...pack, barcode: i % 2 ? "00-1234 5678905" : pack.barcode }, "10.1.1." + (i + 1))));
  const receipts = await Promise.all(responses.map(r => r.json()));
  const { receipt } = receipts[0];
  assert.match(receipt, /^[0-9a-f]{48}$/);
  for (const ticket of receipts) {
    assert.deepEqual(ticket, { receipt, statusUrl: "/api/requests/" + receipt, status: "pending" });
  }
  assert.equal((await db.query("select * from buildgood.research_jobs where catalog_scope='public'")).rowCount, 1);
  let calls = 0;
  const provider: ResearchPack = async identity => {
    calls++;
    assert.deepEqual(identity, pack);
    await checkProgress(receipt, "researching");
    return result;
  };
  assert.deepEqual((await Promise.all([runOne(provider), runOne(provider)])).sort(), ["awaiting_review", "idle"]);
  assert.equal(calls, 1);
  await checkProgress(receipt, "awaiting_review");
  assert.deepEqual(await find("barcode=" + pack.barcode + "&market=MY"), { kind: "unknown" });
  assert.deepEqual(await (await examples()).json(), { examples: [] });
  const drafts = await db.query("select draft,pack_id from buildgood.research_drafts");
  assert.deepEqual(drafts.rows.map(row => row.draft), [worker.draft]);
  assert.deepEqual(await find("packId=" + drafts.rows[0].pack_id), { kind: "unknown" });
  assert.equal((await (await submit()).json()).receipt, receipt);
  await db.query("update buildgood.research_jobs set status='rejected', failure=$1 where receipt=$2",
    [{ note: "private decision" }, receipt]);
  await checkProgress(receipt, "rejected");
  const next = await (await submit()).json();
  assert.equal(next.status, "pending");
  assert.notEqual(next.receipt, receipt);
  const old = await claimJob();
  assert.ok(old);
  await db.query("update buildgood.research_jobs set lease_expires_at=now()-interval '1 second' where id=$1", [old.jobId]);
  assert.equal(await finishJob(old, result), "lease_lost");
  const fresh = await claimJob();
  assert.ok(fresh);
  assert.equal(fresh.jobId, old.jobId);
  assert.notEqual(fresh.attemptToken, old.attemptToken);
  assert.equal(await finishJob(old, result), "lease_lost");
  assert.equal(await finishJob(fresh, { ok: false, code: "quota", reason: "private provider error" }), "needs_attention");
  await checkProgress(next.receipt, "needs_attention");
  assert.equal((await (await submit()).json()).receipt, next.receipt);
});

test("timeouts, exceptions, missing providers and malformed drafts stay recoverable", async () => {
  const providers: ResearchPack[] = [
    () => new Promise(() => {}),
    async () => { throw new Error("private"); },
    async () => ({ ok: false, code: "provider_unavailable", reason: "Module missing." }),
    async () => ({ ok: true, draft: {} }) as WorkerResult,
  ];
  for (const [i, provider] of providers.entries()) {
    const ticket = await (await submit({ ...pack, market: ["NZ", "US", "GB", "AU"][i] })).json();
    assert.equal(await runOne(provider, { timeoutMs: 20 }), "needs_attention");
    await checkProgress(ticket.receipt, "needs_attention");
  }
  assert.equal((await db.query("select * from buildgood.research_drafts")).rowCount, 1);
});

test("known pack and size choice use only current public revisions and call no provider", async () => {
  const small = await publishFixture("public", "96385074", "20 sachets");
  const large = await publishFixture("public", "036000291452", "60 sachets");
  const choices = [small.identity, large.identity];
  assert.deepEqual(await find("name=EXAMPLE&market=my"), { kind: "choose", options: choices });
  assert.deepEqual(await (await examples()).json(), { examples: choices });
  const card = await find("barcode=9638-5074&market=MY");
  assert.equal(card.kind, "known");
  assert.equal(card.revisionId, small.revisionId);
  assert.deepEqual(card.pack, small.identity);
  assert.equal(card.findings[1].freshness, "expired");
  assert.deepEqual(await find("packId=" + small.identity.id), card);
  assert.deepEqual(await find("packId=" + small.identity.id + "&market=NZ"), { kind: "unknown" });
  const link = { status: "published", cardUrl: "/api/lookup?packId=" + small.identity.id };
  assert.deepEqual(await (await submit({ ...pack, barcode: small.identity.barcode })).json(), link);
  let calls = 0;
  assert.equal(await runOne(async () => { calls++; return result; }), "idle");
  assert.equal(calls, 0);
  const { rows: [job] } = await db.query(`insert into buildgood.research_jobs
    (catalog_scope,pack_id,normalized_barcode,market,status) values ('public',$1,$2,'MY','published') returning receipt`,
    [small.identity.id, small.identity.barcode]);
  assert.deepEqual(await (await progress(job.receipt)).json(), { ...link, receipt: job.receipt });
  assert.equal((await db.query("select canonical_json from buildgood.revisions where id=$1",
    [small.revisionId])).rows[0].canonical_json, small.payload);
  await assert.rejects(db.query("update buildgood.revisions set signature=signature"), /immutable/);
  await assert.rejects(db.query("delete from buildgood.revisions"), /immutable/);
});

test("Postgres limits simultaneous submissions per trusted IP", async () => {
  const responses = await Promise.all(Array.from({ length: 11 }, () => submit(pack, "10.3.4.5")));
  assert.equal(responses.filter(r => r.status === 200).length, 10);
  assert.equal(responses.filter(r => r.status === 429).length, 1);
  assert.equal((await submit(pack, "10.3.4.6")).status, 200);
});

test("mocked Auth identity and real database role determine reviewer scope", async t => {
  const judge = randomUUID();
  const reviewer = randomUUID();
  await db.query("insert into auth.users values ($1),($2)", [judge, reviewer]);
  await db.query("insert into buildgood.reviewers values ($1,'judge_sandbox'),($2,'reviewer')", [judge, reviewer]);
  process.env.SUPABASE_URL = "http://localhost:54321";
  process.env.SUPABASE_PUBLISHABLE_KEY = "test";
  const req = new Request("http://localhost/?scope=public", {
    headers: { authorization: "Bearer test", "x-user-id": reviewer },
  });
  const auth = t.mock.method(globalThis, "fetch", async () => Response.json({ id: judge }));
  assert.equal(await reviewerScope(req), "sandbox");
  auth.mock.mockImplementation(async () => Response.json({ id: reviewer }));
  assert.equal(await reviewerScope(req), "public");
  auth.mock.mockImplementation(async () => Response.json({ id: randomUUID() }));
  assert.equal(await reviewerScope(req), null);
  auth.mock.mockImplementation(async () => new Response(null, { status: 401 }));
  assert.equal(await reviewerScope(req), null);
  assert.equal(await reviewerScope(new Request("http://localhost/")), null);
});

test("callbacks claim only their pending receipt, even when another job is older", async () => {
  const first = await (await submit({ ...pack, market: "JP" }, "10.4.4.1")).json();
  const second = await (await submit({ ...pack, market: "KR" }, "10.4.4.2")).json();
  const calls: string[] = [];
  const provider: ResearchPack = async identity => {
    calls.push(identity.market);
    return result;
  };
  const callback = () => runOne(provider, { receipt: second.receipt });
  assert.deepEqual((await Promise.all([callback(), callback()])).sort(), ["awaiting_review", "idle"]);
  assert.equal(await callback(), "idle");
  await checkProgress(first.receipt, "pending");
  const claim = await claimJob(first.receipt);
  assert.ok(claim);
  assert.equal(await runOne(provider, { receipt: first.receipt }), "idle");
  await db.query("update buildgood.research_jobs set lease_expires_at=now() where id=$1", [claim.jobId]);
  assert.equal(await runOne(provider, { receipt: first.receipt }), "idle");
  assert.deepEqual(calls, ["KR"]);
  const recovered = await claimJob();
  assert.equal(recovered?.jobId, claim.jobId);
  await finishJob(recovered, { ok: false, code: "timeout", reason: "Test timeout." });
});

test("a published pack cannot start research even if an old pending job remains", async () => {
  const { identity } = await publishFixture("public", "4006381333931", "90 sachets");
  const { rows: [job] } = await db.query(`insert into buildgood.research_jobs
    (catalog_scope,pack_id,normalized_barcode,market) values ('public',$1,$2,'MY') returning receipt`,
    [identity.id, identity.barcode]);
  assert.equal(await claimJob(job.receipt), null);
  assert.equal(await claimJob(), null);
});

test("only a public reviewer can retry one failed job, once, with its original receipt", async t => {
  const ticket = await (await submit({ ...pack, market: "TH" }, "10.4.4.3")).json();
  const claim = await claimJob(ticket.receipt);
  assert.ok(claim);
  await finishJob(claim, { ok: false, code: "timeout", reason: "Private test failure." });
  const { rows: [{ pack_id: packId }] } = await db.query(
    "select pack_id from buildgood.research_jobs where id=$1", [claim.jobId]);
  const judge = randomUUID();
  const reviewer = randomUUID();
  await db.query("insert into auth.users values ($1),($2)", [judge, reviewer]);
  await db.query("insert into buildgood.reviewers values ($1,'judge_sandbox'),($2,'reviewer')", [judge, reviewer]);
  process.env.SUPABASE_URL = "http://localhost:54321";
  process.env.SUPABASE_PUBLISHABLE_KEY = "test";
  const auth = t.mock.method(globalThis, "fetch", async () => Response.json({ id: judge }));
  const attempt = (id = packId, signedIn = true) => retry(new Request("http://localhost/", {
    method: "POST", headers: signedIn ? { authorization: "Bearer test" } : {},
    body: JSON.stringify({ jobId: claim.jobId }),
  }), { params: Promise.resolve({ packId: id }) });

  assert.equal((await attempt(packId, false)).status, 401);
  assert.equal((await attempt()).status, 403);
  auth.mock.mockImplementation(async () => Response.json({ id: reviewer }));
  assert.equal((await attempt(randomUUID())).status, 409);
  await checkProgress(ticket.receipt, "needs_attention");
  const responses = await Promise.all([attempt(), attempt()]);
  assert.deepEqual(responses.map(r => r.status).sort(), [202, 409]);
  await checkProgress(ticket.receipt, "pending");
  assert.equal(await runOne(async () => result, { receipt: ticket.receipt }), "awaiting_review");
  assert.equal((await attempt()).status, 409);
});
