import { db, setupDatabase } from "./local";
import { before, beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, randomUUID, verify } from "node:crypto";
import canonicalize from "canonicalize";
import { GET as queue } from "@/app/api/review/route";
import { GET as detail } from "@/app/api/review/[packId]/route";
import { POST as publish } from "@/app/api/review/[packId]/publish/route";
import { POST as reject } from "@/app/api/review/[packId]/reject/route";
import { GET as revisions } from "@/app/api/revisions/[id]/history/route";
import { GET as publicKey } from "@/app/api/publisher-key/route";
import { verifyRevision } from "../../frontend/src/verify";
import { GET as download } from "@/app/api/revisions/[id]/route";
import { POST as submit } from "@/app/api/requests/route";
import { GET as progress } from "@/app/api/requests/[receipt]/route";
import { GET as lookup } from "@/app/api/lookup/route";
import { GET as examples } from "@/app/api/examples/route";
import { runOne } from "@/server/worker";
import {
  ReviewDetail, ReviewQueue, Revision, SignedDownload, WorkerResult,
} from "@/contracts";
import pack from "../fixtures/fictional/request.json";
import worker from "../fixtures/fictional/worker.json";
import fixture from "../fixtures/fictional/signed.json";

const keys = generateKeyPairSync("ed25519");
const key = keys.privateKey.export({ type: "pkcs8", format: "der" }).toString("base64");
const users = { reviewer: randomUUID(), judge: randomUUID(), visitor: randomUUID() };
const findings = Revision.parse(JSON.parse(fixture.canonicalJson)).findings;
const base = "http://localhost/api/";
const provider = async () => WorkerResult.parse(worker);

before(async () => {
  await setupDatabase();
  process.env.SUPABASE_URL = "http://localhost:54321";
  process.env.SUPABASE_PUBLISHABLE_KEY = "test";
  await db.query("insert into auth.users values ($1),($2),($3)", Object.values(users));
  await db.query("insert into buildgood.reviewers values ($1,'reviewer'),($2,'judge_sandbox')",
    [users.reviewer, users.judge]);
  mock.method(globalThis, "fetch", async (url: URL, init: RequestInit) => {
    assert.equal(url.href, "http://localhost:54321/auth/v1/user");
    const token = new Headers(init.headers).get("authorization")?.split(" ")[1];
    const id = users[token as keyof typeof users];
    return id ? Response.json({ id }) : new Response(null, { status: 401 });
  });
});

beforeEach(() => {
  process.env.PUBLISHER_ED25519_PRIVATE_KEY = key;
});

function request(token = "reviewer", body?: unknown, query = "") {
  const headers = new Headers({ "content-type": "application/json", "x-scope": "public", "x-user-id": users.reviewer });
  if (token) headers.set("authorization", "Bearer " + token);
  return new Request(base + "review?scope=public" + query, {
    headers, method: body ? "POST" : "GET", body: JSON.stringify(body),
  });
}
const context = (packId: string) => ({ params: Promise.resolve({ packId }) });
const timeline = (id: string) => revisions(new Request(base + "revisions/" + id + "/history"), { params: Promise.resolve({ id }) });
const history = (id: string) => download(new Request(base + "revisions/" + id), { params: Promise.resolve({ id }) });
const status = (receipt: string) => progress(new Request(base + "requests/" + receipt), { params: Promise.resolve({ receipt }) });
const find = async (params: string) => (await lookup(new Request(base + "lookup?" + params))).json();

async function read(response: Promise<Response>, code = 200) {
  const result = await response;
  const data = await result.json();
  assert.equal(result.status, code, JSON.stringify(data));
  assert.match(result.headers.get("cache-control") ?? "", /no-store/);
  return data;
}

async function list(token = "reviewer") {
  return ReviewQueue.parse(await read(queue(request(token))));
}
async function open(id: string, token = "reviewer", jobId?: string) {
  return ReviewDetail.parse(await read(detail(request(token, undefined, jobId ? "&jobId=" + jobId : ""), context(id))));
}
async function ticket(market: string) {
  return read(submit(new Request(base + "requests", {
    method: "POST", headers: { "content-type": "application/json", "x-test-client": "10.0.0." + market.charCodeAt(1) },
    body: JSON.stringify({ ...pack, market }),
  })));
}

