import { Revision, SignedDownload, TrustedPublicKey } from "../../src/contracts";

export type Check = "valid" | "malformed" | "digest_mismatch" | "invalid_signature";

export async function verifyRevision(input: unknown, trustedPublicKey: string): Promise<Check> {
  const parsed = SignedDownload.safeParse(input);
  if (!parsed.success || !TrustedPublicKey.safeParse(trustedPublicKey).success) return "malformed";
  const { canonicalJson, digestHex, signatureBase64 } = parsed.data;
  try {
    if (!Revision.safeParse(JSON.parse(canonicalJson)).success) return "malformed";
  } catch { return "malformed"; }
  // Hash the exact downloaded bytes. The successor link and freshness are not signed.
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonicalJson));
  const hex = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, "0")).join("");
  if (hex !== digestHex) return "digest_mismatch";
  const signature = Uint8Array.from(atob(signatureBase64), c => c.charCodeAt(0));
  if (btoa(String.fromCharCode(...signature)) !== signatureBase64) return "malformed";
  const bytes = Uint8Array.from(trustedPublicKey.match(/../g)!, pair => parseInt(pair, 16));
  let key: CryptoKey;
  try {
    key = await crypto.subtle.importKey("raw", bytes, "Ed25519", false, ["verify"]);
  } catch (error) {
    if (error instanceof DOMException && error.name === "DataError") return "malformed";
    throw error;
  }
  return await crypto.subtle.verify("Ed25519", key, signature, digest) ? "valid" : "invalid_signature";
}

export const checks: Record<Check, string> = {
  valid: "Signature matches this key.",
  malformed: "Invalid download or public key.",
  digest_mismatch: "The downloaded text differs from its digest.",
  invalid_signature: "Signature does not match this key.",
};

export const unavailable = "This browser cannot verify Ed25519 signatures. Try a current browser on HTTPS or use the offline file.";
