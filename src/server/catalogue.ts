import "server-only";
import { Examples, LookupResponse, Revision, SignedDownload, type LookupQuery, type PublicSource } from "@/contracts";
import { query } from "./db";

export function freshness(source: PublicSource, today: string) {
  if (source.expiresOn && source.expiresOn < today) return "expired";
  if (source.reviewDueOn && source.reviewDueOn < today) return "review_overdue";
  return "current";
}

const published = `
  from buildgood.packs p join buildgood.revisions r
    on (r.catalog_scope, r.pack_id, r.id) = (p.catalog_scope, p.id, p.latest_revision_id)
  where p.catalog_scope = 'public'`;

export async function examples() {
  const rows = await query(`select r.canonical_json::jsonb->'pack' as pack ${published}
    order by p.brand, p.name, p.size, p.id`);
  return Examples.parse({ examples: rows.map(row => row.pack) });
}

export async function downloadRevision(id: string) {
  const [row] = await query(`
    select r.canonical_json, r.digest_hex, r.signature, successor.id as next_id
    from buildgood.revisions r
    left join buildgood.revisions successor
      on (successor.catalog_scope, successor.pack_id) = (r.catalog_scope, r.pack_id)
      and successor.canonical_json::jsonb->>'priorDigest' = r.digest_hex
    where r.id = $1 and r.catalog_scope = 'public'`, [id]);
  if (!row) return null;
  return SignedDownload.parse({
    canonicalJson: row.canonical_json, digestHex: row.digest_hex,
    signatureBase64: row.signature.toString("base64"),
    nextRevisionUrl: row.next_id ? "/api/revisions/" + row.next_id : null,
  });
}

export async function lookup(input: LookupQuery): Promise<LookupResponse> {
  const [filter, value] = "packId" in input ? ["p.id = $1", input.packId]
    : "barcode" in input ? ["p.normalized_barcode = $1", input.barcode]
    : ["strpos(lower(p.brand || ' ' || p.name), lower($1)) > 0", input.name];
  const rows = await query<{ canonical_json: string }>(
    `select r.canonical_json ${published} and ${filter} and ($2::text is null or p.market = $2)
      order by p.brand, p.name, p.size, p.id`, [value, input.market ?? null]);
  if (!rows.length) return { kind: "unknown" };
  const cards = rows.map(row => Revision.parse(JSON.parse(row.canonical_json)));
  if (cards.length > 1) return { kind: "choose", options: cards.map(card => card.pack) };

  const { pack, revisionId, findings } = cards[0];
  const today = new Date().toISOString().slice(0, 10);
  return LookupResponse.parse({
    kind: "known", pack, revisionId,
    findings: findings.map(row => row.status === "Not checked" ? row :
      { ...row, freshness: freshness(row.source, today) }),
  });
}
