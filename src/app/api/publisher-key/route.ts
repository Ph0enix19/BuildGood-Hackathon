import { TrustedPublicKey } from "@/contracts";
import { publisherPublicKey } from "@/server/signing";
import { json } from "@/server/http";

export const dynamic = "force-dynamic";

export function GET() {
  try {
    return json(TrustedPublicKey.parse(publisherPublicKey()));
  } catch {
    return json({ error: "publisher_key_unavailable" }, 503);
  }
}
