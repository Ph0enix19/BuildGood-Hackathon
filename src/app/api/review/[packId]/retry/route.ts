import { z } from "zod";
import { Receipt, RetryAction } from "@/contracts";
import { query } from "@/server/db";
import { invalid, json, withStorage } from "@/server/http";
import { reviewerScope } from "@/server/reviewer";
import { scheduleResearch } from "@/server/schedule-research";

export const maxDuration = 300;

export async function POST(request: Request, context: { params: Promise<{ packId: string }> }) {
  if (!request.headers.has("authorization")) return json({ error: "unauthorized" }, 401);
  const packId = z.uuid().safeParse((await context.params).packId);
  const input = RetryAction.safeParse(await request.json().catch(() => null));
  if (!packId.success || !input.success) return invalid();

  return withStorage(async () => {
    // Sandbox reviewers must never start live research.
    if (await reviewerScope(request) !== "public") return json({ error: "forbidden" }, 403);
    const [{ receipt }] = await query("select buildgood.retry_job($1, $2) as receipt",
      [packId.data, input.data.jobId]);
    if (receipt === null) return json({ error: "not_retryable" }, 409);
    scheduleResearch(Receipt.parse(receipt));
    return json({ status: "pending" }, 202);
  });
}
