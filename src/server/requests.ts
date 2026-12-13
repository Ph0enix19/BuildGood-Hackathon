import "server-only";
import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { RequestResponse, RequestStatus, type RequestInput, type Receipt } from "@/contracts";
import { query } from "./db";

export async function submit(pack: RequestInput, headers: Headers) {
  // Configure only a header that the deployment's proxy overwrites with a single IP.
  const header = process.env.TRUSTED_CLIENT_IP_HEADER;
  const ip = header && headers.get(header);
  const bucket = ip && isIP(ip) ? ip : "shared";
  const hash = createHash("sha256").update(bucket).digest("hex");
  const [row] = await query("select buildgood.submit_request($1, $2) as result", [pack, hash]);
  if (row.result?.status === "limited") return null;
  return RequestResponse.parse(row.result);
}

export async function progress(receipt: Receipt) {
  const [row] = await query(`
    select j.receipt, j.status, j.pack_id from buildgood.research_jobs j
    join buildgood.packs p on (p.catalog_scope, p.id) = (j.catalog_scope, j.pack_id)
    where j.catalog_scope = 'public' and j.receipt = $1
      and (j.status <> 'published' or p.latest_revision_id is not null)`, [receipt]);
  if (!row) return null;
  const status = { receipt: row.receipt, status: row.status };
  return RequestStatus.parse(row.status === "published"
    ? { ...status, cardUrl: "/api/lookup?packId=" + row.pack_id } : status);
}
