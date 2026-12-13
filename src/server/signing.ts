import "server-only";
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, randomUUID, sign } from "node:crypto";
import canonicalize from "canonicalize";
import { Revision, SignedDownload, type Pack, type PublishAction } from "@/contracts";
import type { Reviewer } from "./reviewer";

function publisherKey() {
  const val = process.env.PUBLISHER_ED25519_PRIVATE_KEY;
  if (!val) {
    throw new Error("Missing or invalid signing configuration");
  }
  const key = createPrivateKey({
    key: Buffer.from(val, "base64"), format: "der", type: "pkcs8",
  });
  // Node's decoder accepts trailing bytes and non-Base64 characters. Reject both.
  if (key.asymmetricKeyType !== "ed25519" ||
      key.export({ format: "der", type: "pkcs8" }).toString("base64") !== val) {
    throw new Error("Expected a single Base64 Ed25519 PKCS#8 key");
  }
  return key;
}

export function publisherPublicKey() {
  const { x } = createPublicKey(publisherKey()).export({ format: "jwk" });
  return Buffer.from(x!, "base64url").toString("hex");
}

export function signPublication(scope: Reviewer["scope"], pack: Pack, priorDigest: string | null,
  action: PublishAction) {
  const revision = Revision.parse({
    schemaVersion: 1, rubricVersion: 1, revisionId: randomUUID(), pack,
    findings: action.findings, publishedAt: new Date().toISOString(), priorDigest,
    correctionReason: action.expectedRevision === null ? null : action.reason,
    publisher: scope === "public" ? "BuildGood" : "Fictional judge sandbox",
  });
  const canonicalJson = canonicalize(revision);
  if (!canonicalJson) throw new Error("Invalid revision");
  const digest = createHash("sha256").update(canonicalJson, "utf8").digest();
  // Sandbox signatures deliberately have no trust relationship with the public key.
  const key = scope === "sandbox" ? generateKeyPairSync("ed25519").privateKey : publisherKey();
  return SignedDownload.parse({
    canonicalJson, digestHex: digest.toString("hex"),
    signatureBase64: sign(null, digest, key).toString("base64"), nextRevisionUrl: null,
  });
}
