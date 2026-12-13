import "server-only";
import { z } from "zod";
import {
  Pack, PublishAction, RejectAction, ReviewConflict, ReviewDecision, ReviewDetail, ReviewQueue,
  type SignedDownload,
} from "@/contracts";
import { query, transaction } from "./db";
import { invalid, json } from "./http";
import { withReviewer, type Reviewer } from "./reviewer";
import { signPublication } from "./signing";

export type PackContext = { params: Promise<{ packId: string }> };

function records(reviewer: Reviewer, packId: string | null, jobId: string | null) {
  return query("select buildgood.review_records($1, $2, $3, $4) as item",
    [reviewer.id, reviewer.scope, packId, jobId]);
}

export async function reviewQueue(reviewer: Reviewer) {
  const rows = await records(reviewer, null, null);
  return ReviewQueue.parse({ scope: reviewer.scope, items: rows.map(row => row.item) });
}

export function reviewDetail(request: Request, context: PackContext) {
  return withReviewer(request, async reviewer => {
    const pack = z.uuid().safeParse((await context.params).packId);
    const job = z.uuid().nullable().safeParse(new URL(request.url).searchParams.get("jobId"));
    if (!pack.success || !job.success) return invalid();
    const [row] = await records(reviewer, pack.data, job.data);
    if (row) return json(ReviewDetail.parse(row.item));
    const [other] = await query("select 1 from buildgood.packs where id = $1 and catalog_scope <> $2",
      [pack.data, reviewer.scope]);
    return other ? json({ error: "forbidden" }, 403) : json({ error: "not_found" }, 404);
  });
}

const signingInputs = z.strictObject({
  status: z.literal("ready"), pack: Pack, priorDigest: z.string().regex(/^[0-9a-f]{64}$/).nullable(),
});

export function decide(request: Request, context: PackContext, kind: "publish" | "reject") {
  return withReviewer(request, async reviewer => {
    const pack = z.uuid().safeParse((await context.params).packId);
    if (!pack.success || request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
      return invalid();
    }
    const schema = kind === "publish" ? PublishAction : RejectAction;
    const input = schema.safeParse(await request.json().catch(() => null));
    if (!input.success) return invalid();
    const action = input.data;

    return transaction(async client => {
      async function decision(step: "prepare" | "publish" | "reject", signed?: SignedDownload) {
        const { rows: [row] } = await client.query(
          "select buildgood.decide_review($1,$2,$3,$4,$5,$6,$7,$8) as result",
          [reviewer.id, reviewer.scope, pack.data, action.draftId, action.expectedRevision,
            step, action.reason ?? null, signed ?? null]);
        return row.result;
      }

      let result = await decision(kind === "publish" ? "prepare" : "reject");
      if (result.status === "ready" && "findings" in action) {
        const { pack, priorDigest } = signingInputs.parse(result);
        const signed = signPublication(reviewer.scope, pack, priorDigest, action);
        result = await decision("publish", signed);
      }
      if (result.status === "not_found") return json({ error: "not_found" }, 404);
      if (result.status === "forbidden") return json({ error: "forbidden" }, 403);
      if (result.status === "conflict") {
        return json(ReviewConflict.parse({ error: "conflict", currentRevision: result.currentRevision }), 409);
      }
      return json(ReviewDecision.parse(result));
    });
  });
}
