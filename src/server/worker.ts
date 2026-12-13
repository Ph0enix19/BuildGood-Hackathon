import "server-only";
import { z } from "zod";
import { PackIdentity, WorkerResult, type Receipt, type ResearchPack } from "@/contracts";
import { query } from "./db";

const Claim = z.strictObject({ jobId: z.uuid(), attemptToken: z.uuid(), pack: PackIdentity });
type Claim = z.infer<typeof Claim>;

export async function claimJob(receipt?: Receipt) {
  const [{ claim }] = receipt === undefined
    ? await query("select buildgood.claim_job() as claim")
    : await query("select buildgood.claim_job($1::text) as claim", [receipt]);
  return claim === null ? null : Claim.parse(claim);
}

export async function finishJob(claim: Claim, result: WorkerResult) {
  const [{ saved }] = await query<{ saved: boolean }>(
    "select buildgood.finish_job($1, $2, $3) as saved",
    [claim.jobId, claim.attemptToken, WorkerResult.parse(result)],
  );
  return saved ? (result.ok ? "awaiting_review" : "needs_attention") : "lease_lost";
}

async function research(pack: PackIdentity, provider: ResearchPack, timeoutMs: number): Promise<WorkerResult> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<WorkerResult>(resolve => {
      timer = setTimeout(() => resolve({ ok: false, code: "timeout", reason: "Research timed out." }), timeoutMs);
    });
    const parsed = WorkerResult.safeParse(await Promise.race([provider(pack), timeout]));
    if (parsed.success && (!parsed.data.ok || parsed.data.draft.draftOrigin === "ai_draft")) {
      return parsed.data;
    }
    return { ok: false, code: "invalid_result", reason: "Expected a valid AI research result." };
  } catch {
    return { ok: false, code: "provider_error", reason: "The provider call failed." };
  } finally {
    clearTimeout(timer);
  }
}

export async function runOne(provider: ResearchPack, options: { receipt?: Receipt; timeoutMs?: number } = {}) {
  const claim = await claimJob(options.receipt);
  if (!claim) return "idle";
  const result = await research(claim.pack, provider, options.timeoutMs ?? 60_000);
  return finishJob(claim, result);
}