async function prepare(market: string) {
  const { receipt } = await ticket(market);
  assert.equal(await runOne(provider, { receipt }), "awaiting_review");
  const item = (await list()).items.find(row => row.pack.market === market);
  assert.ok(item?.job?.draftId);
  const { jobId, draftId } = item.job;
  const packId = item.pack.id;
  return { receipt, packId, jobId, ctx: context(packId), action: { draftId, expectedRevision: null, findings } };
}

test("all review handlers require a valid session and a database role", async () => {
  const ctx = context(randomUUID());
  for (const [token, code] of [["", 401], ["invalid", 401], ["visitor", 403]] as const) {
    for (const response of [queue(request(token)), detail(request(token), ctx),
      publish(request(token, {}), ctx), reject(request(token, {}), ctx)]) {
      await read(response, code);
    }
  }
  await read(detail(request(), ctx), 404);
  await read(history("bad"), 404);
  await read(history(randomUUID()), 404);
});

test("unknown pack through human edit, receipt, signed publication and two linked corrections", async () => {
  assert.deepEqual(await find("barcode=" + pack.barcode + "&market=MY"), { kind: "unknown" });
  const { receipt, packId, jobId, ctx, action } = await prepare("MY");
  const draft = await open(packId);
  assert.deepEqual(draft.pack, { ...pack, id: packId });
  assert.equal(draft.scope, "public");
  assert.equal(draft.job?.jobId, jobId);
  assert.equal(draft.job?.status, "awaiting_review");
  assert.deepEqual(draft.draft, worker.draft);
  assert.equal(draft.expectedRevision, null);
  assert.equal(draft.currentRevision, null);
  assert.deepEqual(await read(status(receipt)), { receipt, status: "awaiting_review" });
  const edited = structuredClone(findings);
  edited[0] = { topic: "certification", status: "Not checked", reason: "No match for café tea." };
  const claim = edited[1];
  assert.ok(claim.status !== "Not checked");
  claim.source.expiresOn = "2001-01-01";
  const first = await read(publish(request("reviewer", { ...action, findings: edited, reason: "Internal note" }), ctx));
  assert.equal(first.status, "published");
  const cardUrl = "/api/lookup?packId=" + packId;
  assert.deepEqual(await read(status(receipt)), { receipt, status: "published", cardUrl });
  assert.deepEqual(await ticket("MY"), { status: "published", cardUrl });
  const card = await find("barcode=" + pack.barcode + "&market=MY");
  assert.equal(card.kind, "known");
  assert.equal(card.revisionId, first.revisionId);
  assert.equal(card.findings[1].freshness, "expired");
  assert.deepEqual(await find("packId=" + packId), card);
  let calls = 0;
  assert.equal(await runOne(async () => { calls++; return provider(); }, { receipt }), "idle");
  assert.equal(calls, 0);

  const original = SignedDownload.parse(await read(history(card.revisionId)));
  const revision = Revision.parse(JSON.parse(original.canonicalJson));
  assert.equal(revision.publisher, "BuildGood");
  assert.deepEqual(revision.pack, draft.pack);
  assert.deepEqual(revision.findings, edited);
  assert.equal(revision.priorDigest, null);
  assert.equal(revision.correctionReason, null);
  assert.equal(original.nextRevisionUrl, null);
  assert.doesNotMatch(original.canonicalJson, /Internal note|fetchedText|draftOrigin|passage|freshness|receipt/);
  assert.equal(canonicalize(revision), original.canonicalJson);
  const hash = (s: string) => createHash("sha256").update(s, "utf8").digest();
  const signature = Buffer.from(original.signatureBase64, "base64");
  assert.equal(hash(original.canonicalJson).toString("hex"), original.digestHex);
  assert.ok(verify(null, hash(original.canonicalJson), keys.publicKey, signature));
  assert.ok(!verify(null, hash(original.canonicalJson.replace("café", "cafe")), keys.publicKey, signature));

  const latest = await open(packId);
  assert.equal(latest.job?.status, "published");
  assert.deepEqual(latest.currentRevision, revision);
  assert.equal(latest.expectedRevision, first.revisionId);
  const change = { expectedRevision: first.revisionId, draftId: null, findings };
  for (const reason of [undefined, null, "  "]) {
    await read(publish(request("reviewer", { ...change, reason }), ctx), 400);
  }
  const correction = { ...change, reason: "Corrected the evidence date." };
  const second = await read(publish(request("reviewer", correction), ctx));
  const next = SignedDownload.parse(await read(history(second.revisionId)));
  const corrected = Revision.parse(JSON.parse(next.canonicalJson));
  assert.equal(corrected.priorDigest, original.digestHex);
  assert.equal(corrected.correctionReason, correction.reason);
  assert.ok(verify(null, hash(next.canonicalJson), keys.publicKey, Buffer.from(next.signatureBase64, "base64")));
  assert.deepEqual(await read(publish(request("reviewer", correction), ctx), 409),
    { error: "conflict", currentRevision: second.revisionId });
  const third = await read(publish(request("reviewer", {
    ...correction, expectedRevision: second.revisionId, reason: "Clarified the scope.",
  }), ctx));
  assert.deepEqual(await read(history(first.revisionId)), { ...original, nextRevisionUrl: "/api/revisions/" + second.revisionId });
  assert.deepEqual(await read(history(second.revisionId)), { ...next, nextRevisionUrl: "/api/revisions/" + third.revisionId });
  assert.equal(JSON.parse((await read(history(third.revisionId))).canonicalJson).priorDigest, next.digestHex);
  const files = await read(timeline(third.revisionId));
  assert.deepEqual(files, await Promise.all([third, second, first].map(r => read(history(r.revisionId)))));
  assert.deepEqual(await read(timeline(first.revisionId)), files.slice(2));
  await read(timeline("invalid"), 404);
  await read(timeline(randomUUID()), 404);
  const trusted = await publicKey().json();
  assert.equal(trusted, Buffer.from(keys.publicKey.export({ format: "jwk" }).x!, "base64url").toString("hex"));
  for (const file of files) assert.equal(await verifyRevision(file, trusted), "valid");
  assert.equal((await find("packId=" + packId)).revisionId, third.revisionId);
  assert.equal((await db.query("select id from buildgood.research_jobs where pack_id=$1", [packId])).rowCount, 1);
  await assert.rejects(db.query("update buildgood.revisions set digest_hex=digest_hex"), /immutable/);
  await assert.rejects(db.query("delete from buildgood.revisions"), /immutable/);
});

