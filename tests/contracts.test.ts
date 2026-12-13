import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, createPublicKey, verify } from "node:crypto";
import canonicalize from "canonicalize";
import {
  Barcode, LookupResponse, RequestInput, RequestResponse, Revision, SignedDownload,
  TrustedPublicKey, WorkerResult, PublishAction, RejectAction, RetryAction,
} from "@/contracts";
import { freshness } from "@/server/catalogue";
import known from "./fixtures/fictional/known.json";
import pending from "./fixtures/fictional/pending.json";
import request from "./fixtures/fictional/request.json";
import worker from "./fixtures/fictional/worker.json";
import signed from "./fixtures/fictional/signed.json";
import modified from "./fixtures/fictional/modified.json";
import key from "./fixtures/fictional/publicKeyHex.json";

test("EAN-8, UPC-A and EAN-13 retain all digits and validate their check digits", () => {
  for (const code of ["96385074", "036000291452", "0012345678905"]) {
    assert.equal(Barcode.parse(code), code);
    assert.equal(Barcode.safeParse(code.slice(0, -1) + "1").success, false);
  }
  assert.equal(Barcode.parse(" 00-1234 5678905"), "0012345678905");
  for (const code of ["00012345678905", "96385.074", "9638\t5074", "９６３８５０７４", 96385074, ""]) {
    assert.equal(Barcode.safeParse(code).success, false);
  }
  assert.deepEqual(RequestInput.parse({ ...request, market: "my" }), request);
  assert.equal(RequestInput.safeParse({ ...request, catalog_scope: "sandbox" }).success, false);
});

test("fictional examples match strict public, worker and review contracts", () => {
  LookupResponse.parse(known);
  RequestResponse.parse(pending);
  WorkerResult.parse(worker);
  const revision = Revision.parse(JSON.parse(signed.canonicalJson));
  const decision = { draftId: crypto.randomUUID(), expectedRevision: null, reason: "Test review" };
  PublishAction.parse({ ...decision, findings: revision.findings });
  RejectAction.parse(decision);
  RetryAction.parse({ jobId: crypto.randomUUID() });
  for (const change of [{ reason: " " }, { status: "Approved" }, { topic: "campaign" }, { passage: "private" }]) {
    const copy = structuredClone(known);
    Object.assign(copy.findings[0], change);
    assert.equal(LookupResponse.safeParse(copy).success, false);
  }
  for (const change of [{ sourceId: "bad" }, { topic: "wages" }, { mismatchFlags: ["wrong pack"] }]) {
    const copy = structuredClone(worker);
    Object.assign(copy.draft.rows[1], change);
    assert.equal(WorkerResult.safeParse(copy).success, false);
  }
  const copy = structuredClone(worker);
  copy.draft.rows.pop();
  assert.equal(WorkerResult.safeParse(copy).success, false);
});

test("UTC end dates are inclusive and expiry takes precedence without changing signed data", () => {
  const data = Revision.parse(JSON.parse(signed.canonicalJson));
  const row = data.findings[1];
  assert.ok(row.status !== "Not checked");
  assert.equal(freshness(row.source, "2027-06-01"), "current");
  assert.equal(freshness(row.source, "2027-06-02"), "review_overdue");
  assert.equal(freshness(row.source, "2027-12-01"), "review_overdue");
  assert.equal(freshness(row.source, "2027-12-02"), "expired");
  assert.equal(canonicalize(data), signed.canonicalJson);
});

test("the disposable fixture signs raw digest bytes and the single edit changes the digest", () => {
  const publicKey = createPublicKey({ format: "jwk", key: {
    kty: "OKP", crv: "Ed25519", x: Buffer.from(TrustedPublicKey.parse(key), "hex").toString("base64url"),
  } });
  for (const fixture of [signed, modified]) {
    const download = SignedDownload.parse(fixture);
    const hash = createHash("sha256").update(download.canonicalJson, "utf8").digest();
    assert.equal(hash.toString("hex") === download.digestHex, fixture === signed);
    assert.equal(verify(null, hash, publicKey, Buffer.from(download.signatureBase64, "base64")), fixture === signed);
  }
});
