import { before, test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, randomUUID } from "node:crypto";
import { createDatabase, db, migrate } from "./local";
import { downloadRevision } from "@/server/catalogue";
import { transaction } from "@/server/db";
import { signPublication } from "@/server/signing";
import { claimJob, finishJob } from "@/server/worker";
import { Revision, WorkerResult, type SignedDownload } from "@/contracts";
import signed from "../fixtures/fictional/signed.json";
import worker from "../fixtures/fictional/worker.json";

const review = "20261213090000_review_publication.sql";
const seed = "20261213090100_judge_sandbox.sql";
const reviewer = randomUUID(), judge = randomUUID();
const original = Revision.parse(JSON.parse(signed.canonicalJson));
const { pack } = original;

async function insertRevision(download: SignedDownload) {
  const { revisionId } = Revision.parse(JSON.parse(download.canonicalJson));
  await db.query(`insert into buildgood.revisions
    (id,catalog_scope,pack_id,canonical_json,digest_hex,signature)
    values ($1,'public',$2,$3,$4,decode($5,'base64'))`,
    [revisionId, pack.id, download.canonicalJson, download.digestHex, download.signatureBase64]);
}

before(async () => {
  await createDatabase();
  await migrate("20261213050000_buildgood.sql");
  await migrate("20261213062500_research_callbacks.sql");
  await db.query("insert into auth.users values ($1),($2)", [reviewer, judge]);
  await db.query("insert into buildgood.reviewers values ($1,'reviewer'),($2,'judge_sandbox')", [reviewer, judge]);
  await db.query(`insert into buildgood.packs(id,catalog_scope,normalized_barcode,market,brand,name,variant,size)
    values ($1,'public',$2,$3,$4,$5,$6,$7)`, [pack.id, pack.barcode, pack.market, pack.brand, pack.name, pack.variant, pack.size]);
  await insertRevision(signed);
  await db.query("update buildgood.packs set latest_revision_id=$1 where id=$2", [original.revisionId, pack.id]);
});

test("a fork in existing signed history stops the upgrade without changing the schema", async () => {
  process.env.PUBLISHER_ED25519_PRIVATE_KEY = generateKeyPairSync("ed25519").privateKey
    .export({ type: "pkcs8", format: "der" }).toString("base64");
  await db.query("begin");
  try {
    for (const reason of ["First branch", "Second branch"]) {
      await insertRevision(signPublication("public", pack, signed.digestHex, {
        reason, expectedRevision: original.revisionId, draftId: null, findings: original.findings,
      }));
    }
    await db.query("savepoint before_upgrade");
    await assert.rejects(migrate(review), { code: "23505" });
    await db.query("rollback to before_upgrade");
    assert.equal((await db.query(`select 1 from information_schema.columns where table_schema='buildgood'
      and table_name='research_jobs' and column_name='rejection_reason'`)).rowCount, 0);
    assert.equal((await db.query("select id from buildgood.revisions")).rowCount, 3);
  } finally {
    await db.query("rollback");
  }
});

test("a collision on the second sandbox barcode preserves existing data and rolls back the first example", async () => {
  await db.query("begin");
  try {
    await migrate(review);
    await db.query(`insert into buildgood.packs(catalog_scope,normalized_barcode,market,brand,name,variant,size)
      values ('sandbox','20000028','MY','Existing','Example','Plain','1')`);
    await db.query("savepoint before_seed");
    await assert.rejects(migrate(seed), { code: "23505" });
    await db.query("rollback to before_seed");
    assert.deepEqual((await db.query("select brand from buildgood.packs where catalog_scope='sandbox'")).rows,
      [{ brand: "Existing" }]);
    assert.equal((await db.query("select id from buildgood.research_jobs")).rowCount, 0);
  } finally {
    await db.query("rollback");
  }
});

test("upgrading a populated database preserves signed bytes, reviewer roles and an active worker lease", async () => {
  // A public pack may legitimately share a barcode with a sandbox sample.
  const { rows: [{ ticket }] } = await db.query("select buildgood.submit_request($1,'test') as ticket",
    [{ ...pack, barcode: "20000011" }]);
  const claim = await claimJob(ticket.receipt);
  assert.ok(claim);
  const roles = "select * from buildgood.reviewers order by user_id";
  const beforeUpgrade = (await db.query(roles)).rows;
  await migrate(review);
  await migrate(seed);
  assert.deepEqual((await db.query(roles)).rows, beforeUpgrade);
  assert.deepEqual(await downloadRevision(original.revisionId), signed);
  assert.equal(await finishJob(claim, WorkerResult.parse(worker)), "awaiting_review");
  assert.equal((await db.query("select id from buildgood.research_drafts where catalog_scope='sandbox'")).rowCount, 2);

  await db.query("begin");
  try {
    await db.query("select id from buildgood.packs where id=$1 for update", [pack.id]);
    await transaction(async client => {
      await client.query("set local lock_timeout = '250ms'");
      const { rows: [row] } = await client.query(`select buildgood.decide_review(
        $1,'sandbox',$2,null,$3,'prepare','Wrong scope',null) as result`, [judge, pack.id, original.revisionId]);
      assert.deepEqual(row.result, { status: "forbidden" });
    });
  } finally {
    await db.query("rollback");
  }
});