test("invalid edits, wrong drafts and forged scope cannot change an open job", async () => {
  const a = await prepare("GB");
  const b = await prepare("AU");
  for (const change of [{ findings: findings.slice(1) }, { findings: [...findings.slice(1), findings[1]] },
    { findings: [{ ...findings[0], fetchedText: "private" }, ...findings.slice(1)] },
    { scope: "sandbox" }, { draftId: null }]) {
    await read(publish(request("reviewer", { ...a.action, ...change }), a.ctx), 400);
  }
  for (const draftId of [randomUUID(), b.action.draftId]) {
    await read(publish(request("reviewer", { ...a.action, draftId }), a.ctx), 409);
    await read(reject(request("reviewer", { draftId, expectedRevision: null, reason: "Wrong" }), a.ctx), 409);
  }
  assert.equal((await open(a.packId)).job?.status, "awaiting_review");
  assert.equal((await open(b.packId)).job?.status, "awaiting_review");
});

test("rejection keeps evidence private, prevents repeat decisions and permits resubmission", async () => {
  const { ctx, action, packId, jobId, receipt } = await prepare("JP");
  const body = { draftId: action.draftId, expectedRevision: null, reason: "Private rejection" };
  await read(reject(request("reviewer", { ...body, reason: " " }), ctx), 400);
  assert.deepEqual(await read(reject(request("reviewer", body), ctx)), { status: "rejected" });
  assert.deepEqual(await read(status(receipt)), { receipt, status: "rejected" });
  await read(reject(request("reviewer", body), ctx), 409);
  await read(publish(request("reviewer", action), ctx), 409);
  assert.deepEqual(await find("packId=" + packId), { kind: "unknown" });
  const fresh = await ticket("JP");
  assert.notEqual(fresh.receipt, receipt);
  assert.equal(fresh.status, "pending");
  const old = await open(packId, "reviewer", jobId);
  assert.equal(old.rejectionReason, body.reason);
  assert.deepEqual(old.draft, worker.draft);
  const failure = { ok: false as const, code: "timeout", reason: "Private failure" };
  assert.equal(await runOne(async () => failure, { receipt: fresh.receipt }), "needs_attention");
  const current = await open(packId);
  assert.deepEqual(current.failure, failure);
  assert.equal(current.draft, null);
  assert.equal(current.rejectionReason, null);
  assert.deepEqual(await read(status(fresh.receipt)), { status: "needs_attention", receipt: fresh.receipt });
});

