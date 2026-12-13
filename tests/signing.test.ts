import assert from "node:assert/strict";
import { generateKeyPairSync, createHash, verify } from "node:crypto";
import { test } from "node:test";
import { PublishAction, Revision } from "@/contracts";
import { signPublication } from "@/server/signing";
import signed from "./fixtures/fictional/signed.json";

const first = Revision.parse(JSON.parse(signed.canonicalJson));
const approve = {
  expectedRevision: null, draftId: crypto.randomUUID(), findings: first.findings,
};

test("a first publication needs a draft and a correction needs a reason and a base", () => {
  PublishAction.parse(approve);
  const change = { ...approve, draftId: null, expectedRevision: first.revisionId, reason: "Corrected size" };
  PublishAction.parse(change);
  for (const input of [{ ...change, expectedRevision: null }, { ...change, reason: " " },
    { ...approve, publisher: "Someone else" }, { ...change, priorDigest: signed.digestHex }]) {
    assert.equal(PublishAction.safeParse(input).success, false);
  }
  assert.equal(Revision.safeParse({ ...first, correctionReason: "No prior digest" }).success, false);
  assert.equal(Revision.safeParse({ ...first, priorDigest: signed.digestHex }).success, false);
});

test("the signer preserves Unicode and escapes JSON in RFC 8785 key order", () => {
  const keys = generateKeyPairSync("ed25519");
  process.env.PUBLISHER_ED25519_PRIVATE_KEY = keys.privateKey.export({ type: "pkcs8", format: "der" }).toString("base64");
  const action = PublishAction.parse(approve);
  action.findings[0] = { topic: "certification", status: "Not checked", reason: 'No "cafe\u0301"\nmatch' };
  const result = signPublication("public", first.pack, null, action);
  assert.ok(result.canonicalJson.startsWith(
    '{"correctionReason":null,"findings":[{"reason":"No \\"cafe\u0301\\"\\nmatch","status":"Not checked","topic":"certification"},'));
  const digest = createHash("sha256").update(result.canonicalJson, "utf8").digest();
  const signature = Buffer.from(result.signatureBase64, "base64");
  assert.equal(digest.toString("hex"), result.digestHex);
  assert.ok(verify(null, digest, keys.publicKey, signature));
  assert.ok(!verify(null, Buffer.from(result.digestHex), keys.publicKey, signature));
  assert.throws(() => signPublication("public", first.pack, null, { ...action, findings: [] }));
});
