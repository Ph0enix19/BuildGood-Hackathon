import "server-only";
import { z } from "zod";
import { query } from "./db";
import { json, withStorage } from "./http";

export type Reviewer = { id: string; scope: "public" | "sandbox" };

// Keep the scope-only interface for retry. Decisions also need the verified user ID.
export function reviewerScope(request: Request): Promise<Reviewer["scope"] | null>;
export function reviewerScope(request: Request, identity: true): Promise<Reviewer | "forbidden" | null>;
export async function reviewerScope(request: Request, identity = false) {
  const bearer = request.headers.get("authorization");
  if (!bearer?.match(/^Bearer [^\s]+$/i)) return null;
  const url = process.env.SUPABASE_URL;
  const apikey = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !apikey) throw new Error("Missing Supabase Auth configuration");
  const response = await fetch(new URL("/auth/v1/user", url), {
    headers: { authorization: bearer, apikey }, cache: "no-store", redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) return null;
  const { id } = z.object({ id: z.uuid() }).parse(await response.json());
  const [reviewer] = await query("select role from buildgood.reviewers where user_id = $1", [id]);
  const scope = reviewer?.role === "judge_sandbox" ? "sandbox" : reviewer?.role === "reviewer" ? "public" : null;
  if (!identity) return scope;
  return scope ? { id, scope } satisfies Reviewer : "forbidden";
}

export function withReviewer(request: Request, action: (reviewer: Reviewer) => Promise<Response>) {
  return withStorage(async () => {
    const reviewer = await reviewerScope(request, true);
    if (!reviewer) return json({ error: "unauthorized" }, 401);
    if (reviewer === "forbidden") return json({ error: "forbidden" }, 403);
    return action(reviewer);
  });
}