test("rejecting a subsequent draft leaves the signed public card intact", async () => {
  const { ctx, action, packId } = await prepare("NZ");
  const { revisionId } = await read(publish(request("reviewer", action), ctx));
  // Simulate an editorial follow-up. Shoppers cannot enqueue research for a known card.
  const { rows: [row] } = await db.query(`with job as (
    insert into buildgood.research_jobs(catalog_scope,pack_id,normalized_barcode,market,status)
    values ('public',$1,$2,'NZ','awaiting_review') returning id)
    insert into buildgood.research_drafts(catalog_scope,pack_id,job_id,draft)
    select 'public',$1,id,$3 from job returning id`, [packId, pack.barcode, worker.draft]);
  const body = { draftId: row.id, expectedRevision: revisionId, reason: "Internal follow-up" };
  await read(reject(request("reviewer", { ...body, expectedRevision: null }), ctx), 409);
  await read(reject(request("reviewer", body), ctx));
  assert.equal((await find("packId=" + packId)).revisionId, revisionId);
  assert.equal((await read(history(revisionId))).nextRevisionUrl, null);
});

test("invalid signing configuration and a late SQL error roll back the whole decision", async () => {
  const { packId, ctx, action } = await prepare("US");
  const wrong = generateKeyPairSync("ed448").privateKey.export({ type: "pkcs8", format: "der" }).toString("base64");
  const count = async () => (await db.query("select id from buildgood.revisions where pack_id=$1", [packId])).rowCount;
  for (const value of [undefined, "bad!", "YWJj", wrong, key + "AAAA", key + "\n"]) {
    if (value) process.env.PUBLISHER_ED25519_PRIVATE_KEY = value;
    else delete process.env.PUBLISHER_ED25519_PRIVATE_KEY;
    assert.deepEqual(await read(publish(request("reviewer", action), ctx), 503), { error: "storage_unavailable" });
    assert.equal(await count(), 0);
    assert.equal((await open(packId)).job?.status, "awaiting_review");
  }
  process.env.PUBLISHER_ED25519_PRIVATE_KEY = key;
  await db.query(`create function fail_job() returns trigger language plpgsql as $$
    begin raise exception 'Forced failure after pointer update'; end $$;
    create trigger fail_job before update on buildgood.research_jobs for each row execute function fail_job()`);
  try {
    await read(publish(request("reviewer", action), ctx), 503);
    assert.equal(await count(), 0);
    assert.equal((await open(packId)).expectedRevision, null);
    assert.equal((await open(packId)).job?.status, "awaiting_review");
  } finally {
    await db.query("drop trigger fail_job on buildgood.research_jobs; drop function fail_job()");
  }
  const { revisionId } = await read(publish(request("reviewer", action), ctx));
  delete process.env.PUBLISHER_ED25519_PRIVATE_KEY;
  await read(publish(request("reviewer", { draftId: null, expectedRevision: revisionId, findings, reason: "Fix" }), ctx), 503);
  assert.equal(await count(), 1);
  assert.equal((await find("packId=" + packId)).revisionId, revisionId);
});

test("concurrent approvals and competing approval and rejection have exactly one winner", async () => {
  for (const market of ["CA", "DE"]) {
    const { ctx, packId, action } = await prepare(market);
    const approve = () => publish(request("reviewer", action), ctx);
    const refuse = () => reject(request("reviewer", {
      draftId: action.draftId, expectedRevision: null, reason: "Wrong pack",
    }), ctx);
    const responses = await Promise.all([approve(), market === "CA" ? approve() : refuse()]);
    assert.deepEqual(responses.map(r => r.status).sort(), [200, 409]);
    const winner = await responses.find(r => r.ok)!.json();
    const latest = await open(packId);
    assert.equal(winner.status, latest.job?.status);
    assert.deepEqual(await responses.find(r => !r.ok)!.json(), { error: "conflict", currentRevision: latest.expectedRevision });
    assert.equal(latest.expectedRevision, winner.revisionId ?? null);
    await read(approve(), 409);
    await read(refuse(), 409);
  }
});

