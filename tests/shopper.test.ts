import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import canonicalize from "canonicalize";
import { Revision, type SignedDownload } from "../src/contracts";
import { decodeFrame } from "../frontend/src/decode";
import { verifyRevision } from "../frontend/src/verify";
import original from "./fixtures/fictional/signed.json";
import modified from "./fixtures/fictional/modified.json";
import key from "./fixtures/fictional/publicKeyHex.json";

test("browser verification hashes exact bytes and ignores the unsigned successor", async () => {
  assert.equal(await verifyRevision(original, key), "valid");
  assert.equal(await verifyRevision({ ...original, nextRevisionUrl: "/api/revisions/20000000-0000-4000-8000-000000000001" }, key), "valid");
  assert.equal(await verifyRevision(modified, key), "digest_mismatch");
  const digestHex = createHash("sha256").update(modified.canonicalJson).digest("hex");
  assert.equal(await verifyRevision({ ...modified, digestHex }, key), "invalid_signature");
  assert.equal(await verifyRevision(original, "11".repeat(32)), "invalid_signature");
});

test("browser verification verifies a signed correction chain and rejects tampered corrections", async () => {
  const pair = generateKeyPairSync("ed25519");
  const pubHex = Buffer.from(pair.publicKey.export({ format: "jwk" }).x!, "base64url").toString("hex");
  const baseRev = Revision.parse(JSON.parse(original.canonicalJson));
  function signRev(rev: Revision): SignedDownload {
    const canonicalJson = canonicalize(rev)!;
    const digest = createHash("sha256").update(canonicalJson, "utf8").digest();
    return {
      canonicalJson,
      digestHex: digest.toString("hex"),
      signatureBase64: sign(null, digest, pair.privateKey).toString("base64"),
      nextRevisionUrl: null,
    };
  }
  const first = signRev(baseRev);
  const second = signRev({
    ...baseRev,
    revisionId: "20000000-0000-4000-8000-000000000002",
    publishedAt: "2026-12-13T01:00:00Z",
    priorDigest: first.digestHex,
    correctionReason: "Clarified pack scope.",
  });
  assert.equal(await verifyRevision({ ...first, nextRevisionUrl: "/api/revisions/20000000-0000-4000-8000-000000000002" }, pubHex), "valid");
  assert.equal(await verifyRevision(second, pubHex), "valid");
  assert.equal(await verifyRevision(second, key), "invalid_signature");
  const tampered = second.canonicalJson.replace("Clarified pack scope.", "Clarified pack scopa.");
  assert.equal(await verifyRevision({ ...second, canonicalJson: tampered }, pubHex), "digest_mismatch");
});

test("browser verification rejects malformed files and keys", async () => {
  for (const file of [null, {}, { ...original, canonicalJson: "{}" }, { ...original, canonicalJson: "{" },
      { ...original, signatureBase64: "!" }, { ...original, nextRevisionUrl: "https://example.org/" }]) {
    assert.equal(await verifyRevision(file, key), "malformed");
  }
  assert.equal(await verifyRevision(original, "abc"), "malformed");
});

// Render the standard EAN left/right patterns independently of the camera decoder.
function bars(digits: string) {
  const codes = ["0001101", "0011001", "0010011", "0111101", "0100011",
    "0110001", "0101111", "0111011", "0110111", "0001011"];
  const invert = (s: string) => Array.from(s, b => b === "0" ? "1" : "0").join("");
  const half = Math.floor(digits.length / 2);
  const parity = digits.length === 8 ? "LLLL" :
    ["LLLLLL","LLGLGG","LLGGLG","LLGGGL","LGLLGG","LGGLLG","LGGGLL","LGLGLG","LGLGGL","LGGLGL"][+digits[0]];
  const left = Array.from(digits.slice(-2 * half, -half), (d, i) =>
    parity[i] === "L" ? codes[+d] : invert(codes[+d]).split("").reverse().join("")).join("");
  const right = Array.from(digits.slice(-half), d => invert(codes[+d])).join("");
  return "000000000000101" + left + "01010" + right + "101000000000000";
}

function scan(digits: string) {
  const line = bars(digits);
  const width = line.length * 3, height = 80;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let i = 0; i < width * height; i++) {
    if (line[Math.floor(i % width / 3)] === "1") data.fill(0, i * 4, i * 4 + 3);
  }
  return decodeFrame({ width, height, data });
}

test("camera reads EAN-8 and EAN-13, preserves UPC leading zeros and skips a wrong check digit", () => {
  for (const digits of ["20000011", "0012345678905", "9555487801462"]) {
    assert.equal(scan(digits), digits);
  }
  assert.equal(scan("0012345678906"), undefined);
});