test("judge actions use separate signatures, cannot cross scopes and leave public records unchanged", async () => {
  const real = await prepare("SG");
  async function snapshot() {
    const tables = [];
    for (const table of ["packs", "revisions", "research_jobs", "research_drafts"]) {
      tables.push((await db.query("select * from buildgood." + table + " where catalog_scope='public' order by id")).rows);
    }
    return tables;
  }
  const start = await snapshot();
  const sandbox = await list("judge");
  assert.equal(sandbox.scope, "sandbox");
  assert.equal(sandbox.items.length, 2);
  const [a, b] = sandbox.items;
  const publicQueue = await list();
  assert.equal(publicQueue.scope, "public");
  assert.ok(publicQueue.items.every(item => !sandbox.items.some(s => s.pack.id === item.pack.id)));
  for (const item of sandbox.items) {
    const record = await open(item.pack.id, "judge");
    assert.equal(record.scope, "sandbox");
    assert.equal(record.job?.status, "awaiting_review");
    assert.equal(record.draft?.draftOrigin, "manual");
    const claim = record.draft?.rows[1];
    assert.ok(claim && claim.proposedStatus === "Manufacturer claim");
    assert.ok(record.draft?.sources[0].fetchedText.includes(claim.passage));
    assert.deepEqual(record.draft?.rows[0].mismatchFlags, ["wrong_pack"]);
  }
  for (const [token, item] of [["reviewer", a], ["judge", await open(real.packId)]] as const) {
    const ctx = context(item.pack.id);
    const body = { draftId: item.job?.draftId, expectedRevision: null, reason: "Forged" };
    await read(detail(request(token), ctx), 403);
    await read(publish(request(token, { ...body, findings }), ctx), 403);
    await read(reject(request(token, body), ctx), 403);
  }
  await read(publish(request("judge", { ...real.action, scope: "public" }), real.ctx), 400);
  await read(publish(request("judge", real.action), context(a.pack.id)), 409);
  await read(publish(request("reviewer", { ...real.action, draftId: a.job?.draftId }), real.ctx), 409);
  delete process.env.PUBLISHER_ED25519_PRIVATE_KEY;
  const first = await read(publish(request("judge", {
    draftId: a.job?.draftId, expectedRevision: null, findings,
  }), context(a.pack.id)));
  const second = await read(publish(request("judge", {
    draftId: null, expectedRevision: first.revisionId, findings, reason: "Fictional correction",
  }), context(a.pack.id)));
  await read(reject(request("judge", {
    draftId: b.job?.draftId, expectedRevision: null, reason: "Fictional rejection",
  }), context(b.pack.id)));
  assert.equal((await open(b.pack.id, "judge")).job?.status, "rejected");
  const current = await open(a.pack.id, "judge");
  assert.equal(current.currentRevision?.publisher, "Fictional judge sandbox");
  assert.equal(current.expectedRevision, second.revisionId);
  const rows = await db.query("select * from buildgood.revisions where catalog_scope='sandbox'");
  assert.equal(rows.rowCount, 2);
  for (const row of rows.rows) {
    await read(history(row.id), 404);
    await read(timeline(row.id), 404);
    assert.ok(!verify(null, Buffer.from(row.digest_hex, "hex"), keys.publicKey, row.signature));
  }
  for (const item of sandbox.items) {
    const { rows: [job] } = await db.query("select receipt from buildgood.research_jobs where id=$1", [item.job?.jobId]);
    await read(status(job.receipt), 404);
    assert.equal(await runOne(async () => { throw new Error("Unexpected research"); }, { receipt: job.receipt }), "idle");
    assert.deepEqual(await find("packId=" + item.pack.id), { kind: "unknown" });
    assert.deepEqual(await find("barcode=" + item.pack.barcode + "&market=MY"), { kind: "unknown" });
  }
  assert.deepEqual(await find("name=judge&market=MY"), { kind: "unknown" });
  assert.doesNotMatch(JSON.stringify(await read(examples())), /judge sandbox/i);
  assert.deepEqual(await snapshot(), start);
});

test("database rejects a forged role even when called directly as the server", async () => {
  const [item] = (await list("judge")).items;
  assert.ok(item);
  await db.query("set role service_role");
  try {
    const args = [users.reviewer, "sandbox", item.pack.id];
    const records = await db.query("select * from buildgood.review_records($1,$2,$3,null)", args);
    assert.equal(records.rowCount, 0);
    const { rows: [row] } = await db.query(
      "select buildgood.decide_review($1,$2,$3,null,$4,'prepare','Forged',null) as attempt",
      [...args, item.expectedRevision]);
    assert.deepEqual(row.attempt, { status: "forbidden" });
  } finally {
    await db.query("reset role");
  }
});
